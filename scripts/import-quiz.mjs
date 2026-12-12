/**
 * Imports quiz JSON files into the database (published, owned by an admin account).
 *
 *   npm run quiz:import -- content/quizzes/bible-challenge.json [--owner you@example.com] [--draft] [--replace]
 *
 * File format:
 *   { "title", "description", "category": "<category slug>", "questions": [
 *       { "type": "multiple_choice", "prompt", "options": ["A","B","C","D"], "answer": <0-based index>,
 *         "time": 20, "points": 1000 },
 *       { "type": "true_false", "prompt", "answer": true|false } ] }
 *
 * Same rules as the editor: 2–4 options, exactly one correct, time 5–120 s, points 0–2000.
 * Without --replace, a quiz with the same title is skipped. Runs in one transaction.
 */
import { readFileSync } from "node:fs";
import pg from "pg";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const files = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--owner");
if (!files.length || !process.env.DATABASE_URL) {
  console.error("Usage: npm run quiz:import -- <file.json> [...] [--owner email] [--draft] [--replace]  (DATABASE_URL required)");
  process.exit(1);
}

function validate(quiz, file) {
  const fail = (msg) => {
    throw new Error(`${file}: ${msg}`);
  };
  if (!quiz.title || quiz.title.length > 120) fail("title is required (≤120 chars)");
  if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) fail("needs at least one question");
  return quiz.questions.map((q, i) => {
    const where = `question ${i + 1}`;
    if (!q.prompt || q.prompt.length > 300) fail(`${where}: prompt is required (≤300 chars)`);
    const type = q.type ?? "multiple_choice";
    let options;
    if (type === "true_false") {
      if (typeof q.answer !== "boolean") fail(`${where}: true_false answer must be true or false`);
      options = [
        { label: "True", correct: q.answer === true },
        { label: "False", correct: q.answer === false },
      ];
    } else {
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) fail(`${where}: needs 2–4 options`);
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) fail(`${where}: answer must be an option index`);
      options = q.options.map((label, j) => {
        if (!label || String(label).length > 120) fail(`${where}: option ${j + 1} is empty or too long`);
        return { label: String(label), correct: j === q.answer };
      });
    }
    const time = q.time ?? (type === "true_false" ? 10 : 20);
    const points = q.points ?? 1000;
    if (time < 5 || time > 120) fail(`${where}: time must be 5–120 seconds`);
    if (points < 0 || points > 2000) fail(`${where}: points must be 0–2000`);
    return { type, prompt: q.prompt, time, points, options };
  });
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query("begin");
  let ownerId = null;
  if (opt("owner")) {
    const r = await client.query("select id from public.profiles where lower(email) = lower($1)", [opt("owner")]);
    if (!r.rows[0]) throw new Error(`No profile for ${opt("owner")}`);
    ownerId = r.rows[0].id;
  } else {
    const r = await client.query("select user_id from public.admin_roles where role = 'super_admin' order by created_at limit 1");
    ownerId = r.rows[0]?.user_id ?? null;
  }

  for (const file of files) {
    const quiz = JSON.parse(readFileSync(file, "utf8"));
    const questions = validate(quiz, file);
    const existing = await client.query("select id from public.quizzes where title = $1", [quiz.title]);
    if (existing.rows[0]) {
      if (!flag("replace")) {
        console.log(`• Skipped "${quiz.title}" (already exists – use --replace to overwrite)`);
        continue;
      }
      await client.query("delete from public.quizzes where id = $1", [existing.rows[0].id]);
    }
    const category = quiz.category
      ? (await client.query("select id from public.quiz_categories where slug = $1", [quiz.category])).rows[0]?.id ?? null
      : null;
    const { rows } = await client.query(
      "insert into public.quizzes (title, description, category_id, created_by, is_published) values ($1, $2, $3, $4, $5) returning id",
      [quiz.title, quiz.description ?? null, category, ownerId, !flag("draft")],
    );
    const quizId = rows[0].id;
    for (const [position, q] of questions.entries()) {
      const qr = await client.query(
        "insert into public.quiz_questions (quiz_id, position, question_type, prompt, time_limit_seconds, points) values ($1, $2, $3, $4, $5, $6) returning id",
        [quizId, position, q.type, q.prompt, q.time, q.points],
      );
      for (const [i, o] of q.options.entries()) {
        await client.query("insert into public.quiz_options (question_id, position, label, is_correct) values ($1, $2, $3, $4)", [
          qr.rows[0].id,
          i,
          o.label,
          o.correct,
        ]);
      }
    }
    const tf = questions.filter((q) => q.type === "true_false").length;
    console.log(`✔ Imported "${quiz.title}" – ${questions.length} questions (${questions.length - tf} multiple choice, ${tf} true/false)`);
  }
  await client.query("commit");
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  console.error(`✖ ${error.message} – nothing was imported`);
  process.exitCode = 1;
} finally {
  await client.end();
}
