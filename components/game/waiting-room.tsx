"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Play, UserX, Users, Wifi, WifiOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sound";
import type { HostParticipant } from "@/types/game";
import { cn } from "@/utils/cn";
import { formatPin } from "@/utils/format";
import { ParticipantAvatar } from "./participant-avatar";
import { QRCodeDisplay } from "./qr-code-display";

/**
 * Host's big-screen lobby: PIN, QR code, live participant wall with connection status,
 * remove buttons and the start control. Shared by both games.
 */
export function WaitingRoom({
  pin,
  title,
  gameLabel,
  participants,
  onStart,
  onRemove,
  starting,
  startLabel = "Start game",
  children,
}: {
  pin: string;
  title: string;
  gameLabel: string;
  participants: HostParticipant[];
  onStart: () => void;
  onRemove: (id: string) => void;
  starting?: boolean;
  startLabel?: string;
  children?: React.ReactNode;
}) {
  const active = participants.filter((p) => p.status === "active");
  const previousCount = useRef(active.length);
  useEffect(() => {
    if (active.length > previousCount.current) playSound("join");
    previousCount.current = active.length;
  }, [active.length]);

  const host = typeof window !== "undefined" ? window.location.host : "";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div className="rounded-[2rem] border-2 border-white/15 bg-white/[0.06] p-6 sm:p-8">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">{gameLabel}</p>
          <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{title}</h1>
          <p className="mt-5 text-white/70">
            Go to <span className="font-bold text-white">{host || "this site"}/join</span> and enter
          </p>
          <p className="mt-1 font-display text-6xl font-black tracking-wider text-white tabular sm:text-8xl" aria-label={`Game PIN ${pin.split("").join(" ")}`}>
            {formatPin(pin)}
          </p>
        </div>
        <QRCodeDisplay pin={pin} size={200} className="mx-auto" />
      </div>

      {children}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-display text-xl font-extrabold" aria-live="polite">
          <Users className="h-5 w-5" aria-hidden />
          {active.length} {active.length === 1 ? "player" : "players"}
        </p>
        <Button variant="primary" size="xl" onClick={onStart} loading={starting} disabled={active.length === 0}>
          <Play className="h-6 w-6" aria-hidden /> {startLabel}
        </Button>
      </div>

      {active.length === 0 ? (
        <div className="rounded-[2rem] border-2 border-dashed border-white/15 px-6 py-16 text-center text-white/60">
          <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 2.4, repeat: Infinity }} className="font-display text-2xl font-bold">
            Waiting for players…
          </motion.p>
          <p className="mt-2 text-sm">Players appear here the moment they join.</p>
        </div>
      ) : (
        <ul className="flex flex-wrap gap-2.5" aria-label="Players in the lobby">
          <AnimatePresence>
            {active.map((p) => (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="group flex items-center gap-2 rounded-2xl border-2 border-white/10 bg-white/[0.08] py-1.5 pl-1.5 pr-2"
              >
                <ParticipantAvatar name={p.display_name} seed={p.avatar_seed} size="sm" dimmed={!p.connected} />
                <span className="max-w-[10rem] truncate font-semibold">{p.display_name}</span>
                <span title={p.connected ? "Connected" : "Disconnected"} className={cn(p.connected ? "text-leaf" : "text-white/40")}>
                  {p.connected ? <Wifi className="h-3.5 w-3.5" aria-label="Connected" /> : <WifiOff className="h-3.5 w-3.5" aria-label="Disconnected" />}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(p.id)}
                  className="rounded-lg p-1 text-white/40 opacity-60 hover:bg-berry hover:text-white group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={`Remove ${p.display_name}`}
                >
                  <UserX className="h-4 w-4" />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

/** Player's phone while waiting in the lobby. */
export function PlayerWaiting({ name, seed, title, playerCount }: { name: string; seed: number; title: string; playerCount: number }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }}>
        <ParticipantAvatar name={name} seed={seed} size="xl" />
      </motion.div>
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-sun">You&apos;re in!</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold">{name}</h1>
        <p className="mt-2 text-white/70">See your name on the big screen?</p>
      </div>
      <div className="rounded-2xl bg-white/10 px-5 py-3">
        <p className="text-sm text-white/70">{title}</p>
        <p className="font-semibold">
          {playerCount} {playerCount === 1 ? "player" : "players"} ready
        </p>
      </div>
      <motion.p animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 2, repeat: Infinity }} className="text-white/70">
        Waiting for the host to start…
      </motion.p>
    </div>
  );
}
