-- ===========================================================================
-- OctoPi migration 001 — profiles, leaderboard and secure reward ledger
--
-- WHY THIS EXISTS
--   A probe of the live project showed `public.profiles` exists but is empty and
--   `public.award_xp()` does not exist, so the original supabase/schema.sql was never
--   fully applied. Every quiz therefore failed to save XP, and no profile rows were
--   ever created for signed-in players, which left the league permanently empty.
--
-- SAFETY
--   * 100% idempotent: safe to run more than once.
--   * Never drops or truncates a table, never deletes player data.
--   * Only objects owned by OctoPi are touched (profiles, activity_log, game_config,
--     award_xp / record_activity, handle_new_user + its trigger).
--
-- HOW TO RUN
--   Supabase dashboard -> SQL Editor -> New query -> paste this file -> Run.
--   (One file does everything: profiles repair, reward ledger, config and triggers.)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. profiles: one row per auth user, keyed by auth.users.id (never by email)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null check (char_length(username) between 3 and 24),
  xp          integer not null default 0 check (xp >= 0),
  points      integer not null default 0 check (points >= 0),
  level       integer not null default 1 check (level >= 1),
  streak      integer not null default 0 check (streak >= 0),
  last_active date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- If the table was created earlier (older / partial schema) bring it up to date.
alter table public.profiles add column if not exists xp          integer     not null default 0;
alter table public.profiles add column if not exists points      integer     not null default 0;
alter table public.profiles add column if not exists level       integer     not null default 1;
alter table public.profiles add column if not exists streak      integer     not null default 0;
alter table public.profiles add column if not exists last_active date;
alter table public.profiles add column if not exists created_at  timestamptz not null default now();
alter table public.profiles add column if not exists updated_at  timestamptz not null default now();

create unique index if not exists profiles_username_lower_idx on public.profiles (lower(username));
create index if not exists profiles_xp_idx on public.profiles (xp desc);

-- ---------------------------------------------------------------------------
-- 2. Row Level Security on profiles
--    * everyone (even logged-out visitors) can READ the league: usernames + scores only
--    * a player can create / rename ONLY their own row
--    * xp / points / level / streak can never be written directly by a client
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "league is public" on public.profiles;
create policy "league is public"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "players create their own profile" on public.profiles;
create policy "players create their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid()::text = id::text and xp = 0 and points = 0 and level = 1 and streak = 0);

drop policy if exists "players rename themselves" on public.profiles;
create policy "players rename themselves"
  on public.profiles for update
  to authenticated
  using (auth.uid()::text = id::text)
  with check (auth.uid()::text = id::text);

-- Column-level privileges are the second lock: even with a permissive policy the API
-- roles can only touch the columns listed here.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert (id, username) on public.profiles to authenticated;
grant update (username)     on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 3. game_config: tunable progression settings (read-only for clients)
--    Edit the JSON value in the dashboard (Table Editor) to retune the game with no
--    code change. app/progression/config.js holds the same defaults for offline use.
-- ---------------------------------------------------------------------------
create table if not exists public.game_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.game_config enable row level security;
drop policy if exists "config is public" on public.game_config;
create policy "config is public"
  on public.game_config for select
  to anon, authenticated
  using (true);

revoke all on public.game_config from anon, authenticated;
grant select on public.game_config to anon, authenticated;

insert into public.game_config (key, value) values (
  'progression',
  '{
    "assessment_questions": 5,
    "assessment_pass_percent": 80,
    "xp": {
      "practice_correct": 10,
      "practice_heart": 5,
      "example": 20,
      "mission": 40,
      "video": 15,
      "assessment_pass": 60
    },
    "points": {
      "practice_perfect": 5,
      "mission_efficient": 10,
      "mission_bonus": 5,
      "video_first_try": 5,
      "assessment_perfect": 10
    },
    "practice_max_questions": 20,
    "daily_xp_cap": 1500,
    "daily_points_cap": 80
  }'::jsonb
)
on conflict (key) do nothing;   -- never overwrites values you have already tuned

