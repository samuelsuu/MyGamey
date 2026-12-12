"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useServerClock } from "@/hooks/use-server-clock";
import { useSessionChannel } from "@/hooks/use-session-channel";
import { ApiError } from "@/lib/http";
import type { ParticipantState } from "@/types/game";
import { playerApi } from "./player-api";
import { usePlayerPass } from "./player-storage";

const FALLBACK_POLL_MS = 12_000;
/** Spread refreshes after a broadcast so hundreds of phones don't hit the API in the same ms. */
const SIGNAL_JITTER_MS = 450;

/**
 * Player-side synchronisation engine.
 *  - identity: the stored secret pass (reconnects transparently after refresh/crash)
 *  - truth: GET /state snapshot (server clock + answer-safe data)
 *  - triggers: realtime hints, resubscribe, round deadlines, tab focus, network online,
 *    and a slow fallback poll (doubles as the connection heartbeat)
 *  - ordering: only the response of the most recent request is applied
 */
export function usePlayerSession(sessionId: string) {
  const pass = usePlayerPass(sessionId);
  const [state, setState] = useState<ParticipantState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const clock = useServerClock();
  const requestSeq = useRef(0);
  const pending = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    if (!pass) return;
    const id = ++requestSeq.current;
    const startedAt = Date.now();
    try {
      const snapshot = await playerApi.state(sessionId, pass.token);
      if (id !== requestSeq.current) return;
      clock.sample(snapshot.server_now, startedAt, Date.now());
      setState(snapshot);
      setError(null);
    } catch (e) {
      if (id !== requestSeq.current) return;
      setError(e instanceof ApiError ? e : new ApiError("internal_error", "Something went wrong.", 500));
    }
  }, [pass, sessionId, clock]);

  const scheduleRefresh = useCallback(
    (maxDelayMs: number) => {
      if (pending.current !== null) return;
      pending.current = window.setTimeout(() => {
        pending.current = null;
        void refresh();
      }, Math.random() * maxDelayMs);
    },
    [refresh],
  );

  const channelStatus = useSessionChannel(pass ? sessionId : null, {
    onSignal: () => scheduleRefresh(SIGNAL_JITTER_MS),
    onResync: () => void refresh(),
  });

  // Initial load + fallback polling (heartbeat) + focus/online recovery.
  useEffect(() => {
    if (!pass) return;
    // refresh() is async: state is only set after the network response resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const poll = window.setInterval(() => void refresh(), FALLBACK_POLL_MS + Math.random() * 3000);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    const onOnline = () => void refresh();
    const onHide = () => playerApi.beaconDisconnect(sessionId, pass.token);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onHide);
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = null;
    };
  }, [pass, refresh, sessionId]);

  // Server-time deadlines: refresh just after the round closes / game ends, even if the
  // broadcast is missed. The server closes expired rounds lazily on that read.
  const deadline =
    state?.round && !state.round.closed
      ? state.round.ends_at
      : (state?.session.auto_next_at ?? state?.color?.round.ends_at ?? null);
  const paused = state?.session.status === "paused";
  useEffect(() => {
    if (!deadline || paused) return;
    const wait = Date.parse(deadline) - clock.now() + 600 + Math.random() * 400;
    if (wait < 0 || wait > 10 * 60_000) return;
    const id = window.setTimeout(() => void refresh(), wait);
    return () => window.clearTimeout(id);
  }, [deadline, paused, clock, refresh]);

  return { pass, state, setState, error, refresh, clock, channelStatus };
}
