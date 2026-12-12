import { describe, expect, it } from "vitest";
import { applyMood, AVATAR_ACCESSORIES, AVATAR_BODIES, avatarTraits } from "@/components/game/avatar-traits";
import { joinSchema } from "@/lib/validation";

describe("avatar traits", () => {
  it("is deterministic: the same seed always gives the same character", () => {
    for (const seed of [0, 1, 42, 999_999]) expect(avatarTraits(seed)).toEqual(avatarTraits(seed));
  });

  it("produces a wide variety of characters", () => {
    const seen = new Set<string>();
    const bodies = new Set<string>();
    const accessories = new Set<string>();
    for (let seed = 0; seed < 2000; seed++) {
      const t = avatarTraits(seed);
      seen.add(JSON.stringify(t));
      bodies.add(t.body);
      accessories.add(t.accessory);
    }
    expect(seen.size).toBeGreaterThan(500);
    expect(bodies.size).toBe(AVATAR_BODIES.length);
    expect(accessories.size).toBe(AVATAR_ACCESSORIES.length);
  });

  it("moods override only the face", () => {
    const base = avatarTraits(7);
    const happy = applyMood(base, "happy");
    expect(happy).toMatchObject({ eyes: "happy", mouth: "grin", body: base.body, color: base.color, accessory: base.accessory });
    expect(applyMood(base, "sad")).toMatchObject({ eyes: "sleepy", mouth: "o" });
    expect(applyMood(base)).toEqual(base);
  });

  it("accepts an optional avatar seed when joining, within bounds", () => {
    expect(joinSchema.safeParse({ pin: "123456", displayName: "Ama", avatarSeed: 4321 }).success).toBe(true);
    expect(joinSchema.safeParse({ pin: "123456", displayName: "Ama" }).success).toBe(true);
    expect(joinSchema.safeParse({ pin: "123456", displayName: "Ama", avatarSeed: -1 }).success).toBe(false);
    expect(joinSchema.safeParse({ pin: "123456", displayName: "Ama", avatarSeed: 1.5 }).success).toBe(false);
  });
});
