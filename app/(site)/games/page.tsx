import { Brain, Clock, Flame, Heart, Layers, Palette, Repeat, Trophy, Zap } from "lucide-react";
import type { Metadata } from "next";
import { GameCard } from "@/components/game/game-card";
import { ButtonLink } from "@/components/ui/button";
import { ColorArt, QuizArt } from "@/features/marketing/game-art";

export const metadata: Metadata = { title: "Games" };

const QUIZ_POINTS = [
  { icon: Zap, title: "Speed matters", body: "Correct answers earn up to 1,000 points – the faster you lock in, the more you keep." },
  { icon: Trophy, title: "Live leaderboard", body: "Rankings, gains and position changes after every question." },
  { icon: Clock, title: "Server-timed", body: "Every phone runs on the same clock; late answers simply don't count." },
];

const COLOR_MODES = [
  { icon: Zap, title: "Color Reaction", body: "PICK BLUE! Tap the matching tile – the timer shrinks as you level up." },
  { icon: Repeat, title: "Color Memory", body: "Watch the pads flash, then repeat the sequence. One more colour each round." },
  { icon: Layers, title: "Reverse Color", body: "DO NOT PICK RED. Tap anything except the banned colour(s)." },
];

export default function GamesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="max-w-2xl">
        <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-harvest-dark">Choose a game</p>
        <h1 className="mt-1 font-display text-5xl font-extrabold">The Games</h1>
        <p className="mt-3 text-lg text-muted">Both games run live with a host on the big screen and players on their phones. Pick the Color also has a solo practice mode.</p>
      </header>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <GameCard
          accent="harvest"
          title="Harvest Quiz Challenge"
          tagline="Kahoot-style live quiz"
          description="Multiple choice and true/false questions with images, timers and points – built by your team, saved for future events."
          href="/join"
          cta="Join with a PIN"
          secondary={{ href: "/host", label: "Host a quiz" }}
          art={<QuizArt />}
        />
        <GameCard
          accent="grape"
          title="Pick the Color"
          tagline="Reaction · Memory · Reverse"
          description="A fast colour game for all ages. Compete live as a group, or practise on your own to beat your best."
          href="/practice"
          cta="Practice solo"
          secondary={{ href: "/host/color/new", label: "Host a competition" }}
          art={<ColorArt />}
        />
      </div>

      <section className="mt-14 grid gap-8 lg:grid-cols-2" aria-label="Game details">
        <div className="rounded-[2rem] border-2 border-ink bg-paper p-6">
          <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold">
            <Brain className="h-6 w-6 text-harvest-dark" aria-hidden /> Harvest Quiz Challenge
          </h2>
          <ul className="mt-5 space-y-4">
            {QUIZ_POINTS.map((p) => (
              <li key={p.title} className="flex gap-3">
                <p.icon className="mt-0.5 h-5 w-5 shrink-0 text-harvest-dark" aria-hidden />
                <div>
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-sm text-muted">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[2rem] border-2 border-ink bg-paper p-6">
          <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold">
            <Palette className="h-6 w-6 text-grape" aria-hidden /> Pick the Color modes
          </h2>
          <ul className="mt-5 space-y-4">
            {COLOR_MODES.map((p) => (
              <li key={p.title} className="flex gap-3">
                <p.icon className="mt-0.5 h-5 w-5 shrink-0 text-grape" aria-hidden />
                <div>
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-sm text-muted">{p.body}</p>
                </div>
              </li>
            ))}
            <li className="flex gap-3 text-sm text-muted">
              <Heart className="h-5 w-5 shrink-0 text-berry" aria-hidden /> Lives, levels and
              <Flame className="h-5 w-5 shrink-0 text-harvest" aria-hidden /> combo streaks in every mode.
            </li>
          </ul>
        </div>
      </section>

      <div className="mt-12 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/join" size="lg">
          I have a PIN
        </ButtonLink>
        <ButtonLink href="/host" size="lg" variant="outline">
          I&apos;m hosting
        </ButtonLink>
      </div>
    </div>
  );
}
