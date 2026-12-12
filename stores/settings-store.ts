"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SettingsState {
  muted: boolean;
  volume: number;
  toggleMuted: () => void;
  setVolume: (volume: number) => void;
}

/** Per-device preferences (sound). Persisted to localStorage; safe when storage is blocked. */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      muted: false,
      volume: 0.8,
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
      setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
    }),
    {
      name: "hlc:settings",
      storage: createJSONStorage(() => {
        try {
          return window.localStorage;
        } catch {
          return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
        }
      }),
    },
  ),
);
