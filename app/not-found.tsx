import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-seeds px-6 text-center">
      <Logo />
      <p className="font-display text-8xl font-black text-harvest">404</p>
      <h1 className="font-display text-3xl font-extrabold">This page wandered off the field</h1>
      <p className="max-w-sm text-muted">The link may be old, or the game has ended. Grab a PIN from the big screen and jump back in.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink href="/join">Join a game</ButtonLink>
        <ButtonLink href="/" variant="outline">
          Home
        </ButtonLink>
      </div>
    </main>
  );
}
