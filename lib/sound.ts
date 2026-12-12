"use client";

import { Howl, Howler } from "howler";
import { useSettingsStore } from "@/stores/settings-store";

export const SOUND_NAMES = [
  "join",
  "tick",
  "countdown",
  "go",
  "correct",
  "wrong",
  "tap",
  "timeup",
  "question",
  "reveal",
  "leaderboard",
  "winner",
  "pad-red",
  "pad-blue",
  "pad-green",
  "pad-yellow",
  "pad-purple",
  "pad-orange",
] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

const cache = new Map<SoundName, Howl>();

function getHowl(name: SoundName): Howl {
  let howl = cache.get(name);
  if (!howl) {
    howl = new Howl({ src: [`/sounds/${name}.wav`], preload: true, html5: false });
    cache.set(name, howl);
  }
  return howl;
}

/** Plays a sound effect unless the player has muted the game. Never throws. */
export function playSound(name: SoundName): void {
  if (typeof window === "undefined") return;
  const { muted, volume } = useSettingsStore.getState();
  if (muted) return;
  try {
    Howler.volume(volume);
    getHowl(name).play();
  } catch {
    // Audio is decorative; ignore autoplay or decoding failures.
  }
}

/** Warm the cache for a set of sounds (call after a user gesture on iOS). */
export function preloadSounds(names: readonly SoundName[] = SOUND_NAMES): void {
  if (typeof window === "undefined") return;
  names.forEach(getHowl);
}
