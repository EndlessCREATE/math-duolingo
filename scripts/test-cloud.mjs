// ---------------------------------------------------------------------------
// Tests for app/cloud.js (the Supabase data layer) against a stub client.   Run with:
//     node scripts/test-cloud.mjs
//
// No network and no real project: it checks OUR logic: profile creation without duplicates, the
// reward call, graceful handling of an un-migrated database and the OAuth error messages.
// ---------------------------------------------------------------------------

import {
  clearAuthRedirectParams,
  ensureProfile,
  fetchGameConfig,
  fetchMyActivity,
  fetchPlayers,
  isMissingSchema,
  readAuthRedirectError,
  recordActivity,
} from "../app/cloud.js";

let failures = 0;
let checks = 0;
const ok = (cond, msg) => {
  checks++;
  if (!cond) {
    failures++;
    console.error("  ✗", msg);
  }
};
const section = (t) => console.log(`\n${t}`);

/** Minimal chainable stand-in for supabase-js. `handlers` decide the result of each terminal call. */
function stubClient(handlers) {
  const calls = [];
  const from = (table) => {
    const state = { table, op: "select", cols: null, filters: [], payload: null };
    const chain = {
      select(cols) { state.cols = cols; return chain; },
      insert(payload) { state.op = "insert"; state.payload = payload; return chain; },
      eq(col, val) { state.filters.push([col, val]); return chain; },
      order() { return chain; },
      limit() { return chain; },
      maybeSingle() { return chain.then((r) => r); },
      then(resolve, reject) {
        calls.push({ ...state });
        return Promise.resolve(handlers.from(state)).then(resolve, reject);
      },
    };
    return chain;
  };
  return { from, rpc: async (name, args) => { calls.push({ rpc: name, args }); return handlers.rpc(name, args); }, calls };
}

const user = { id: "u-1", email: "kid@gmail.com", user_metadata: { full_name: "Kid Coder" } };

/* ====================================================================== */
section("isMissingSchema");
ok(isMissingSchema({ code: "PGRST202" }), "missing function");
ok(isMissingSchema({ code: "PGRST205" }), "missing table");
ok(isMissingSchema({ code: "42703" }), "missing column");
ok(isMissingSchema({ message: "Could not find the function public.record_activity" }), "message form");
ok(!isMissingSchema({ code: "23505", message: "duplicate key" }), "ordinary errors are not 'missing schema'");
ok(!isMissingSchema(null), "null is safe");

/* ====================================================================== */
section("recordActivity");
{
  const profile = { id: "u-1", username: "Kid", xp: 95, streak: 1 }; // an old row without points/level
  const client = stubClient({ rpc: () => ({ data: { profile, xp: 95, points: 0, duplicate: false, passed: false, level_up: false }, error: null }) });
  const { result, error } = await recordActivity(client, "practice", "round-1", { correct: 8, total: 10, hearts_left: 3 });
  ok(!error && result.xp === 95, "returns the server result");
  ok(client.calls[0].rpc === "record_activity", "calls the record_activity function");
  ok(client.calls[0].args.p_kind === "practice" && client.calls[0].args.p_ref === "round-1", "sends kind + ref (the ledger key is built on the server)");
  ok(client.calls[0].args.p_detail.hearts_left === 3, "sends the detail");
  ok(result.profile.points === 0 && result.profile.level === 1, "fills points/level defaults for old rows");
  ok(!("p_xp" in client.calls[0].args), "never sends a client-chosen XP amount");

  const failing = stubClient({ rpc: () => ({ data: null, error: { code: "PGRST202", message: "not found" } }) });
  const bad = await recordActivity(failing, "example", "algebra");
  ok(bad.result === null && bad.error.code === "PGRST202", "passes errors through unchanged");
}

