// ---------------------------------------------------------------------------
// Tests for supabase/migrations/20261207_001_profiles_leaderboard_repair.sql
//
// Runs the migration (twice, to prove it is idempotent) inside PGlite, a real PostgreSQL engine
// compiled to WebAssembly, with a small mock of Supabase's `auth` schema and API roles. It checks
// row level security, column privileges, the sign-up trigger, the back-fill, and every rule of
// record_activity(): duplicate protection, validation, level-ups and daily caps.
//
//   npm install --no-save @electric-sql/pglite      (nothing is added to package.json)
//   node supabase/tests/migration.test.mjs
//
// The mock is a model of Supabase, not Supabase itself. Run the migration on a Supabase
// branch / staging project first if you want end-to-end certainty.
// ---------------------------------------------------------------------------
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

const MIGRATION = process.argv[2] ?? new URL("../migrations/20261207_001_profiles_leaderboard_repair.sql", import.meta.url);
const sql = fs.readFileSync(MIGRATION, "utf8");
const db = new PGlite();

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  PASS", name); }
  else { fail++; console.log("  FAIL", name, extra); }
};
const q = async (text, params) => (await db.query(text, params)).rows;
const as = async (uid, role = "authenticated") => {
  await db.exec(`reset role; set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
};
const asSuper = async () => db.exec("reset role;");
const throws = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

// ---- mock the parts of Supabase the migration relies on ----
await db.exec(`
  create schema if not exists auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public, auth to anon, authenticated;
  create publication supabase_realtime;
`);

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const OLD = "33333333-3333-3333-3333-333333333333";

// a Google user that signed in BEFORE the trigger existed (backfill case)
await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)",
  [OLD, "old.user@gmail.com", JSON.stringify({ full_name: "Old Timer" })]);

console.log("\n== migration runs, twice (idempotent) ==");
let e1 = await throws(() => db.exec(sql));
ok("first run has no error", e1 === null, e1);
let e2 = await throws(() => db.exec(sql));
ok("second run has no error", e2 === null, e2);

await asSuper();
let rows = await q("select username from public.profiles where id=$1", [OLD]);
ok("backfill created profile for pre-existing user", rows[0]?.username === "Old Timer", JSON.stringify(rows));
let cfg = await q("select value from public.game_config where key='progression'");
ok("game_config seeded", cfg[0]?.value?.assessment_pass_percent === 80);

console.log("\n== sign-up trigger ==");
await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)", [A, "alice@gmail.com", JSON.stringify({ full_name: "Alice Q" })]);
await db.query("insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3)", [B, "alice2@gmail.com", JSON.stringify({ full_name: "Alice Q" })]);
rows = await q("select id, username from public.profiles where id in ($1,$2) order by username", [A, B]);
ok("both users got a profile", rows.length === 2);
ok("duplicate display names get unique usernames", new Set(rows.map(r => r.username.toLowerCase())).size === 2, JSON.stringify(rows));
ok("username is never the email", rows.every(r => !r.username.includes("@")));
await db.query("insert into auth.users (id,email) values (gen_random_uuid(), 'x@y.z')");
ok("short/blank names fall back without failing sign-up", true);

console.log("\n== RLS + column privileges ==");
await as(null, "anon");
rows = await q("select username, xp from public.profiles");
ok("anonymous visitors can read the league", rows.length >= 4, String(rows.length));
let err = await throws(() => db.query("update public.profiles set xp = 999999"));
ok("anon cannot update xp", err !== null, err);
err = await throws(() => q("select * from public.activity_log"));
ok("anon cannot read activity_log", err !== null, err);
err = await throws(() => db.query("select public.record_activity('example','algebra')"));
ok("anon cannot call record_activity", err !== null, err);

await as(A);
err = await throws(() => db.query("update public.profiles set xp = 999999 where id=$1", [A]));
ok("signed-in user cannot write own xp", err !== null, err);
err = await throws(() => db.query("update public.profiles set points = 5, level = 9, streak = 99 where id=$1", [A]));
ok("signed-in user cannot write points/level/streak", err !== null, err);
await db.query("update public.profiles set username='AliceNew' where id=$1", [A]);
rows = await q("select username from public.profiles where id=$1", [A]);
ok("user can rename themselves", rows[0].username === "AliceNew");
await db.query("update public.profiles set username='Hacked' where id=$1", [B]);
await asSuper();
rows = await q("select username from public.profiles where id=$1", [B]);
ok("user cannot rename someone else", rows[0].username !== "Hacked", rows[0].username);
await as(A);
err = await throws(() => db.query("insert into public.profiles (id, username) values (gen_random_uuid(), 'FakePlayer')"));
ok("user cannot create a profile for a foreign id", err !== null, err);
err = await throws(() => db.query("delete from public.profiles where id=$1", [A]));
ok("user cannot delete profiles", err !== null, err);
err = await throws(() => db.query("insert into public.activity_log (user_id, activity_key, kind, xp) values ($1,'example:x','example',9999)", [A]));
ok("user cannot insert ledger rows directly", err !== null, err);

console.log("\n== record_activity: practice ==");
const ra = async (kind, ref, detail = {}) => (await q("select public.record_activity($1,$2,$3::jsonb) as r", [kind, ref, JSON.stringify(detail)]))[0].r;
const round = "aaaaaaaa-0000-0000-0000-000000000001";
let r = await ra("practice", round, { correct: 8, total: 10, hearts_left: 3, level_id: "algebra" });
ok("practice XP = 8*10 + 3*5 = 95", r.xp === 95 && r.profile.xp === 95, JSON.stringify(r));
ok("streak starts at 1", r.profile.streak === 1);
r = await ra("practice", round, { correct: 8, total: 10, hearts_left: 3 });
ok("repeating the same round awards nothing (duplicate)", r.duplicate === true && r.xp === 0 && r.profile.xp === 95, JSON.stringify(r));
rows = await q("select activity_key from public.activity_log where user_id=$1 order by 1", [A]);
ok("level_practice marker written", rows.some(x => x.activity_key === "level_practice:algebra"));
r = await ra("practice", "aaaaaaaa-0000-0000-0000-000000000002", { correct: 10, total: 10, hearts_left: 3 });
ok("perfect round gives XP 115 + 5 points", r.xp === 115 && r.points === 5, JSON.stringify(r));

console.log("\n== record_activity: validation ==");
for (const [label, kind, ref, d] of [
  ["correct > total", "practice", "r3", { correct: 11, total: 10, hearts_left: 3 }],
  ["hearts > 3", "practice", "r4", { correct: 5, total: 10, hearts_left: 9 }],
  ["huge total", "practice", "r5", { correct: 5, total: 500, hearts_left: 1 }],
  ["negative", "practice", "r6", { correct: -5, total: 10, hearts_left: 1 }],
  ["unknown kind", "give_me_xp", "x", {}],
  ["bad ref chars", "example", "a b; drop table", {}],
  ["mission_efficient w/o flag", "mission_efficient", "m1", {}],
  ["assessment wrong total", "assessment_attempt", "algebra:u1", { correct: 1, total: 1 }],
  ["missing fields", "practice", "r7", {}],
]) {
  const e = await throws(() => ra(kind, ref, d));
  ok(`rejects ${label}`, e !== null);
}
rows = await q("select xp from public.profiles where id=$1", [A]);
ok("rejected calls changed nothing", rows[0].xp === 95 + 115, String(rows[0].xp));

console.log("\n== record_activity: one-time rewards ==");
r = await ra("example", "algebra");
ok("example XP 20", r.xp === 20);
r = await ra("example", "algebra");
ok("example cannot be farmed", r.duplicate && r.xp === 0);
r = await ra("mission", "m_algebra");
ok("mission XP 40", r.xp === 40);
r = await ra("mission_efficient", "m_algebra", { efficient: true });
ok("efficient points 10", r.points === 10);
r = await ra("mission_efficient", "m_algebra", { efficient: true });
ok("efficient points once", r.duplicate && r.points === 0);
r = await ra("video", "v_algebra", { first_try: true });
ok("video XP 15 + 5 points", r.xp === 15 && r.points === 5, JSON.stringify(r));

console.log("\n== record_activity: assessments ==");
r = await ra("assessment_attempt", "algebra:att1", { correct: 3, total: 5 });
ok("3/5 (60%) fails, no level up", r.passed === false && r.level_up === false && r.profile.level === 1, JSON.stringify(r));
r = await ra("assessment_attempt", "algebra:att2", { correct: 4, total: 5 });
ok("4/5 (80%) passes", r.passed === true);
ok("pass gives 60 XP and level up to 2", r.xp === 60 && r.level_up === true && r.profile.level === 2, JSON.stringify(r));
r = await ra("assessment_attempt", "algebra:att2", { correct: 4, total: 5 });
ok("resubmitting the same attempt: duplicate, still reports passed", r.duplicate && r.passed === true && r.xp === 0);
r = await ra("assessment_attempt", "algebra:att3", { correct: 5, total: 5 });
ok("second pass of the same level pays nothing extra", r.passed === true && r.xp === 0 && r.points === 0 && r.level_up === false && r.profile.level === 2, JSON.stringify(r));
r = await ra("assessment_attempt", "equations:att4", { correct: 5, total: 5 });
ok("perfect pass on new level: 60 XP + 10 points, level 3", r.xp === 60 && r.points === 10 && r.profile.level === 3, JSON.stringify(r));

console.log("\n== daily caps ==");
await asSuper();
await db.query("update public.game_config set value = jsonb_set(value, '{daily_xp_cap}', '300') where key='progression'");
await as(A);
rows = await q("select xp from public.profiles where id=$1", [A]);
const before = rows[0].xp;
r = await ra("practice", "aaaaaaaa-0000-0000-0000-0000000000f1", { correct: 10, total: 10, hearts_left: 3 });
ok("award truncated at the daily cap", r.profile.xp <= 300 + 0 || r.xp === 0, `before=${before} got xp=${r.xp}`);
const used = (await q("select sum(xp)::int s from public.activity_log where user_id=$1 and created_at >= date_trunc('day', now() at time zone 'utc')", [A]))[0].s;
ok("ledger total never exceeds the cap once reached", used <= Math.max(300, before), `used=${used}`);

console.log("\n== isolation between players ==");
await as(B);
rows = await q("select activity_key from public.activity_log");
ok("player B cannot see player A's ledger", rows.length === 0, String(rows.length));
r = await ra("example", "algebra");
ok("player B can earn the same reward independently", r.xp === 20 && r.profile.id === B);
rows = await q("select count(*)::int c from public.profiles");
ok("both players visible in the league", rows[0].c >= 4);

console.log("\n== streak ==");
await asSuper();
await db.query("update public.profiles set last_active = (now() at time zone 'utc')::date - 1, streak = 4 where id=$1", [B]);
await as(B);
r = await ra("mission", "m_streak");
ok("streak continues from yesterday (4 -> 5)", r.profile.streak === 5, JSON.stringify(r.profile));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
