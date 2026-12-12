import { seededRandom } from "@/utils/random";

/**
 * Deterministic avatar recipe: the same seed always produces the same character, so a
 * player's avatar is identical on their phone, the projector and the leaderboard.
 */
export const AVATAR_COLORS = [
  { fill: "#FF7A1A", bg: "#FFE3CC" },
  { fill: "#FFC928", bg: "#FFF3C4" },
  { fill: "#1FAE5B", bg: "#D3F5E1" },
  { fill: "#E8436F", bg: "#FCDCE5" },
  { fill: "#2F6FED", bg: "#D9E5FD" },
  { fill: "#8B4DE8", bg: "#E9DDFB" },
  { fill: "#14B8B0", bg: "#CFF3F1" },
  { fill: "#F25CA8", bg: "#FDDDEE" },
] as const;

export const AVATAR_BODIES = ["round", "squircle", "bean"] as const;
export const AVATAR_EYES = ["dots", "big", "happy", "wink", "sleepy"] as const;
export const AVATAR_MOUTHS = ["smile", "open", "grin", "o", "tongue"] as const;
export const AVATAR_ACCESSORIES = ["none", "sprout", "party", "crown", "bow", "cap", "headphones", "glasses"] as const;

export type AvatarBody = (typeof AVATAR_BODIES)[number];
export type AvatarEyes = (typeof AVATAR_EYES)[number];
export type AvatarMouth = (typeof AVATAR_MOUTHS)[number];
export type AvatarAccessory = (typeof AVATAR_ACCESSORIES)[number];
export type AvatarMood = "happy" | "sad" | "wow";

export interface AvatarTraits {
  body: AvatarBody;
  color: (typeof AVATAR_COLORS)[number];
  eyes: AvatarEyes;
  mouth: AvatarMouth;
  cheeks: boolean;
  accessory: AvatarAccessory;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

export function avatarTraits(seed: number): AvatarTraits {
  const rng = seededRandom((Math.abs(Math.floor(seed)) * 2654435761) >>> 0);
  return {
    body: pick(AVATAR_BODIES, rng),
    color: pick(AVATAR_COLORS, rng),
    eyes: pick(AVATAR_EYES, rng),
    mouth: pick(AVATAR_MOUTHS, rng),
    cheeks: rng() < 0.55,
    // Weighted so most characters wear something fun; the harvest sprout is the most common.
    accessory: rng() < 0.15 ? "none" : rng() < 0.25 ? "sprout" : pick(AVATAR_ACCESSORIES.slice(1), rng),
  };
}

/** Mood temporarily overrides the face (e.g. after a correct or wrong answer). */
export function applyMood(traits: AvatarTraits, mood?: AvatarMood): AvatarTraits {
  if (mood === "happy") return { ...traits, eyes: "happy", mouth: "grin", cheeks: true };
  if (mood === "sad") return { ...traits, eyes: "sleepy", mouth: "o" };
  if (mood === "wow") return { ...traits, eyes: "big", mouth: "open" };
  return traits;
}

/** A fresh random seed for "shuffle my avatar" (client side; not security-sensitive). */
export function randomAvatarSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}
