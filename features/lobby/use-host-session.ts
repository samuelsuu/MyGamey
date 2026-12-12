"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { useServerClock } from "@/hooks/use-server-clock";
import { useSessionChannel } from "@/hooks/use-session-channel";
import { apiFetch, ApiError } from "@/lib/http";
import type { HostAction } from "@/lib/validation";
import type { HostState } from "@/types/game";

/**
 * Host-side synchronisation. Hosts poll faster during live play (answer counts, live colour
 * rankings) and react to realtime hints for phase changes and lobby joins.
 */
export function useHostSession(sessionId: string) {
  const [state, setState] = useState<HostState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<HostAction | null>(null);
  const clock = useServerClock();
  const requestSeq = useRef(0);
  const lobbyTimer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const id = ++requestSeq.current;
    const startedAt = Date.now();
    try {
      const snapshot = await apiFetch<HostState>(`/api/host/sessions/${sessionId}/state`);
      if (id !== requestSeq.current) return;
      clock.sample(snapshot.server_now, startedAt, Date.now());
      setState(snapshot);
      setError(null);
    } catch (e) {
      if (id !== requestSeq.current) return;
      setError(e instanceof ApiError ? e : new ApiError("internal_error", "Something went wrong.", 500));
    }
  }, [sessionId, clock]);

  const channelStatus = useSessionChannel(sessionId, {
    onSignal: () => void refresh(),
    onLobby: () => {
      if (lobbyTimer.current !== null) return;
      lobbyTimer.current = window.setTimeout(() => {
        lobbyTimer.current = null;
        void refresh();
      }, 400);
    },
    onResync: () => void refresh(),
  });

  const live = state?.session.status === "active" && (state.session.phase === "question" || state.session.phase === "playing");
  const lobby = state?.session.status === "waiting";
  const finished = state?.session.status === "completed" || state?.session.status === "cancelled";

  useEffect(() => {
    // refresh() is async: state is only set after the network response resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (finished) return;
    const interval = live ? 1500 : lobby ? 4000 : 6000;
    const id = window.setInterval(() => void refresh(), interval);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, lobby, finished, refresh]);

  // Refresh right after the server deadline so the reveal is immediate.
  const deadline = state?.round && !state.round.closed ? state.round.ends_at : (state?.session.auto_next_at ?? null);
  const paused = state?.session.status === "paused";
  useEffect(() => {
    if (!deadline || paused) return;
    const wait = Date.parse(deadline) - clock.now() + 500;
    if (wait < 0 || wait > 30 * 60_000) return;
    const id = window.setTimeout(() => void refresh(), wait);
    return () => window.clearTimeout(id);
  }, [deadline, paused, clock, refresh]);

  useEffect(() => () => {
    if (lobbyTimer.current !== null) window.clearTimeout(lobbyTimer.current);
  }, []);

  const act = useCallback(
    async (action: HostAction): Promise<{ nextSessionId?: string } | null> => {
      setBusy(action);
      try {
        const result = await apiFetch<{ nextSessionId?: string }>(`/api/host/sessions/${sessionId}/action`, {
          method: "POST",
          body: JSON.stringify({ action }),
        });
        await refresh();
        return result;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Action failed");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [sessionId, refresh],
  );

  const removeParticipant = useCallback(
    async (participantId: string) => {
      try {
        await apiFetch(`/api/host/sessions/${sessionId}/participants/${participantId}`, { method: "DELETE" });
        toast.success("Player removed");
        await refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't remove player");
      }
    },
    [sessionId, refresh],
  );

  return { state, error, busy, act, removeParticipant, refresh, clock, channelStatus };
}