-- ---------------------------------------------------------------------------
-- 4. activity_log: the reward ledger (idempotency + progression state)
--    One row per reward. PRIMARY KEY (user_id, activity_key) means the same
--    completion can never pay out twice, however many times a request is repeated.
--    Clients can only READ their own rows; rows are written by record_activity().
-- ---------------------------------------------------------------------------
create table if not exists public.activity_log (
  user_id      uuid        not null references auth.users (id) on delete cascade,
  activity_key text        not null check (char_length(activity_key) between 3 and 120),
  kind         text        not null,
  xp           integer     not null default 0 check (xp >= 0),
  points       integer     not null default 0 check (points >= 0),
  detail       jsonb       not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  primary key (user_id, activity_key)
);

create index if not exists activity_log_user_time_idx on public.activity_log (user_id, created_at desc);

alter table public.activity_log enable row level security;

drop policy if exists "players read their own activity" on public.activity_log;
create policy "players read their own activity"
  on public.activity_log for select
  to authenticated
  using (user_id::text = auth.uid()::text);

revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;

-- ---------------------------------------------------------------------------
-- 5. record_activity(): the ONLY way XP / points / level / streak change.
--
--    The client says WHAT happened (kind + ref). The server decides the reward from
--    game_config, builds the ledger key itself, and ignores repeats.
--
--      kind                 ref                    reward
--      practice             <round uuid>           XP from correct answers + hearts left
--      example              <level id>             XP, once per level
--      mission              <mission id>           XP, once per mission
--      mission_efficient    <mission id>           points, once, for an efficient run
--      mission_bonus        <mission id>           points, once, for the bonus objective
--      video                <video id>             XP (+ points if first-try), once
--      assessment_attempt   <level id>:<uuid>      logs the attempt; if it passes, also
--                                                  writes assessment_pass:<level id>
--                                                  once (XP, + points for a perfect score)
--
--    Limits: every award is capped per UTC day (daily_xp_cap / daily_points_cap).
--
--    HONEST LIMIT: answers are still graded in the browser, so a determined player could
--    claim they answered correctly. The daily caps and one-time keys bound the damage;
--    fully cheat-proof scoring would need the server (e.g. an Edge Function) to hold the
--    questions and grade them.
-- ---------------------------------------------------------------------------

-- The first version of the schema shipped a raw "award_xp(amount)" function. It lets a
-- client pick its own amount and has no duplicate protection, so it is retired.
drop function if exists public.award_xp(integer);

