"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import type { SessionSignal } from "@/types/game";

export type ChannelStatus = "connecting" | "live" | "offline";

/**
 * Subscribes to a session's public broadcast topic (`game:<sessionId>`).
 *
 * Messages are *hints* ({version, event, status, phase}); the handler should re-fetch the
 * authoritative snapshot. On every (re)subscription `onResync` fires so anything missed
 * while disconnected is picked up – this is what makes stale subscriptions and network
 * blips self-healing. Duplicate/out-of-order hints are dropped by version.
 */
export function useSessionChannel(
  sessionId: string | null,
  handlers: {
    onSignal: (signal: SessionSignal) => void;
    onLobby?: (signal: SessionSignal) => void;
    onResync: () => void;
  },
): ChannelStatus {
  const [status, setStatus] = useState<ChannelStatus>("connecting");
  const handlersRef = useRef(handlers);
  const lastVersion = useRef(-1);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (!sessionId) return;
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    try {
      const supabase = getBrowserSupabase();
      channel = supabase.channel(`game:${sessionId}`, { config: { broadcast: { self: false } } });
      channel
        .on("broadcast", { event: "state" }, ({ payload }) => {
          const signal = payload as SessionSignal;
          if (typeof signal?.version === "number" && signal.version <= lastVersion.current) return;
          if (typeof signal?.version === "number") lastVersion.current = signal.version;
          handlersRef.current.onSignal(signal);
        })
        .on("broadcast", { event: "lobby" }, ({ payload }) => {
          handlersRef.current.onLobby?.(payload as SessionSignal);
        })
        .subscribe((state) => {
          if (cancelled) return;
          if (state === "SUBSCRIBED") {
            setStatus("live");
            handlersRef.current.onResync();
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
            setStatus("offline");
          }
        });
    } catch {
      // Realtime unavailable (e.g. misconfigured): polling keeps the game in sync.
      queueMicrotask(() => {
        if (!cancelled) setStatus("offline");
      });
    }

    return () => {
      cancelled = true;
      if (channel) void getBrowserSupabase().removeChannel(channel);
    };
  }, [sessionId]);

  return status;
}
