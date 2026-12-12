import { createHash, randomBytes } from "node:crypto";

/**
 * Participant session tokens: 256 bits of randomness handed to the player's browser once.
 * Only the SHA-256 digest is stored, so a database leak cannot be replayed as identities.
 */
export function generateParticipantToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isWellFormedToken(token: string | null | undefined): token is string {
  return typeof token === "string" && TOKEN_PATTERN.test(token);
}

export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}
