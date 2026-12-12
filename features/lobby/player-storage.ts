"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Stores the player's secret game pass per session so a refresh, crash or lost connection
 * can resume the same player (same score) – the reconnection mechanism. The token is the only
 * identity the server trusts.
 */
export interface PlayerPass {
  token: string;
  participantId: string;
  sessionId: string;
  displayName: string;
  pin: string;
  gameType: "quiz" | "color";
  joinedAt: number;
}

const key = (sessionId: string) => `hlc:pass:${sessionId}`;
const LAST_KEY = "hlc:last-pass";
const NAME_KEY = "hlc:last-name";

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function savePass(pass: PlayerPass): void {
  const s = storage();
  if (!s) return;
  s.setItem(key(pass.sessionId), JSON.stringify(pass));
  s.setItem(LAST_KEY, pass.sessionId);
  s.setItem(NAME_KEY, pass.displayName);
  notifyPassChange();
}

function parsePass(raw: string | null | undefined, sessionId: string): PlayerPass | null {
  if (!raw) return null;
  try {
    const pass = JSON.parse(raw) as PlayerPass;
    return pass.token && pass.sessionId === sessionId ? pass : null;
  } catch {
    return null;
  }
}

export function loadPass(sessionId: string): PlayerPass | null {
  return parsePass(storage()?.getItem(key(sessionId)), sessionId);
}

export function clearPass(sessionId: string): void {
  storage()?.removeItem(key(sessionId));
  if (storage()?.getItem(LAST_KEY) === sessionId) storage()?.removeItem(LAST_KEY);
  notifyPassChange();
}

/** Most recent game on this device (offered as "Rejoin" on the join screen). */
export function loadLastPass(): PlayerPass | null {
  const id = storage()?.getItem(LAST_KEY);
  return id ? loadPass(id) : null;
}

export function lastDisplayName(): string {
  return storage()?.getItem(NAME_KEY) ?? "";
}

// ---------------------------------------------------------------------------
// React bindings (hydration-safe: the server snapshot is "unknown")
// ---------------------------------------------------------------------------
const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

/** Notify same-tab subscribers after a write (the storage event only fires cross-tab). */
export function notifyPassChange(): void {
  listeners.forEach((l) => l());
}

/** undefined while hydrating, null when this device has no pass for the session. */
export function usePlayerPass(sessionId: string): PlayerPass | null | undefined {
  const raw = useSyncExternalStore(
    subscribe,
    () => storage()?.getItem(key(sessionId)) ?? null,
    () => undefined,
  );
  return useMemo(() => (raw === undefined ? undefined : parsePass(raw, sessionId)), [raw, sessionId]);
}

export function useLastPass(): PlayerPass | null {
  const id = useSyncExternalStore(subscribe, () => storage()?.getItem(LAST_KEY) ?? null, () => null);
  const raw = useSyncExternalStore(subscribe, () => (id ? storage()?.getItem(key(id)) ?? null : null), () => null);
  return useMemo(() => (id ? parsePass(raw, id) : null), [id, raw]);
}

export function useLastDisplayName(): string {
  return useSyncExternalStore(subscribe, () => storage()?.getItem(NAME_KEY) ?? "", () => "");
}
