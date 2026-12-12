/**
 * Bootstrap / emergency role assignment using the service role.
 *
 *   npm run admin:grant -- someone@example.com super_admin
 *
 * The person must have signed up (or been invited) first so their profile exists.
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment
 * (load .env.local with `node --env-file=.env.local` – the npm script does this).
 */
import { createClient } from "@supabase/supabase-js";

const [email, role = "host"] = process.argv.slice(2);
const ROLES = ["super_admin", "admin", "host"];

if (!email || !ROLES.includes(role)) {
  console.error("Usage: npm run admin:grant -- <email> <super_admin|admin|host>");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env.local).");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await supabase.rpc("grant_role_by_email", { p_email: email, p_role: role });
if (error) {
  console.error(error.message === "user_not_found" ? `No account found for ${email}. Sign up / invite them first.` : error.message);
  process.exit(1);
}
console.log(`✔ ${email} is now ${role} (user ${data as string})`);
