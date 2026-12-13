# OctoPi

A Duolingo-style maths game for Grade 8 students. Next.js (App Router, plain JavaScript + CSS),
Supabase for sign-in and cloud-saved progress, a Google Sheet as the hand-maintained question
bank, hosted on Vercel.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # content + data-layer checks (no network needed)
npm run build      # production build
```

## What is in the app

| Area | Where |
| --- | --- |
| Learn page, free practice, league, quiz, auth UI | `app/page.js` |
| Learning path, level hub | `app/components/LearningPath.js` |
| Worked examples / strategy missions / story videos / assessments | `app/components/{WorkedExample,Mission,VideoLesson,Assessment}.js` |
| Levels, examples, missions, videos, settings, progress rules | `app/progression/*` |
| Supabase client and data layer | `app/supabaseClient.js`, `app/cloud.js` |
| Question generators + Google Sheet loader | `app/generators.js`, `app/sheet.js` (unchanged) |
| Database | `supabase/migrations/*.sql` |

## Supabase setup (one time)

1. **Run the migration.** Supabase dashboard → **SQL Editor** → New query → paste
   `supabase/migrations/20261207_001_profiles_leaderboard_repair.sql` → **Run**.
   It is idempotent and never deletes data. It creates/repairs `profiles`, the reward ledger
   (`activity_log`), `game_config`, the secure `record_activity()` function, the sign-up trigger and
   Realtime, and back-fills a profile for every account that already exists.
   `supabase/schema.sql` is deprecated: do not run it.
2. **Google provider.** Authentication → Sign In / Providers → **Google** → enable, paste the
   Client ID and Secret from Google Cloud.
3. **URL configuration.** Authentication → **URL Configuration**
   * **Site URL**: your production address (for example `https://octopi.vercel.app`). If this is
     still `http://localhost:3000`, Google sign-in on the live site sends people to localhost.
   * **Redirect URLs**: add `http://localhost:3000` and your production address (and a wildcard
     such as `https://*-<your-team>.vercel.app` if you test on Vercel preview deployments).
4. **Email sign-in** (only if you keep username + password accounts). Authentication → Sign In /
   Providers → Email → turn **off** "Confirm email". Usernames are stored as virtual
   `name@octopi.edu` addresses that can never receive mail, so confirmation can never succeed.

### Google Cloud Console

APIs & Services → Credentials → your **OAuth 2.0 Client ID (Web application)**:

* **Authorized redirect URIs**: `https://<project-ref>.supabase.co/auth/v1/callback`
* **Authorized JavaScript origins**: `http://localhost:3000` and your production address
* **OAuth consent screen**: if the publishing status is *Testing*, only the listed test users can
  sign in. Publish the app (or add your testers) so everybody can.

### Environment variables

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | the Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the publishable (anon) key |

Both are public by design. Security comes from Row Level Security and `record_activity()`.
`app/supabaseClient.js` falls back to the previously hardcoded public values so an existing
deployment without variables keeps working; delete the two `FALLBACK_*` constants once the variables
are set on Vercel. Never use the `service_role` / secret key in the frontend (the client throws if
it detects one).

## How rewards, XP and points work

* **XP** (the league's ranking metric) = learning effort: practice rounds, worked examples, missions,
  story videos, passing assessments.
* **Points** = challenge performance: perfect practice round, efficient mission, mission bonus
  objective, first-try story answer, perfect assessment.
* The browser reports *what happened* (`kind` + `ref`); the database decides the reward from
  `game_config`, writes one ledger row per `(player, kind:ref)` and ignores repeats. A double click or a
  retried request can never pay twice, and clients cannot write `xp`, `points`, `level` or `streak`.
* Awards are capped per UTC day (`daily_xp_cap`, `daily_points_cap`).
* **Limit:** answers are still graded in the browser, so a determined player could claim a correct
  result. The one-time keys and daily caps bound the damage. Fully cheat-proof scoring would need the
  server to hold the questions and grade them (for example a Supabase Edge Function).

Tune the game without a deploy: Supabase → Table Editor → `game_config` → row `progression`
(assessment length, pass mark, rewards, caps). Defaults live in `app/progression/config.js`.

## Levels and progression

`app/progression/levels.js` lists the levels. A level needs a worked example, a practice round and a
strategy mission before its **level-up assessment** unlocks (5 questions, 80% to pass, settings in
`game_config`). Passing unlocks the next level and raises the player's level. The story video is an
optional bonus. Free practice on the Learn page is never locked.

## Adding content

* **Questions**: keep editing the Google Sheet exactly as before. Nothing about the loader changed.
* **A level**: add it to `levels.js`, then its worked example (`examples.js`), mission (`missions.js`)
  and video (`videos.js`).
* **A story video**: copy an entry in `app/progression/videos.js` (the file's header explains every
  field). Each level has ONE story with TWO video files: `<level>-intro.mp4` (plays before the question)
  and `<level>-ending.mp4` (plays only after a correct answer). Put them in `public/videos/`. A wrong
  answer never replays a video; the player just tries again. Captions are part of the videos, not the site.
* After any content change run `npm test`. It re-computes the maths of every example, mission and video
  challenge, and checks the video entries' structure.

## Tests

| Command | Checks |
| --- | --- |
| `npm test` | content structure and maths (`scripts/validate-content.mjs`), progression rules, guest reward maths, generators, and the Supabase data layer against a stub client (`scripts/test-cloud.mjs`) |
| `node supabase/tests/migration.test.mjs` | the SQL migration inside a real PostgreSQL engine (needs `npm install --no-save @electric-sql/pglite`) |

## Deploying to Vercel

1. Run the migration and apply the dashboard settings above.
2. Vercel → Project → Settings → Environment Variables → add the two `NEXT_PUBLIC_…` variables
   for Production, Preview and Development. They are inlined at build time, so **redeploy** after
   adding or changing them.
3. Push to the connected Git repository (or run `vercel --prod`). No other settings are needed.
4. Open the live site, sign in with Google, finish a lesson, refresh the page, and check the
   Friends Ranking League.
