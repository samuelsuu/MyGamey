/**
 * Multiplayer load / soak test against a running deployment, through the real HTTP API.
 *
 *   npm run load-test -- --url http://localhost:3000 --pin 123456 --players 200
 *
 * 1. Open a quiz (or colour) lobby as a host and note the PIN.
 * 2. Run this script: it joins N simulated players (staggered), keeps them polling like
 *    real phones, and answers each quiz question at a random moment (some deliberately
 *    double-submit to exercise duplicate protection). In colour games each bot plays
 *    challenges with ~80 % accuracy.
 * 3. Drive the game from the host screen. Watch for errors in the summary.
 *
 * Reports join latency percentiles, request counts by outcome and any unexpected errors.
 */
export {};

interface Args {
  url: string;
  pin: string;
  players: number;
  pollMs: number;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (name: string, fallback?: string) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : fallback;
  };
  const pin = get("pin");
  if (!pin) {
    console.error("Usage: npm run load-test -- --url http://localhost:3000 --pin 123456 [--players 200] [--poll 3000]");
    process.exit(1);
  }
  return { url: (get("url", "http://localhost:3000") as string).replace(/\/$/, ""), pin, players: Number(get("players", "50")), pollMs: Number(get("poll", "3000")) };
}

const args = parseArgs();
const stats = { joined: 0, joinFailed: 0, answers: 0, duplicatesRejected: 0, lateRejected: 0, colorSubmits: 0, errors: new Map<string, number>() };
const joinLatencies: number[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function countError(code: string) {
  stats.errors.set(code, (stats.errors.get(code) ?? 0) + 1);
}

async function call<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<{ ok: boolean; status: number; body: T & { error?: { code: string } } }> {
  const res = await fetch(`${args.url}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { code: string } };
  return { ok: res.ok, status: res.status, body };
}

interface State {
  session: { status: string; phase: string; game_type: string };
  round: null | { id: string; started_at: string; ends_at: string; closed: boolean; my_answer: unknown; options: { index: number }[] };
  color: null | { open_challenge: unknown };
}

async function bot(i: number, stop: { done: boolean }) {
  await sleep(Math.random() * Math.min(20_000, args.players * 40)); // staggered arrivals
  const t0 = performance.now();
  const join = await call<{ token: string; sessionId: string }>("/api/play/join", {
    method: "POST",
    body: JSON.stringify({ pin: args.pin, displayName: `Bot ${String(i).padStart(3, "0")}` }),
  });
  joinLatencies.push(performance.now() - t0);
  if (!join.ok) {
    stats.joinFailed++;
    countError(join.body.error?.code ?? `http_${join.status}`);
    return;
  }
  stats.joined++;
  const { token, sessionId } = join.body;
  const answered = new Set<string>();

  while (!stop.done) {
    const st = await call<State>(`/api/play/${sessionId}/state`, { token });
    if (!st.ok) {
      countError(st.body.error?.code ?? `http_${st.status}`);
      await sleep(args.pollMs);
      continue;
    }
    const s = st.body;
    if (s.session.status === "completed" || s.session.status === "cancelled") break;

    if (s.session.game_type === "quiz" && s.session.phase === "question" && s.round && !s.round.closed && !answered.has(s.round.id)) {
      const start = Date.parse(s.round.started_at);
      const end = Date.parse(s.round.ends_at);
      const wait = Math.max(0, start - Date.now()) + Math.random() * Math.max(0, end - Math.max(start, Date.now()) - 500);
      await sleep(wait);
      const option = s.round.options[Math.floor(Math.random() * s.round.options.length)].index;
      const doubleTap = Math.random() < 0.1;
      const submits = [call(`/api/play/${sessionId}/answer`, { method: "POST", token, body: JSON.stringify({ roundId: s.round.id, optionIndex: option }) })];
      if (doubleTap) submits.push(call(`/api/play/${sessionId}/answer`, { method: "POST", token, body: JSON.stringify({ roundId: s.round.id, optionIndex: option }) }));
      for (const r of await Promise.all(submits)) {
        if (r.ok) stats.answers++;
        else if (r.body.error?.code === "already_answered") stats.duplicatesRejected++;
        else if (r.body.error?.code === "time_up" || r.body.error?.code === "round_closed") stats.lateRejected++;
        else countError(r.body.error?.code ?? `http_${r.status}`);
      }
      answered.add(s.round.id);
      continue;
    }

    if (s.session.game_type === "color" && s.session.phase === "playing" && s.session.status === "active") {
      const issued = await call<{ status: string; challenge?: { id: string; display_ms: number; payload: { kind: string; tiles?: string[]; sequence?: string[]; instruction?: { color?: string; colors?: string[] } } } }>(
        `/api/play/${sessionId}/color/challenge`,
        { method: "POST", token, body: "{}" },
      );
      if (!issued.ok) {
        countError(issued.body.error?.code ?? `http_${issued.status}`);
        await sleep(1000);
        continue;
      }
      if (issued.body.status === "finished" || !issued.body.challenge) {
        await sleep(args.pollMs);
        continue;
      }
      const c = issued.body.challenge;
      await sleep(c.display_ms + 300 + Math.random() * 700);
      const p = c.payload;
      let selection: unknown;
      const accurate = Math.random() < 0.8;
      if (p.kind === "memory") selection = { sequence: accurate ? p.sequence : [...(p.sequence ?? [])].reverse() };
      else {
        const tiles = p.tiles ?? [];
        const good = tiles.findIndex((t) => (p.kind === "reaction" ? t === p.instruction?.color : !p.instruction?.colors?.includes(t)));
        selection = { index: accurate && good >= 0 ? good : Math.floor(Math.random() * tiles.length) };
      }
      const sub = await call(`/api/play/${sessionId}/color/submit`, { method: "POST", token, body: JSON.stringify({ challengeId: c.id, selection }) });
      if (sub.ok) stats.colorSubmits++;
      else countError(sub.body.error?.code ?? `http_${sub.status}`);
      continue;
    }

    await sleep(args.pollMs * (0.8 + Math.random() * 0.4));
  }
}

function pct(values: number[], p: number) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
}

const stopSignal = { done: false };
process.on("SIGINT", () => {
  stopSignal.done = true;
});
console.log(`Spawning ${args.players} players against ${args.url} (PIN ${args.pin}). Ctrl+C to stop.`);
const ticker = setInterval(() => {
  console.log(`joined=${stats.joined} failed=${stats.joinFailed} answers=${stats.answers} dupRejected=${stats.duplicatesRejected} late=${stats.lateRejected} colorSubmits=${stats.colorSubmits}`);
}, 5000);
await Promise.all(Array.from({ length: args.players }, (_, i) => bot(i + 1, stopSignal)));
clearInterval(ticker);
console.log("\n=== Summary ===");
console.log(`Joined: ${stats.joined}/${args.players}  join p50=${pct(joinLatencies, 50)}ms p95=${pct(joinLatencies, 95)}ms p99=${pct(joinLatencies, 99)}ms`);
console.log(`Quiz answers accepted: ${stats.answers}, duplicate submits rejected: ${stats.duplicatesRejected}, late rejected: ${stats.lateRejected}`);
console.log(`Colour submissions: ${stats.colorSubmits}`);
console.log("Unexpected errors:", stats.errors.size ? Object.fromEntries(stats.errors) : "none");
