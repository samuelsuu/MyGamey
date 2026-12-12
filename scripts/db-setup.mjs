/**
 * Applies a SQL file to the database in DATABASE_URL inside one transaction.
 *   node --env-file=.env.local scripts/db-setup.mjs supabase/setup/run-once.sql
 */
import { readFileSync } from "node:fs";
import pg from "pg";

const file = process.argv[2] ?? "supabase/setup/run-once.sql";
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (add it to .env.local).");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query("begin");
  await client.query(readFileSync(file, "utf8"));
  await client.query("commit");
  console.log(`✔ Applied ${file}`);
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  console.error(`✖ Failed, rolled back: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
