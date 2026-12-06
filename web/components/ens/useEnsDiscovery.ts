"use client";

import { useCallback, useEffect, useState } from "react";
import { BaseError, type Address } from "viem";
import { normalize } from "viem/ens";
import { sepoliaClient } from "./client";

export const VAULT_NAME = "vault.rollover.eth";
export const RECORD_KEYS = ["url", "rollover.lstoken", "rollover.source", "rollover.epoch", "rollover.floor"] as const;
export const ROLE_NAMES = ["agent.rollover.eth", "buyer0.rollover.eth", "buyer1.rollover.eth"] as const;

export type RecordKey = (typeof RECORD_KEYS)[number];
export type RoleName = (typeof ROLE_NAMES)[number];

export type Lookup<T> = { status: "loading" } | { status: "ok"; value: T } | { status: "error"; message: string };

export type RoleResult = { forward: Address | null; reverse: string | null };

export type Health = {
  url: string;
  httpStatus: number;
  ms: number;
  ok: boolean | null;
  vault: string | null;
  agent: string | null;
  epoch: number | null;
  queued: number | null;
};

const LOADING = { status: "loading" } as const;
const HEALTH_TIMEOUT_MS = 10_000;

function ok<T>(value: T): Lookup<T> {
  return { status: "ok", value };
}

function fail(error: unknown): { status: "error"; message: string } {
  if (error instanceof BaseError) return { status: "error", message: error.shortMessage };
  if (error instanceof DOMException && error.name === "AbortError") return { status: "error", message: "Gateway did not answer in 10 s" };
  if (error instanceof Error) return { status: "error", message: error.message };
  return { status: "error", message: "Request failed" };
}

function allLoading<K extends string>(keys: readonly K[]) {
  return Object.fromEntries(keys.map((key) => [key, LOADING])) as Record<K, Lookup<never>>;
}

function pick(body: unknown, key: string): unknown {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>)[key] : undefined;
}

const asString = (value: unknown) => (typeof value === "string" ? value : null);
const asNumber = (value: unknown) => (typeof value === "number" ? value : null);
const asBoolean = (value: unknown) => (typeof value === "boolean" ? value : null);

async function fetchHealth(url: string, signal: AbortSignal): Promise<Health> {
  const base = url.replace(/\/+$/, "");
  const started = performance.now();
  const response = await fetch(`${base}/health`, { signal, cache: "no-store" });
  const body: unknown = await response.json().catch(() => null);
  return {
    url: `${base}/health`,
    httpStatus: response.status,
    ms: Math.round(performance.now() - started),
    ok: asBoolean(pick(body, "ok")),
    vault: asString(pick(body, "vault")),
    agent: asString(pick(body, "agent")),
    epoch: asNumber(pick(body, "epoch")),
    queued: asNumber(pick(body, "queued")),
  };
}

async function resolveRole(name: RoleName): Promise<RoleResult> {
  const forward = await sepoliaClient.getEnsAddress({ name: normalize(name) });
  if (!forward) return { forward: null, reverse: null };
  const reverse = await sepoliaClient.getEnsName({ address: forward });
  return { forward, reverse };
}

export function useEnsDiscovery() {
  const [run, setRun] = useState(0);
  const [vault, setVault] = useState<Lookup<Address | null>>(LOADING);
  const [records, setRecords] = useState<Record<RecordKey, Lookup<string | null>>>(() => allLoading(RECORD_KEYS));
  const [roles, setRoles] = useState<Record<RoleName, Lookup<RoleResult>>>(() => allLoading(ROLE_NAMES));
  const [health, setHealth] = useState<Lookup<Health | null>>(LOADING);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    const name = normalize(VAULT_NAME);

    sepoliaClient.getEnsAddress({ name }).then(
      (value) => active && setVault(ok(value)),
      (error: unknown) => active && setVault(fail(error)),
    );

    const texts = RECORD_KEYS.map((key) => {
      const pending = sepoliaClient.getEnsText({ name, key });
      pending.then(
        (value) => active && setRecords((prev) => ({ ...prev, [key]: ok(value) })),
        (error: unknown) => active && setRecords((prev) => ({ ...prev, [key]: fail(error) })),
      );
      return pending;
    });

    texts[0]
      .then((url) => (url ? fetchHealth(url, controller.signal) : null))
      .then(
        (value) => active && setHealth(ok(value)),
        (error: unknown) => active && setHealth(fail(error)),
      )
      .finally(() => window.clearTimeout(timeout));

    for (const role of ROLE_NAMES) {
      resolveRole(role).then(
        (value) => active && setRoles((prev) => ({ ...prev, [role]: ok(value) })),
        (error: unknown) => active && setRoles((prev) => ({ ...prev, [role]: fail(error) })),
      );
    }

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [run]);

  const refresh = useCallback(() => {
    setVault(LOADING);
    setRecords(allLoading(RECORD_KEYS));
    setRoles(allLoading(ROLE_NAMES));
    setHealth(LOADING);
    setRun((n) => n + 1);
  }, []);

  return { vault, records, roles, health, refresh };
}
