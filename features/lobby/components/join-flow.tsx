"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Brain, Dices, History, Palette } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { randomAvatarSeed } from "@/components/game/avatar-traits";
import { GamePinInput } from "@/components/game/game-pin-input";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { ApiError } from "@/lib/http";
import { playSound, preloadSounds } from "@/lib/sound";
import { displayNameSchema } from "@/lib/validation";
import type { GameType } from "@/types/game";
import { playerApi } from "../player-api";
import { savePass, useLastDisplayName, useLastPass } from "../player-storage";

interface FoundSession {
  id: string;
  title: string;
  game_type: GameType;
  status: string;
  event_name: string | null;
  pin: string;
}

export function JoinFlow() {
  const router = useRouter();
  const params = useSearchParams();
  // QR codes link to /join?pin=123456 → prefill and skip straight to the name step.
  const pinFromUrl = (params.get("pin") ?? "").replace(/\D/g, "").slice(0, 6);
  const [pin, setPin] = useState(pinFromUrl);
  const [session, setSession] = useState<FoundSession | null>(null);
  const storedName = useLastDisplayName();
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? storedName;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [avatarSeed, setAvatarSeed] = useState(0);
  const lastPass = useLastPass();

  const lookup = useCallback(async (value: string) => {
    setError(null);
    setLoading(true);
    try {
      const { session: found } = await playerApi.lookup(value);
      setSession({ ...found, pin: value });
      // Chosen on the client after lookup (never during SSR), so there is no hydration mismatch.
      setAvatarSeed(randomAvatarSeed());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't check that PIN.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pinFromUrl.length !== 6) return;
    const timer = window.setTimeout(() => void lookup(pinFromUrl), 0);
    return () => window.clearTimeout(timer);
  }, [pinFromUrl, lookup]);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid name");
      return;
    }
    setError(null);
    setLoading(true);
    preloadSounds();
    try {
      const result = await playerApi.join(session.pin, parsed.data, avatarSeed);
      savePass({
        token: result.token,
        participantId: result.participantId,
        sessionId: result.sessionId,
        displayName: result.displayName,
        pin: session.pin,
        gameType: result.gameType,
        joinedAt: Date.now(),
      });
      playSound("join");
      router.push(`/play/${result.sessionId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't join the game.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
      <AnimatePresence mode="wait">
        {!session ? (
          <motion.section
            key="pin"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="rounded-[2rem] border-2 border-ink bg-paper p-6 shadow-pop sm:p-8"
            aria-labelledby="join-title"
          >
            <h1 id="join-title" className="font-display text-3xl font-extrabold">
              Join a game
            </h1>
            <p className="mt-1 text-muted">Enter the 6-digit PIN on the big screen.</p>
            <form
              className="mt-6 space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (pin.length === 6) void lookup(pin);
              }}
            >
              <GamePinInput value={pin} onChange={setPin} onComplete={(v) => void lookup(v)} error={error} disabled={loading} autoFocus />
              <Button type="submit" size="lg" className="w-full" loading={loading} disabled={pin.length !== 6}>
                Enter <ArrowRight className="h-5 w-5" aria-hidden />
              </Button>
            </form>
            {lastPass ? (
              <button
                type="button"
                onClick={() => router.push(`/play/${lastPass.sessionId}`)}
                className="mt-5 flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-ink/20 px-4 py-3 text-left hover:border-ink"
              >
                <History className="h-5 w-5 shrink-0 text-harvest-dark" aria-hidden />
                <span className="text-sm">
                  <span className="block font-semibold">Rejoin as {lastPass.displayName}</span>
                  <span className="text-muted">Game PIN {lastPass.pin}</span>
                </span>
              </button>
            ) : null}
          </motion.section>
        ) : (
          <motion.section
            key="name"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="rounded-[2rem] border-2 border-ink bg-paper p-6 shadow-pop sm:p-8"
            aria-labelledby="name-title"
          >
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setError(null);
              }}
              className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden /> Change PIN
            </button>
            <div className="flex items-center gap-3 rounded-2xl bg-ink/5 p-3">
              <span className={`grid h-11 w-11 place-items-center rounded-xl border-2 border-ink ${session.game_type === "quiz" ? "bg-harvest" : "bg-grape text-white"}`}>
                {session.game_type === "quiz" ? <Brain className="h-5 w-5" aria-hidden /> : <Palette className="h-5 w-5" aria-hidden />}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{session.title}</p>
                <p className="text-xs text-muted">
                  {session.game_type === "quiz" ? "Harvest Quiz Challenge" : "Pick the Color"}
                  {session.status !== "waiting" ? " · in progress" : ""}
                  {session.event_name ? ` · ${session.event_name}` : ""}
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-col items-center gap-3">
              <ParticipantAvatar name={name || "You"} seed={avatarSeed} size="xl" className="shadow-pop" />
              <Button variant="outline" size="sm" onClick={() => setAvatarSeed(randomAvatarSeed())} aria-label="Shuffle avatar">
                <Dices className="h-4 w-4" aria-hidden /> Shuffle avatar
              </Button>
            </div>
            <form className="mt-4 space-y-4" onSubmit={join}>
              <label htmlFor="display-name" className="block font-display text-2xl font-extrabold">
                What should we call you?
              </label>
              <Input
                id="display-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                autoFocus
                autoComplete="nickname"
                enterKeyHint="go"
                placeholder="Your name"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "join-error" : undefined}
                className="h-14 text-lg"
              />
              {error ? (
                <p id="join-error" role="alert" className="text-sm font-semibold text-berry">
                  {error}
                </p>
              ) : null}
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                Let&apos;s play! <ArrowRight className="h-5 w-5" aria-hidden />
              </Button>
              <p className="text-center text-xs text-muted">Your name will be shown on the leaderboard.</p>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
