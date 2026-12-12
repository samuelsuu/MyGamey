"use client";

import { useSyncExternalStore } from "react";
import type { ColorMode } from "@/lib/scoring";

const key = (mode: ColorMode) => `hlc:best:color:${mode}`;
const CHANGE_EVENT = "hlc:best-score";

/** Per-device personal bests for practice mode. Storage failures are ignored. */
export function loadBestScore(mode: ColorMode): number | null {
  try {
    const raw = window.localStorage.getItem(key(mode));
    const n = raw ? Number.parseInt(raw, 10) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Saves the score if it beats the stored best; returns true when it is a new best. */
export function saveBestScore(mode: ColorMode, score: number): boolean {
  const best = loadBestScore(mode);
  if (best !== null && score <= best) return false;
  try {
    window.localStorage.setItem(key(mode), String(score));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // ignore
  }
  return score > 0;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** Reactive best score (null on the server and when none is stored). */
export function useBestScore(mode: ColorMode): number | null {
  return useSyncExternalStore(
    subscribe,
    () => loadBestScore(mode),
    () => null,
  );
}
