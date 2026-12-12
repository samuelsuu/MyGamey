import { ArrowRight, MonitorPlay, PartyPopper, QrCode, Smartphone } from "lucide-react";
import Link from "next/link";
import { GameCard } from "@/components/game/game-card";
import { ButtonLink } from "@/components/ui/button";
import { TopPlayersTable } from "@/features/leaderboard/components/top-players-table";
import { getPublicLeaderboard } from "@/features/leaderboard/public-leaderboard";
import { ColorArt, QuizArt } from "@/features/marketing/game-art";
import { HeroCollage } from "@/features/marketing/hero-collage";

// Refresh the leaderboard preview at most once a minute (ISR).
export const revalidate = 60;

export default async function LandingPage() {
  const top = await getPublicLeaderboard({ limit: 5 });

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-seeds">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-24 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-sun px-3 py-1 text-xs font-extrabold uppercase tracking-[0.18em]">
              <PartyPopper className="h-4 w-4" aria-hidden /> Welcome to Harvest Blitz
            </p>
            <h1 className="mt-5 text-balance font-display text-5xl font-extrabold leading-[0.95] sm:text-6xl lg:text-7xl">
              Gather. Play.
              <br />
              <span className="relative inline-block">
                <span className="relative z-10">Celebrate</span>
                <span aria-hidden className="absolute inset-x-0 bottom-1 -z-0 h-4 rotate-[-1deg] bg-harvest/70 sm:h-5" />
              </span>{" "}
              together.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink/75">
              Harvest Blitz by Lightworld City brings everyone into the game – live Bible &amp; trivia quizzes on the big screen and
              lightning-fast colour challenges, played from any phone. No app, no sign-up: just a PIN.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/join" size="xl">
                <Smartphone className="h-6 w-6" aria-hidden /> Join a game
              </ButtonLink>
              <ButtonLink href="/host" size="xl" variant="outline">
                <MonitorPlay className="h-6 w-6" aria-hidden /> Host a game
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-muted">
              Just want to warm up?{" "}
              <Link href="/practice" className="font-semibold text-ink underline decoration-harvest decoration-2 underline-offset-4">
                Practice Pick the Color solo
              </Link>
            </p>
          </div>
          <HeroCollage />
        </div>
      </section>

      {/* Games */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="games-heading">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-harvest-dark">Two games, one arena</p>
            <h2 id="games-heading" className="mt-1 font-display text-4xl font-extrabold">
              Pick your challenge
            </h2>
          </div>
          <Link href="/games" className="inline-flex items-center gap-1 font-semibold hover:underline">
            All game details <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <GameCard
            accent="harvest"
            title="Harvest Quiz Challenge"
            tagline="Live multiplayer quiz"
            description="Questions on the big screen, answers on your phone. Faster correct answers earn more points – watch the leaderboard shuffle after every round."
            href="/join"
            cta="Join a quiz"
            secondary={{ href: "/host", label: "Host a quiz" }}
            features={["Up to 1,000 pts per question", "Speed bonus", "Live leaderboard"]}
            art={<QuizArt />}
          />
          <GameCard
            accent="grape"
            title="Pick the Color"
            tagline="Reaction · Memory · Reverse"
            description="Tap the right colour before time runs out, repeat flashing patterns, or dodge the banned colour. It gets faster every level."
            href="/practice"
            cta="Practice now"
            secondary={{ href: "/host/color/new", label: "Host a competition" }}
            features={["3 game modes", "Combo streaks", "Lives & levels"]}
            art={<ColorArt />}
          />
        </div>
      </section>

      {/* How it works + leaderboard */}
      <section className="border-y-2 border-ink/10 bg-paper">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl font-extrabold">How it works</h2>
            <ol className="mt-6 space-y-4">
              {[
                { icon: MonitorPlay, title: "The host opens a game", body: "A PIN and QR code appear on the projector." },
                { icon: QrCode, title: "Everyone joins in seconds", body: "Scan the code or enter the PIN at /join and pick a name." },
                { icon: PartyPopper, title: "Play live, celebrate together", body: "Answer on your phone, climb the leaderboard, crown the winners." },
              ].map((step, i) => (
                <li key={step.title} className="flex gap-4 rounded-2xl border-2 border-ink/10 bg-white p-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-sun font-display text-xl font-black">{i + 1}</span>
                  <div>
                    <p className="flex items-center gap-2 font-display text-lg font-bold">
                      <step.icon className="h-5 w-5 text-harvest-dark" aria-hidden /> {step.title}
                    </p>
                    <p className="text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-3xl font-extrabold">Top of the harvest</h2>
              <Link href="/leaderboard" className="inline-flex items-center gap-1 text-sm font-semibold hover:underline">
                Full leaderboard <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className="mt-6">
              <TopPlayersTable rows={top} compact />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
