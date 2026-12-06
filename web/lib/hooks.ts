"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Address } from "viem";
import { lookupName } from "./chain";

export interface Polled<T> {
  readonly data?: T;
  readonly error?: string;
  /** Local time in ms of the last successful load. */
  readonly at?: number;
}

/**
 * Calls `load` now and again `intervalMs` after each call settles, so calls never overlap. A failure keeps the
 * last data and sets `error`; the next success clears it. `load` must be stable (memoized) or it restarts.
 */
export function usePoll<T>(load: (() => Promise<T>) | null, intervalMs: number): Polled<T> {
  const [state, setState] = useState<Polled<T>>({});
  useEffect(() => {
    if (!load) return;
    const fn = load;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function run() {
      try {
        const data = await fn();
        if (alive) setState({ data, at: Date.now() });
      } catch (error) {
        if (alive) setState((prev) => ({ ...prev, error: error instanceof Error ? error.message : String(error) }));
      }
      if (alive) timer = setTimeout(run, intervalMs);
    }
    void run();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [load, intervalMs]);
  return state;
}

let clockNow = 0;
let clockTimer: ReturnType<typeof setInterval> | undefined;
const clockListeners = new Set<() => void>();

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (!clockTimer) {
    clockNow = Date.now();
    clockTimer = setInterval(() => {
      clockNow = Date.now();
      clockListeners.forEach((notify) => notify());
    }, 250);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0) {
      clearInterval(clockTimer);
      clockTimer = undefined;
    }
  };
}

/** Wall clock in ms, ticking every 250 ms in the browser; 0 on the server so the prerendered HTML is stable. */
export function useNow(): number {
  return useSyncExternalStore(subscribeClock, () => clockNow, () => 0);
}

/** Tracks an element's content box so SVG charts draw at real pixels instead of a stretched viewBox. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Reverse ENS names for a list of addresses; an address without a primary name maps to `null`. */
export function useEnsNames(addresses: readonly Address[]): Record<string, string | null> {
  const [names, setNames] = useState<Record<string, string | null>>({});
  const key = [...new Set(addresses)].join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const list = key.split(",") as Address[];
    void Promise.all(list.map(async (address) => [address, await lookupName(address)] as const)).then((pairs) => {
      if (alive) setNames(Object.fromEntries(pairs));
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return names;
}
