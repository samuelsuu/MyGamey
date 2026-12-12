import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="border-t-2 border-ink/10 bg-paper">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">Live games for youth nights, fellowships and community gatherings at Lightworld City. Play. Shout. Win.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
          <Link href="/join" className="hover:underline">Join a game</Link>
          <Link href="/games" className="hover:underline">Games</Link>
          <Link href="/practice" className="hover:underline">Practice</Link>
          <Link href="/leaderboard" className="hover:underline">Leaderboard</Link>
          <Link href="/host" className="hover:underline">Host login</Link>
        </nav>
      </div>
    </footer>
  );
}
