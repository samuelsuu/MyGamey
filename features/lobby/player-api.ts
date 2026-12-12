"use client";

import { apiFetch } from "@/lib/http";
import type {
  AnswerReceipt,
  ColorIssueResult,
  ColorSubmitResult,
  GameType,
  JoinResult,
  ParticipantState,
} from "@/types/game";

/** Typed client for the anonymous player API (/api/play/*). */
export const playerApi = {
  lookup: (pin: string) =>
    apiFetch<{ session: { id: string; title: string; game_type: GameType; status: string; event_name: string | null } }>(
      `/api/play/lookup?pin=${encodeURIComponent(pin)}`,
    ),

  join: (pin: string, displayName: string, avatarSeed?: number) =>
    apiFetch<JoinResult>("/api/play/join", { method: "POST", body: JSON.stringify({ pin, displayName, avatarSeed }) }),

  state: (sessionId: string, token: string) => apiFetch<ParticipantState>(`/api/play/${sessionId}/state`, { token }),

  answer: (sessionId: string, token: string, roundId: string, optionIndex: number) =>
    apiFetch<AnswerReceipt>(`/api/play/${sessionId}/answer`, {
      method: "POST",
      token,
      body: JSON.stringify({ roundId, optionIndex }),
    }),

  colorChallenge: (sessionId: string, token: string) =>
    apiFetch<ColorIssueResult>(`/api/play/${sessionId}/color/challenge`, { method: "POST", token, body: "{}" }),

  colorSubmit: (sessionId: string, token: string, challengeId: string, selection: { index: number } | { sequence: string[] }) =>
    apiFetch<ColorSubmitResult>(`/api/play/${sessionId}/color/submit`, {
      method: "POST",
      token,
      body: JSON.stringify({ challengeId, selection }),
    }),

  leave: (sessionId: string, token: string) =>
    apiFetch<{ ok: true }>(`/api/play/${sessionId}/leave`, { method: "POST", token, body: JSON.stringify({ soft: false }) }),

  /** Fire-and-forget "I'm going away" signal that survives page unload. */
  beaconDisconnect: (sessionId: string, token: string) => {
    try {
      const blob = new Blob([JSON.stringify({ token, soft: true })], { type: "application/json" });
      navigator.sendBeacon?.(`/api/play/${sessionId}/leave`, blob);
    } catch {
      // best effort
    }
  },
};
