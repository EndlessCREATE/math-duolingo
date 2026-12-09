// ---------------------------------------------------------------------------
// PROGRESS LOGIC (pure functions, no React)
//
// Progress is derived from the reward ledger's keys ("kind:ref"), the same keys the database
// stores in `activity_log`. Signed-in players load them from Supabase; guests keep them in
// localStorage. Because the key decides what is "done", repeating a request can never count twice.
//
//   example:<levelId>             worked example finished
//   level_practice:<levelId>      a practice round for the level finished
//   mission:<missionId>           mission completed        (missionId === levelId)
//   video:<videoId>               story video challenge answered (optional bonus)
//   assessment_pass:<levelId>     level-up assessment passed  -> the next level unlocks
// ---------------------------------------------------------------------------

import { LEVELS } from "./levels.js";
import { GAME_RULES, passMark } from "./config.js";
import { videosForLevel } from "./videos.js";

export const ledgerKey = (kind, ref) => `${kind}:${ref}`;

/** What is finished inside one level. */
export function levelProgress(level, keys) {
  const done = {
    example: keys.has(ledgerKey("example", level.id)),
    practice: keys.has(ledgerKey("level_practice", level.id)),
    mission: keys.has(ledgerKey("mission", level.id)),
    // the optional story is "done" once ANY of the level's videos has had its challenge answered
    story: videosForLevel(level.id).some((v) => keys.has(ledgerKey("video", v.id))),
  };
  const required = GAME_RULES.requiredForAssessment;
  const requiredDone = required.filter((id) => done[id]).length;
  return {
    done,
    requiredDone,
    requiredTotal: required.length,
    readyForAssessment: requiredDone === required.length,
    passed: keys.has(ledgerKey("assessment_pass", level.id)),
    // bar: required activities count 1 each, the assessment counts as the last step
    fraction: (requiredDone + (keys.has(ledgerKey("assessment_pass", level.id)) ? 1 : 0)) / (required.length + 1),
  };
}

/**
 * Every level with its status:
 *   locked      the previous level's assessment hasn't been passed
 *   active      unlocked, required activities still to do
 *   assessment  all required activities done, the level-up assessment is waiting
 *   completed   assessment passed
 */
export function levelStatuses(keys, levels = LEVELS) {
  let previousPassed = true;
  return levels.map((level) => {
    const p = levelProgress(level, keys);
    const unlocked = previousPassed;
    previousPassed = p.passed;
    const status = !unlocked ? "locked" : p.passed ? "completed" : p.readyForAssessment ? "assessment" : "active";
    return { level, progress: p, status };
  });
}

/** Number of levels passed (the player's "level" is this + 1). */
export const levelsPassed = (keys, levels = LEVELS) => levels.filter((l) => keys.has(ledgerKey("assessment_pass", l.id))).length;

/** The single thing the student should do next. */
export function nextStep(keys, levels = LEVELS) {
  for (const { level, progress, status } of levelStatuses(keys, levels)) {
    if (status === "completed") continue;
    if (status === "assessment") {
      return { level, activity: "assessment", label: `Take the ${level.title} level-up assessment` };
    }
    const labels = {
      example: `Study the worked example for ${level.title}`,
      practice: `Play a ${level.title} practice round`,
      mission: `Start the ${level.title} strategy mission`,
    };
    const missing = GAME_RULES.requiredForAssessment.find((id) => !progress.done[id]);
    return { level, activity: missing, label: labels[missing] };
  }
  return null; // whole path finished
}

/* ========================================================================
   GUEST REWARDS — mirror of the database's record_activity() (migration 001)

   Guests are not on the leaderboard, so this only has to be honest, not tamper-proof.
   Signed-in players never use it: their rewards are computed by the server.
   ======================================================================== */

export const EMPTY_GUEST = { xp: 0, points: 0, level: 1, streak: 0, lastActive: null, keys: [] };

function utcDay(offset = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/**
 * @returns {{ state, result }} the new guest state and { xp, points, duplicate, passed, level_up }
 */
export function applyGuestActivity(guest, kind, ref, detail, config) {
  const keys = new Set(guest.keys ?? []);
  const key = ledgerKey(kind, ref);
  const state0 = { ...EMPTY_GUEST, ...guest };
  const none = { xp: 0, points: 0, duplicate: true, passed: false, level_up: false };

  let xp = 0;
  let points = 0;
  let passed = false;
  const newKeys = [];

  if (kind === "practice") {
    const { correct, total, hearts_left: hearts } = detail;
    if (!(total >= 1 && correct >= 0 && correct <= total && hearts >= 0 && hearts <= GAME_RULES.hearts)) return { state: guest, result: none };
    xp = correct * config.xp.practice_correct + hearts * config.xp.practice_heart;
    if (correct === total && hearts === GAME_RULES.hearts) points = config.points.practice_perfect;
  } else if (kind === "example") {
    xp = config.xp.example;
  } else if (kind === "mission") {
    xp = config.xp.mission;
  } else if (kind === "mission_efficient") {
    if (detail?.efficient !== true) return { state: guest, result: none };
    points = config.points.mission_efficient;
  } else if (kind === "mission_bonus") {
    points = config.points.mission_bonus;
  } else if (kind === "video") {
    xp = config.xp.video;
    if (detail?.first_try) points = config.points.video_first_try;
  } else if (kind === "assessment_attempt") {
    const { correct, total } = detail;
    if (total !== config.assessment_questions || !(correct >= 0 && correct <= total)) return { state: guest, result: none };
    passed = correct >= passMark(config, total);
  } else {
    return { state: guest, result: none };
  }

  if (keys.has(key)) return { state: guest, result: { ...none, passed: kind === "assessment_attempt" ? passed : false } };
  newKeys.push(key);

  let levelUp = false;
  if (kind === "practice" && detail.level_id) newKeys.push(ledgerKey("level_practice", detail.level_id));
  if (kind === "assessment_attempt" && passed) {
    const levelId = ref.split(":")[0];
    const passKey = ledgerKey("assessment_pass", levelId);
    if (!keys.has(passKey)) {
      newKeys.push(passKey);
      xp += config.xp.assessment_pass;
      if (detail.correct === detail.total) points += config.points.assessment_perfect;
      levelUp = true;
    }
  }

  newKeys.forEach((k) => keys.add(k));

  const today = utcDay();
  const streak =
    state0.lastActive === today ? Math.max(state0.streak, 1) : state0.lastActive === utcDay(-1) ? state0.streak + 1 : 1;

  const state = {
    xp: state0.xp + xp,
    points: state0.points + points,
    level: 1 + [...keys].filter((k) => k.startsWith("assessment_pass:")).length,
    streak,
    lastActive: today,
    keys: [...keys],
  };
  return { state, result: { xp, points, duplicate: false, passed, level_up: levelUp } };
}