create or replace function public.record_activity(
  p_kind   text,
  p_ref    text,
  p_detail jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid        uuid := auth.uid();
  today      date := (now() at time zone 'utc')::date;
  cfg        jsonb;
  v_detail   jsonb := coalesce(p_detail, '{}'::jsonb);
  v_key      text;
  v_xp       integer := 0;
  v_pts      integer := 0;
  v_correct  integer;
  v_total    integer;
  v_hearts   integer;
  v_passed   boolean := false;
  v_level    text;
  v_pass_xp  integer;
  v_pass_pts integer;
  v_used_xp  integer;
  v_used_pts integer;
  v_xp_cap   integer;
  v_pts_cap  integer;
  v_rows     integer;
  v_level_up boolean := false;
  v_old_lvl  integer;
  stored     jsonb;
  me         public.profiles;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_kind is null or p_ref is null or p_ref !~ '^[A-Za-z0-9_:-]{1,80}$' then
    raise exception 'invalid activity' using errcode = '22023';
  end if;

  select value into cfg from public.game_config where key = 'progression';
  cfg := coalesce(cfg, '{}'::jsonb);

  v_xp_cap  := coalesce((cfg ->> 'daily_xp_cap')::integer, 1500);
  v_pts_cap := coalesce((cfg ->> 'daily_points_cap')::integer, 80);
  v_key     := p_kind || ':' || p_ref;

  -- ---- what is this activity worth? (all numbers come from game_config) ----
  if p_kind = 'practice' then
    v_correct := (v_detail ->> 'correct')::integer;
    v_total   := (v_detail ->> 'total')::integer;
    v_hearts  := (v_detail ->> 'hearts_left')::integer;
    if v_correct is null or v_total is null or v_hearts is null
       or v_total < 1 or v_total > coalesce((cfg ->> 'practice_max_questions')::integer, 20)
       or v_correct < 0 or v_correct > v_total or v_hearts < 0 or v_hearts > 3 then
      raise exception 'invalid practice result' using errcode = '22023';
    end if;
    v_xp := v_correct * coalesce((cfg #>> '{xp,practice_correct}')::integer, 10)
          + v_hearts  * coalesce((cfg #>> '{xp,practice_heart}')::integer, 5);
    if v_correct = v_total and v_hearts = 3 then
      v_pts := coalesce((cfg #>> '{points,practice_perfect}')::integer, 5);
    end if;

  elsif p_kind = 'example' then
    v_xp := coalesce((cfg #>> '{xp,example}')::integer, 20);

  elsif p_kind = 'mission' then
    v_xp := coalesce((cfg #>> '{xp,mission}')::integer, 40);

  elsif p_kind = 'mission_efficient' then
    if coalesce((v_detail ->> 'efficient')::boolean, false) is not true then
      raise exception 'invalid mission result' using errcode = '22023';
    end if;
    v_pts := coalesce((cfg #>> '{points,mission_efficient}')::integer, 10);

  elsif p_kind = 'mission_bonus' then
    v_pts := coalesce((cfg #>> '{points,mission_bonus}')::integer, 5);

  elsif p_kind = 'video' then
    v_xp := coalesce((cfg #>> '{xp,video}')::integer, 15);
    if coalesce((v_detail ->> 'first_try')::boolean, false) then
      v_pts := coalesce((cfg #>> '{points,video_first_try}')::integer, 5);
    end if;

  elsif p_kind = 'assessment_attempt' then
    v_level   := split_part(p_ref, ':', 1);
    v_correct := (v_detail ->> 'correct')::integer;
    v_total   := (v_detail ->> 'total')::integer;
    if v_level !~ '^[A-Za-z0-9_-]{1,40}$' or split_part(p_ref, ':', 2) = ''
       or v_correct is null or v_total is null
       or v_total <> coalesce((cfg ->> 'assessment_questions')::integer, 5)
       or v_correct < 0 or v_correct > v_total then
      raise exception 'invalid assessment result' using errcode = '22023';
    end if;
    v_passed := v_correct * 100 >= coalesce((cfg ->> 'assessment_pass_percent')::integer, 80) * v_total;
    -- the attempt itself is worth 0 XP; the pass reward is written below, once per level
  else
    raise exception 'unknown activity kind' using errcode = '22023';
  end if;

  -- ---- daily caps (UTC day) ----
  select coalesce(sum(xp), 0), coalesce(sum(points), 0)
    into v_used_xp, v_used_pts
    from public.activity_log
   where user_id::text = uid::text
     and created_at >= (today::timestamp at time zone 'utc');

  v_xp  := least(v_xp,  greatest(0, v_xp_cap  - v_used_xp));
  v_pts := least(v_pts, greatest(0, v_pts_cap - v_used_pts));

  -- ---- write the ledger row; a repeat of the same key does nothing ----
  insert into public.activity_log (user_id, activity_key, kind, xp, points, detail)
  values (uid, v_key, p_kind, v_xp, v_pts,
          case when p_kind = 'assessment_attempt'
               then v_detail || jsonb_build_object('passed', v_passed)
               else v_detail end)
  on conflict (user_id, activity_key) do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    -- duplicate submission: change nothing, tell the client what happened the first time
    select detail into stored from public.activity_log where user_id::text = uid::text and activity_key = v_key;
    select * into me from public.profiles where id::text = uid::text;
    return jsonb_build_object(
      'profile',   to_jsonb(me),
      'xp',        0,
      'points',    0,
      'duplicate', true,
      'passed',    coalesce((stored ->> 'passed')::boolean, false),
      'level_up',  false
    );
  end if;

  -- ---- side effects of the first (real) submission ----
  if p_kind = 'practice' and (v_detail ->> 'level_id') ~ '^[A-Za-z0-9_-]{1,40}$' then
    insert into public.activity_log (user_id, activity_key, kind)
    values (uid, 'level_practice:' || (v_detail ->> 'level_id'), 'level_practice')
    on conflict (user_id, activity_key) do nothing;
  end if;

  if p_kind = 'assessment_attempt' and v_passed then
    v_pass_xp  := coalesce((cfg #>> '{xp,assessment_pass}')::integer, 60);
    v_pass_pts := case when v_correct = v_total
                       then coalesce((cfg #>> '{points,assessment_perfect}')::integer, 10)
                       else 0 end;
    v_pass_xp  := least(v_pass_xp,  greatest(0, v_xp_cap  - v_used_xp  - v_xp));
    v_pass_pts := least(v_pass_pts, greatest(0, v_pts_cap - v_used_pts - v_pts));

    insert into public.activity_log (user_id, activity_key, kind, xp, points, detail)
    values (uid, 'assessment_pass:' || v_level, 'assessment_pass', v_pass_xp, v_pass_pts,
            jsonb_build_object('correct', v_correct, 'total', v_total))
    on conflict (user_id, activity_key) do nothing;
    get diagnostics v_rows = row_count;

    if v_rows > 0 then
      v_xp := v_xp + v_pass_xp;
      v_pts := v_pts + v_pass_pts;
      v_level_up := true;
    end if;
  end if;

  select level into v_old_lvl from public.profiles where id::text = uid::text;

  update public.profiles
     set xp          = xp + v_xp,
         points      = points + v_pts,
         level       = 1 + (select count(*) from public.activity_log
                             where user_id::text = uid::text and kind = 'assessment_pass'),
         streak      = case
                         when last_active = today     then greatest(streak, 1)
                         when last_active = today - 1 then streak + 1
                         else 1
                       end,
         last_active = today,
         updated_at  = now()
   where id::text = uid::text
  returning * into me;

  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'profile',   to_jsonb(me),
    'xp',        v_xp,
    'points',    v_pts,
    'duplicate', false,
    'passed',    v_passed,
    'level_up',  v_level_up and me.level > coalesce(v_old_lvl, 1)
  );
end;
$$;

revoke all on function public.record_activity(text, text, jsonb) from public, anon;
grant execute on function public.record_activity(text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. New-user trigger: every sign-up (Google OR username/password) gets a profile.
--    username = chosen username -> Google full name -> email prefix, made unique with a
--    number suffix. It can NEVER make sign-up fail: if anything goes wrong it only logs a
--    warning and the app's ensureProfile() creates the row on first load instead.
--    (A throwing trigger is what produces Google's "Database error saving new user".)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base      text;
  candidate text;
  n         integer := 0;
begin
  base := coalesce(
    nullif(new.raw_user_meta_data ->> 'username', ''),
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'player'
  );
  base := left(regexp_replace(base, '[^A-Za-z0-9_ .-]', '', 'g'), 20);
  if char_length(base) < 3 then
    base := 'player';
  end if;

  loop
    candidate := case when n = 0 then base else base || n::text end;
    begin
      insert into public.profiles (id, username) values (new.id, candidate);
      exit;
    exception
      when unique_violation then
        -- either this id already has a row (done) or the username is taken (try the next)
        if exists (select 1 from public.profiles where id::text = new.id::text) then
          exit;
        end if;
        n := n + 1;
        if n > 50 then
          exit;
        end if;
    end;
  end loop;

  return new;
exception
  when others then
    raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 7. Back-fill: accounts that signed in BEFORE the trigger existed have no profile.
--    Creates the missing rows only; existing rows are never modified.
-- ---------------------------------------------------------------------------
do $$
declare
  u         record;
  base      text;
  candidate text;
  n         integer;
begin
  for u in
    select a.id, a.email, a.raw_user_meta_data
      from auth.users a
      left join public.profiles p on p.id::text = a.id::text
     where p.id is null
  loop
    base := coalesce(
      nullif(u.raw_user_meta_data ->> 'username', ''),
      nullif(u.raw_user_meta_data ->> 'full_name', ''),
      nullif(u.raw_user_meta_data ->> 'name', ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'player'
    );
    base := left(regexp_replace(base, '[^A-Za-z0-9_ .-]', '', 'g'), 20);
    if char_length(base) < 3 then
      base := 'player';
    end if;

    n := 0;
    loop
      candidate := case when n = 0 then base else base || n::text end;
      begin
        insert into public.profiles (id, username) values (u.id, candidate);
        exit;
      exception when unique_violation then
        n := n + 1;
        exit when n > 50;
      end;
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Realtime: broadcast profile changes so the league updates live
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
     ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

-- Make the REST API pick up the new function / columns immediately.
notify pgrst, 'reload schema';
