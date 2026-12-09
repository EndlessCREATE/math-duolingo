// ---------------------------------------------------------------------------
// CLOUD DATA LAYER (Supabase)
//
// Everything player-related lives in the Supabase database:
//   • auth.users          – credentials / Google identities   (managed by Supabase Auth)
//   • public.profiles     – username, xp, points, level, streak, last_active (one row per player,
//                           keyed by the auth user's UUID, never by email)
//   • public.activity_log – the reward ledger: one row per reward, so a completion can
//                           never pay out twice. It also records which lessons are done.
//   • public.game_config  – tunable progression settings
//
// There are NO local fallback arrays or mock players. Streaks, XP and ranks come from
// `profiles`, so a learner sees the same numbers on every device, and the league updates
// live through Supabase Realtime.
//
// One-time setup: run  supabase/migrations/20261207_001_profiles_leaderboard_repair.sql
// in the Supabase SQL editor (idempotent; never deletes data).
//
// Every function takes the Supabase client as its first argument. The client is
// created once in app/supabaseClient.js.
// ---------------------------------------------------------------------------

/* ========================================================================
   USERNAME  <->  VIRTUAL EMAIL
   ======================================================================== */

// Supabase Auth logs in with an email. Players only choose a username, so it is
// mapped to a virtual address that is never emailed.
export const USER_EMAIL_DOMAIN = "octopi.edu";
export const USERNAME_RE = /^[A-Za-z0-9_-]{3,16}$/;
export const MIN_PASSWORD = 6; // Supabase's default minimum

export function usernameToEmail(username) {
  return `${username.trim().toLowerCase()}@${USER_EMAIL_DOMAIN}`;
}

export function isVirtualEmail(email) {
  return !!email && email.toLowerCase().endsWith(`@${USER_EMAIL_DOMAIN}`);
}

/** Best display name for any kind of auth user (password or Google). */
export function nameFromAuthUser(authUser) {
  const meta = authUser?.user_metadata ?? {};
  return (
    meta.username ??
    meta.full_name ?? // Google profile name
    meta.name ??
    authUser?.email?.split("@")[0] ??
    "Player"
  );
}

/* ========================================================================
   ERRORS
   ======================================================================== */

export const CONFIRM_EMAIL_HELP =
  "Your account was created, but Supabase is still asking for email confirmation (which virtual @octopi.edu addresses can never receive). " +
  "In the Supabase dashboard open Authentication → Sign In / Providers → Email and turn OFF “Confirm email”, then log in.";

/** True when the tables / functions / columns from the migration haven't been created yet. */
export function isMissingSchema(error) {
  const code = error?.code ?? "";
  const msg = error?.message ?? "";
  return (
    ["PGRST205", "PGRST202", "42P01", "42883", "42703"].includes(code) ||
    /schema cache|does not exist|could not find the (table|function)/i.test(msg)
  );
}

/**
 * When a Google sign-in fails, Supabase sends the player back to the site with the reason in
 * the URL (`?error=...&error_description=...`, sometimes in the #hash). Returns that reason as
 * friendly text (or null), so a failed login is explained instead of silently doing nothing.
 */
export function readAuthRedirectError() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const code = params.get("error_code") || hash.get("error_code") || "";
  const description = params.get("error_description") || hash.get("error_description");
  const error = params.get("error") || hash.get("error");
  if (!error && !description) return null;

  const text = (description || error || "").replace(/\+/g, " ");
  if (/database error saving new user/i.test(text)) {
    return "Google sign-in worked, but the database could not create your profile. Run the OctoPi SQL migration in Supabase (supabase/migrations) and try again.";
  }
  if (/redirect/i.test(text) || code === "bad_oauth_callback") {
    return `Google sign-in was refused: ${text}. Check that this site's address is listed under Authentication → URL Configuration → Redirect URLs in Supabase.`;
  }
  if (/access_denied/i.test(error || "")) return "Google sign-in was cancelled.";
  return `Google sign-in failed: ${text}`;
}

/** Removes the OAuth error parameters from the address bar once they have been shown. */
export function clearAuthRedirectParams() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  ["error", "error_code", "error_description"].forEach((k) => url.searchParams.delete(k));
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  if (hash.has("error") || hash.has("error_description")) url.hash = "";
  window.history.replaceState(null, "", url.toString());
}

/** Friendly text for the errors Supabase Auth can return. */
export function describeAuthError(error) {
  const code = error?.code ?? "";
  const msg = (error?.message ?? "").toLowerCase();
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) return CONFIRM_EMAIL_HELP;
  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) return "Wrong username or password.";
  if (code === "user_already_exists" || msg.includes("already registered") || msg.includes("already been registered"))
    return "That username is already taken. Try another one.";
  if (code === "weak_password" || msg.includes("password should be") || msg.includes("password is too"))
    return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || msg.includes("rate limit"))
    return "Too many attempts. Please wait a minute and try again.";
  if (code === "signup_disabled") return "Sign-ups are turned off for this project.";
  if (msg.includes("failed to fetch") || msg.includes("network")) return "Can't reach the server. Check your connection and try again.";
  return error?.message || "Something went wrong. Please try again.";
}

