/**
 * In-process Postgres (PGlite/WASM) loaded with the real Supabase migrations.
 *
 * A small prelude emulates the parts of the Supabase platform the migrations rely on:
 *   - roles anon / authenticated / service_role and their default privileges
 *   - auth.users + auth.uid() (driven by the `request.jwt.claim.sub` setting, like PostgREST)
 *   - realtime.send() (recorded into realtime.sent so tests can assert broadcasts)
 *
 * This lets us exercise RLS, grants, the scoring engine, race guards and the full
 * multiplayer flow without Docker.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const PRELUDE = `
create schema if not exists auth;
create schema if not exists extensions;
create schema if not exists realtime;

do $$ begin
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;

grant usage on schema public, auth, extensions, realtime to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

create table realtime.sent (
  id serial primary key,
  topic text, event text, payload jsonb, private boolean,
  at timestamptz default clock_timestamp()
);
grant all on realtime.sent to anon, authenticated, service_role;
grant usage on sequence realtime.sent_id_seq to anon, authenticated, service_role;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true)
returns void language sql security definer as $$
  insert into realtime.sent (topic, event, payload, private) values (topic, event, payload, private)
$$;
grant execute on function realtime.send(jsonb, text, text, boolean) to anon, authenticated, service_role;
`;

const MIGRATIONS_DIR = path.join(__dirname, "..", "..", "supabase", "migrations");

export type Db = PGlite;

export async function createTestDb(): Promise<Db> {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(PRELUDE);
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  return db;
}

type Role = "anon" | "authenticated" | "service_role";

/** Runs `fn` inside a transaction as the given API role (and user id for authenticated). */
export async function as<T>(db: Db, role: Role, userId: string | null, fn: (tx: Db) => Promise<T>): Promise<T> {
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ""]);
    await db.exec(`set local role ${role}`);
    const result = await fn(db);
    await db.exec("commit");
    return result;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}

export async function rpc<T = unknown>(
  db: Db,
  role: Role,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  return as(db, role, userId, async (tx) => {
    const result = await tx.query<{ r: T }>(sql, params);
    return result.rows[0]?.r as T;
  });
}

export async function createUser(db: Db, email: string, role?: "super_admin" | "admin" | "host"): Promise<string> {
  const res = await db.query<{ id: string }>(`insert into auth.users (email) values ($1) returning id`, [email]);
  const id = res.rows[0].id;
  if (role) {
    await db.query(`insert into public.admin_roles (user_id, role) values ($1, $2)`, [id, role]);
  }
  return id;
}

export function tokenHash(seed: string): string {
  // Deterministic 64-hex "hash" for tests (the app uses real SHA-256 of a random token).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHash } = require("node:crypto") as typeof import("node:crypto");
  return createHash("sha256").update(seed).digest("hex");
}

/** Moves a session's current round window into the past/future (simulates time passing). */
export async function shiftRound(db: Db, sessionId: string, seconds: number): Promise<void> {
  await db.query(
    `update public.game_rounds set started_at = started_at + make_interval(secs => $2),
            ends_at = ends_at + make_interval(secs => $2)
      where id = (select current_round_id from public.game_sessions where id = $1)`,
    [sessionId, seconds],
  );
}
