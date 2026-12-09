// ---------------------------------------------------------------------------
// SUPABASE CLIENT — created once for the whole app.
//
// Configuration comes from environment variables (set them in .env.local for local
// development and in Vercel → Project → Settings → Environment Variables for production):
//
//   NEXT_PUBLIC_SUPABASE_URL        https://<project-ref>.supabase.co
//   NEXT_PUBLIC_SUPABASE_ANON_KEY   the project's *publishable* (anon) key
//
// Both values are PUBLIC by design (they are shipped to every browser). Security comes
// from Row Level Security in the database, not from hiding them.
// NEVER put the secret / service_role key in any file that reaches the browser.
//
// Backwards compatibility: the app used to hardcode this project's public URL + publishable
// key. They are kept below ONLY as a fallback so an existing Vercel deployment that has no
// environment variables yet keeps working. Once the variables are set on Vercel you can
// delete the two FALLBACK_* constants.
// ---------------------------------------------------------------------------

import { createClient } from "@supabase/supabase-js";

const FALLBACK_URL = "https://gdfqytvhdcfnstvvqieu.supabase.co";
const FALLBACK_PUBLISHABLE_KEY = "sb_publishable_eCMtd5iL9vCrExzUy-V_sw_hmwhCGWk";

// Next.js only inlines NEXT_PUBLIC_* variables when they are referenced literally like this.
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_URL).trim();
const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || FALLBACK_PUBLISHABLE_KEY).trim();

export const usingFallbackConfig = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Guard: a secret key must never be bundled into frontend code.
if (/^sb_secret_/.test(key) || /service_role/i.test(key)) {
  throw new Error("A Supabase secret / service_role key was configured for the browser. Use the publishable (anon) key.");
}

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true, // the session survives closing / refreshing the tab
    autoRefreshToken: true, // access tokens are renewed in the background
    detectSessionInUrl: true, // picks up the session when Google sends the player back
  },
});