/* ========================================================================
   PROFILES (read / create)
   ======================================================================== */

const PROFILE_COLUMNS = "id, username, xp, points, level, streak, last_active";
// Used while the migration (which adds `points` and `level`) hasn't been run yet, so the
// league keeps working instead of failing on unknown columns.
const LEGACY_PROFILE_COLUMNS = "id, username, xp, streak, last_active";

function withDefaults(row) {
  return row ? { points: 0, level: 1, ...row } : row;
}

/** Top players, highest XP first. */
export async function fetchPlayers(client, limit = 200) {
  const run = (cols) =>
    client
      .from("profiles")
      .select(cols)
      .order("xp", { ascending: false })
      .order("username", { ascending: true })
      .limit(limit);

  let { data, error } = await run(PROFILE_COLUMNS);
  if (error?.code === "42703") ({ data, error } = await run(LEGACY_PROFILE_COLUMNS));
  return { rows: (data ?? []).map(withDefaults), error };
}

/**
 * Make sure the signed-in user has a profile row.
 * The database trigger normally creates it at sign-up; this is the safety net
 * (e.g. accounts that existed before the trigger was installed).
 */
export async function ensureProfile(client, authUser) {
  // The profile is looked up by the auth user's UUID, never by email.
  const selectMine = async () => {
    let res = await client.from("profiles").select(PROFILE_COLUMNS).eq("id", authUser.id).maybeSingle();
    if (res.error?.code === "42703") {
      res = await client.from("profiles").select(LEGACY_PROFILE_COLUMNS).eq("id", authUser.id).maybeSingle();
    }
    return { ...res, data: withDefaults(res.data) };
  };

  const existing = await selectMine();
  if (existing.error) return { row: null, error: existing.error };
  if (existing.data) return { row: existing.data, error: null };

  const base = String(nameFromAuthUser(authUser)).replace(/[^A-Za-z0-9_ .-]/g, "").slice(0, 20) || "player";
  for (let attempt = 0; attempt < 5; attempt++) {
    const username = attempt === 0 ? base : `${base}${Math.floor(Math.random() * 9000) + 1000}`;
    // No .select() here: only the id + username columns are granted for INSERT, and the
    // row is read back separately below.
    const { error } = await client.from("profiles").insert({ id: authUser.id, username });
    if (!error || error.code === "23505") {
      // 23505 = unique violation: the id's row already exists (created by the trigger or by
      // another tab a moment ago -> no duplicate is possible), or the username is taken.
      const again = await selectMine();
      if (again.data) return { row: again.data, error: null };
      if (again.error) return { row: null, error: again.error };
      continue; // the username was taken -> try a suffixed one
    }
    return { row: null, error };
  }
  return { row: null, error: { message: "Could not create a unique username." } };
}

/* ========================================================================
   REWARDS (server-side, idempotent)
   ======================================================================== */

/**
 * Report a finished activity. The `record_activity` SQL function (migration 001) decides what
 * it is worth from `game_config`, writes ONE ledger row keyed by (player, kind:ref), updates
 * XP / points / level / streak, and ignores repeats of the same key. Clients cannot UPDATE
 * those columns directly.
 *
 *   kind: practice | example | mission | mission_efficient | mission_bonus | video |
 *         assessment_attempt        (see the table in the migration file)
 *
 * Resolves to { result, error } where result =
 *   { profile, xp, points, duplicate, passed, level_up }
 *
 * HONEST LIMIT: answers are graded in the browser, so a determined player could claim a
 * correct result. One-time keys and daily caps limit the damage; cheat-proof scoring would
 * need the server to grade answers.
 */
export async function recordActivity(client, kind, ref, detail = {}) {
  const { data, error } = await client.rpc("record_activity", { p_kind: kind, p_ref: ref, p_detail: detail });
  if (error) return { result: null, error };
  return { result: { ...data, profile: withDefaults(data?.profile) }, error: null };
}

/** The keys of every reward this player has earned (their lesson / level progress). */
export async function fetchMyActivity(client) {
  const { data, error } = await client.from("activity_log").select("activity_key");
  return { keys: (data ?? []).map((r) => r.activity_key), error };
}

/** Tunable progression settings (assessment length, pass mark, rewards). `null` if unavailable. */
export async function fetchGameConfig(client) {
  const { data, error } = await client.from("game_config").select("value").eq("key", "progression").maybeSingle();
  return { config: data?.value ?? null, error };
}

/* ========================================================================
   REALTIME
   ======================================================================== */

/**
 * Continuously listen to the profiles table (Supabase Realtime / postgres_changes).
 * `onChange({ type: "UPSERT" | "DELETE", row })` fires for every insert, update or
 * delete made by anyone — including the same player on another device.
 * Returns an unsubscribe function.
 */
export function subscribeToProfiles(client, onChange) {
  const channel = client
    .channel(`octopi-profiles-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, (payload) => {
      if (payload.eventType === "DELETE") onChange({ type: "DELETE", row: payload.old });
      else onChange({ type: "UPSERT", row: payload.new });
    })
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
