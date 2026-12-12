"use client";

import { ArrowLeft, Play } from "lucide-react";
import Link from "next/link";
import { SoundToggle } from "@/components/game/sound-toggle";
import { preloadSounds } from "@/lib/sound";
import type { ColorMode } from "@/lib/scoring";
import { formatScore } from "@/utils/format";
import { MODE_INFO } from "../engine";
import { usePracticeGame } from "../use-practice-game";
import { ChallengeStage } from "./challenge-stage";
import { FeedbackFlash } from "./feedback-flash";
import { GameHud } from "./game-hud";
import { GameOverCard } from "./game-over-card";
import { LeadInCountdown } from "./lead-in-countdown";
import { ModeArt } from "./mode-art";

/** Full-screen single-player Pick the Color. */
export function PracticeGame({ mode }: { mode: ColorMode }) {
  const game = usePracticeGame(mode);
  const info = MODE_INFO[mode];

  const begin = () => {
    preloadSounds();
    game.start();
  };

  return (
    <main id="main" className="stage flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <Link href="/practice" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Modes
        </Link>
        <p className="truncate font-display text-lg font-extrabold">{info.title}</p>
        <SoundToggle dark />
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 pb-8 pt-4 sm:px-6 safe-bottom">
        {game.status === "ready" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
            <ModeArt mode={mode} className="w-36" />
            <div>
              <h1 className="font-display text-4xl font-extrabold sm:text-5xl">{info.title}</h1>
              <p className="mt-2 text-lg text-sun">{info.tagline}</p>
              <p className="mx-auto mt-3 max-w-md text-white/75">{info.howTo}</p>
            </div>
            <ul className="flex flex-wrap justify-center gap-2 text-xs font-bold text-white/80">
              <li className="rounded-full bg-white/10 px-3 py-1">3 lives</li>
              <li className="rounded-full bg-white/10 px-3 py-1">Faster = more points</li>
              <li className="rounded-full bg-white/10 px-3 py-1">Combos up to ×2</li>
              <li className="rounded-full bg-white/10 px-3 py-1">Keys 1–9 work too</li>
            </ul>
            {game.best != null ? <p className="text-sm text-white/60">Your best: {formatScore(game.best)}</p> : null}
            <button
              type="button"
              onClick={begin}
              autoFocus
              className="inline-flex h-16 items-center gap-3 rounded-[1.25rem] border-2 border-ink bg-harvest px-9 text-xl font-bold text-ink shadow-[0_5px_0_0_rgb(0_0_0/0.5)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none"
            >
              <Play className="h-6 w-6" aria-hidden /> Start
            </button>
          </div>
        ) : null}

        {game.status === "countdown" ? <LeadInCountdown startsAt={game.startsAt} now={game.now} /> : null}

        {game.status === "playing" && game.challenge ? (
          <div className="flex w-full flex-1 flex-col items-center gap-4">
            <GameHud stats={game.hud} className="max-w-xl" />
            <FeedbackFlash feedback={game.feedback} feedbackKey={game.challenge.id} />
            <div className="flex w-full flex-1 flex-col items-center justify-center">
              <ChallengeStage
                challenge={game.challenge}
                now={game.now}
                locked={game.feedback !== null}
                feedback={game.feedback}
                onAnswer={game.answer}
                onExpire={game.expire}
              />
            </div>
          </div>
        ) : null}

        {game.status === "over" ? (
          <div className="flex flex-1 items-center justify-center">
            <GameOverCard
              title="Game over"
              subtitle={info.title}
              stats={{ score: game.run.score, correct: game.run.correct, answered: game.run.answered, bestStreak: game.run.bestStreak, level: game.run.level }}
              best={game.best}
              isNewBest={game.isNewBest}
              onPlayAgain={begin}
            >
              <Link href="/practice" className="mt-4 inline-block text-sm font-semibold text-white/70 underline underline-offset-4 hover:text-white">
                Try another mode
              </Link>
            </GameOverCard>
          </div>
        ) : null}
      </div>
    </main>
  );
}
