"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps an estimate of (server clock − device clock) so countdowns are rendered from
 * server-issued timestamps rather than trusting the device clock. Uses the smallest-RTT
 * sample seen so far, NTP-style, compensating for half the request latency.
 */
export function useServerClock() {
  const best = useRef<{ offset: number; rtt: number } | null>(null);
  const [offset, setOffset] = useState(0);

  const sample = useCallback((serverNowIso: string, requestStartedAt: number, responseReceivedAt: number) => {
    const serverNow = Date.parse(serverNowIso);
    if (Number.isNaN(serverNow)) return;
    const rtt = Math.max(0, responseReceivedAt - requestStartedAt);
    const estimate = serverNow + rtt / 2 - responseReceivedAt;
    if (!best.current || rtt <= best.current.rtt * 1.5) {
      best.current = { offset: estimate, rtt: Math.min(rtt, best.current?.rtt ?? rtt) };
      setOffset(estimate);
    }
  }, []);

  const now = useCallback(() => Date.now() + (best.current?.offset ?? 0), []);

  return { offset, now, sample };
}

/** Re-renders at the given interval while `active`, returning the current server time. */
export function useTicker(now: () => number, active: boolean, intervalMs = 100): number {
  const [t, setT] = useState(() => now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setT(now()), intervalMs);
    return () => window.clearInterval(id);
  }, [now, active, intervalMs]);
  return t;
}
