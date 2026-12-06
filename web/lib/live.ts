"use client";

import { useSyncExternalStore } from "react";
import { createVaultReader, resolveVault, type VaultSnapshot, type VaultTarget } from "./chain";
import type { EpochRecord, QuoteResponse, Rejection } from "./gateway";
import type { Polled } from "./hooks";

export const VAULT_INPUT = process.env.NEXT_PUBLIC_VAULT ?? "";

export interface AgentLogEntry {
  readonly at: number;
  readonly epoch: number;
  readonly message: string;
}

export interface AgentLog {
  readonly log: readonly AgentLogEntry[];
  readonly settled: readonly { readonly hash: `0x${string}`; readonly sales: number; readonly at: number }[];
  readonly dropped: readonly { readonly nonce: string; readonly reason: string }[];
}

export interface Health {
  readonly ok: boolean;
  readonly epoch: number;
  readonly queued: number;
  readonly agent?: string;
  readonly vault?: string;
}

export type EpochLookup = { readonly status: "tracked"; readonly record: EpochRecord } | { readonly status: "untracked" };

export class GatewayError extends Error {
  constructor(
    readonly path: string,
    readonly status: number | null,
    message: string,
  ) {
    super(message);
  }
}

interface Store<T> {
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: () => Polled<T>;
}

/**
 * One poller per resource for the whole tab: the first subscriber starts it, the last one stops it, and the last
 * result survives route changes so a page opened later paints with data at once. Calls never overlap.
 */
function sharedPoll<T>(load: () => Promise<T>, intervalMs: number): Store<T> {
  let state: Polled<T> = {};
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  async function tick(run: number) {
    try {
      const data = await load();
      if (run !== generation) return;
      state = { data, at: Date.now() };
    } catch (error) {
      if (run !== generation) return;
      state = { ...state, error: error instanceof Error ? error.message : String(error) };
    }
    listeners.forEach((notify) => notify());
    if (run === generation) timer = setTimeout(() => void tick(run), intervalMs);
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) void tick(++generation);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          generation++;
          clearTimeout(timer);
        }
      };
    },
  };
}

const EMPTY: Polled<never> = {};
const serverSnapshot = () => EMPTY;

function useStore<T>(store: Store<T>): Polled<T> {
  return useSyncExternalStore(store.subscribe, store.get, serverSnapshot);
}

let targetPromise: Promise<VaultTarget> | undefined;

function vaultTarget(): Promise<VaultTarget> {
  if (!VAULT_INPUT) return Promise.reject(new Error("NEXT_PUBLIC_VAULT is not set"));
  targetPromise ??= resolveVault(VAULT_INPUT).catch((error: unknown) => {
    targetPromise = undefined;
    throw error;
  });
  return targetPromise;
}

async function gatewayFetch(path: string): Promise<Response> {
  const { gatewayUrl } = await vaultTarget();
  if (!gatewayUrl) throw new GatewayError(path, null, "No gateway URL: the vault ENS name has no url record");
  let response: Response;
  try {
    response = await fetch(`${gatewayUrl}${path}`, { cache: "no-store", signal: AbortSignal.timeout(4_000) });
  } catch (error) {
    throw new GatewayError(path, null, `Gateway unreachable (${error instanceof Error ? error.message : String(error)})`);
  }
  return response;
}

async function gatewayGet<T>(path: string): Promise<T> {
  const response = await gatewayFetch(path);
  if (!response.ok) throw new GatewayError(path, response.status, `${path} answered HTTP ${response.status}`);
  return (await response.json()) as T;
}

const readChain = VAULT_INPUT ? createVaultReader(VAULT_INPUT) : () => Promise.reject(new Error("NEXT_PUBLIC_VAULT is not set"));

const stores = {
  chain: sharedPoll<VaultSnapshot>(readChain, 6_000),
  quote: sharedPoll(() => gatewayGet<QuoteResponse>("/quote"), 2_000),
  metrics: sharedPoll(() => gatewayGet<{ epochs: EpochRecord[] }>("/metrics"), 4_000),
  rejections: sharedPoll(() => gatewayGet<{ rejections: Rejection[] }>("/rejections"), 5_000),
  agentLog: sharedPoll(() => gatewayGet<AgentLog>("/agent/log"), 4_000),
  health: sharedPoll(() => gatewayGet<Health>("/health"), 5_000),
};

const epochStores = new Map<number, Store<EpochLookup>>();

function epochStore(epoch: number): Store<EpochLookup> {
  let store = epochStores.get(epoch);
  if (!store) {
    store = sharedPoll(async (): Promise<EpochLookup> => {
      const path = `/metrics/${epoch}`;
      const response = await gatewayFetch(path);
      if (response.status === 404) return { status: "untracked" };
      if (!response.ok) throw new GatewayError(path, response.status, `${path} answered HTTP ${response.status}`);
      return { status: "tracked", record: (await response.json()) as EpochRecord };
    }, 4_000);
    epochStores.set(epoch, store);
  }
  return store;
}

/** Vault state and every vault event since the deploy block, read once per Sepolia block for the whole tab. */
export const useChain = () => useStore(stores.chain);
export const useQuote = () => useStore(stores.quote);
export const useMetrics = () => useStore(stores.metrics);
export const useRejections = () => useStore(stores.rejections);
export const useAgentLog = () => useStore(stores.agentLog);
export const useHealth = () => useStore(stores.health);
export const useEpochMetrics = (epoch: number) => useStore(epochStore(epoch));