/* ====================================================================== */
section("ensureProfile: no duplicate profiles");
{
  // 1. profile already exists (created by the sign-up trigger): nothing is inserted
  const row = { id: "u-1", username: "Kid Coder", xp: 5, points: 0, level: 1, streak: 1, last_active: null };
  let client = stubClient({ from: (s) => (s.op === "select" ? { data: row, error: null } : { data: null, error: null }) });
  let res = await ensureProfile(client, user);
  ok(res.row?.id === "u-1" && !client.calls.some((c) => c.op === "insert"), "existing profile is returned, no insert");

  // 2. no profile: insert {id, username} only, then read it back
  let inserted = null;
  client = stubClient({
    from: (s) => {
      if (s.op === "insert") { inserted = s.payload; return { data: null, error: null }; }
      return { data: inserted ? { ...row, username: inserted.username } : null, error: null };
    },
  });
  res = await ensureProfile(client, user);
  ok(res.row?.username === "Kid Coder", "profile is created from the Google name");
  ok(Object.keys(inserted).sort().join() === "id,username", "inserts ONLY id and username (xp / points / level can't be client-written)");
  ok(inserted.id === user.id, "keyed by the auth user id, not the email");
  ok(!JSON.stringify(inserted).includes("@"), "the email is never stored in the profile");

  // 3. race with the trigger: insert hits a unique violation on the id, the existing row is used
  let selects = 0;
  client = stubClient({
    from: (s) => {
      if (s.op === "insert") return { data: null, error: { code: "23505", message: "duplicate key" } };
      selects++;
      return { data: selects === 1 ? null : row, error: null }; // first look: none; after the conflict: it exists
    },
  });
  res = await ensureProfile(client, user);
  ok(res.row?.id === "u-1" && res.error === null, "a unique violation caused by a concurrent insert resolves to the one existing row");
  ok(client.calls.filter((c) => c.op === "insert").length === 1, "does not keep inserting after the conflict");

  // 4. username taken by someone else: retries with a numeric suffix
  const usernames = [];
  client = stubClient({
    from: (s) => {
      if (s.op === "insert") {
        usernames.push(s.payload.username);
        return usernames.length === 1 ? { data: null, error: { code: "23505", message: "profiles_username_lower_idx" } } : { data: null, error: null };
      }
      return { data: usernames.length >= 2 ? { ...row, username: usernames[1] } : null, error: null };
    },
  });
  res = await ensureProfile(client, user);
  ok(usernames.length === 2 && usernames[1].startsWith("Kid Coder") && usernames[1] !== usernames[0], "taken usernames get a suffix");
  ok(res.row?.username === usernames[1], "returns the profile with the suffixed name");

  // 5. a real error is surfaced
  client = stubClient({ from: (s) => (s.op === "insert" ? { data: null, error: { code: "42501", message: "permission denied" } } : { data: null, error: null }) });
  res = await ensureProfile(client, user);
  ok(res.row === null && res.error.code === "42501", "other errors are returned (not swallowed)");

  // 6. un-migrated database (no points / level columns): falls back to the old columns
  client = stubClient({
    from: (s) => {
      if (s.op === "select" && s.cols.includes("points")) return { data: null, error: { code: "42703", message: "column profiles.points does not exist" } };
      return { data: { id: "u-1", username: "Old", xp: 3, streak: 1, last_active: null }, error: null };
    },
  });
  res = await ensureProfile(client, user);
  ok(res.row?.points === 0 && res.row?.level === 1 && res.row?.xp === 3, "old-schema profile still loads, with defaults for the new columns");
}

/* ====================================================================== */
section("fetchPlayers (the league)");
{
  const rows = [{ id: "a", username: "A", xp: 300, points: 5, level: 3, streak: 4 }, { id: "b", username: "B", xp: 100, points: 0, level: 1, streak: 1 }];
  let client = stubClient({ from: () => ({ data: rows, error: null }) });
  let res = await fetchPlayers(client);
  ok(res.rows.length === 2 && !res.error, "returns real players");

  client = stubClient({
    from: (s) =>
      s.cols.includes("points")
        ? { data: null, error: { code: "42703", message: "column does not exist" } }
        : { data: [{ id: "a", username: "A", xp: 300, streak: 4 }], error: null },
  });
  res = await fetchPlayers(client);
  ok(res.rows.length === 1 && res.rows[0].level === 1 && res.rows[0].points === 0 && !res.error, "league keeps working before the migration (legacy columns + defaults)");

  client = stubClient({ from: () => ({ data: null, error: { code: "PGRST205", message: "no table" } }) });
  res = await fetchPlayers(client);
  ok(res.rows.length === 0 && isMissingSchema(res.error), "a missing table is reported, not thrown");
}

/* ====================================================================== */
section("fetchMyActivity + fetchGameConfig");
{
  let client = stubClient({ from: () => ({ data: [{ activity_key: "example:algebra" }, { activity_key: "mission:algebra" }], error: null }) });
  let res = await fetchMyActivity(client);
  ok(res.keys.join() === "example:algebra,mission:algebra", "returns the ledger keys");

  client = stubClient({ from: () => ({ data: { value: { assessment_pass_percent: 70 } }, error: null }) });
  ok((await fetchGameConfig(client)).config.assessment_pass_percent === 70, "reads game_config");
  client = stubClient({ from: () => ({ data: null, error: { code: "PGRST205" } }) });
  ok((await fetchGameConfig(client)).config === null, "missing config table -> null (defaults are used)");
}

/* ====================================================================== */
section("readAuthRedirectError (failed Google sign-in explained)");
{
  const setUrl = (search = "", hash = "") => {
    globalThis.window = { location: { search, hash, href: `https://octopi.app/${search}${hash}` }, history: { replaceState() {} } };
  };
  setUrl("");
  ok(readAuthRedirectError() === null, "no error in a normal URL");

  setUrl("?error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user");
  ok(/migration/i.test(readAuthRedirectError()), "'Database error saving new user' points to the SQL migration");

  setUrl("", "#error=access_denied&error_description=Access+denied");
  ok(/cancel/i.test(readAuthRedirectError()), "cancelled Google sign-in is described in plain words");

  setUrl("?error=invalid_request&error_description=redirect_uri+mismatch");
  ok(/Redirect URLs/i.test(readAuthRedirectError()), "a redirect problem names the exact Supabase setting");

  setUrl("?error=boom&error_description=Something+else");
  ok(/Something else/.test(readAuthRedirectError()), "unknown errors are shown with their description");
  delete globalThis.window;
  ok(readAuthRedirectError() === null, "safe on the server (no window)");
  clearAuthRedirectParams(); // must not throw without a window
  ok(true, "clearAuthRedirectParams is safe without a window");
}

console.log(`\n${checks - failures} of ${checks} checks passed${failures ? `, ${failures} FAILED` : ""}`);
process.exit(failures ? 1 : 0);
