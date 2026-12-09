// ---------------------------------------------------------------------------
// PROGRESSION SETTINGS — change numbers here, not in components.
//
// These are the defaults. When the player is online the app also reads the `progression` row
// of the Supabase `game_config` table and merges it on top (see mergeConfig), so you can retune
// the live game from the Supabase dashboard (Table Editor → game_config) without a deploy.
// The same table is what the database uses to decide real rewards, so the two stay in sync.
//
// What earns what:
//   XP      = learning effort. It is the league's ranking metric.
//             practice rounds, worked examples, missions, story videos, passing assessments.
//   POINTS  = challenge performance (a separate score, shown on your profile card):
//             perfect practice round, an efficient mission, mission bonus objective,
//             first-try video challenge, a perfect assessment.
// ---------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  // Level-up assessment
  assessment_questions: 5,
  assessment_pass_percent: 80,

  // XP rewards
  xp: {
    practice_correct: 10, // per correct answer in a practice round
    practice_heart: 5, // per heart left at the end of a practice round
    example: 20, // finishing a worked example (including its "try it yourself" question)
    mission: 40, // completing a strategy mission
    video: 15, // answering a story video's challenge
    assessment_pass: 60, // passing a level-up assessment (once per level)
  },

  // Points rewards
  points: {
    practice_perfect: 5,
    mission_efficient: 10,
    mission_bonus: 5,
    video_first_try: 5,
    assessment_perfect: 10,
  },

  // Anti-abuse limits (enforced by the database for signed-in players)
  practice_max_questions: 20,
  daily_xp_cap: 1500,
  daily_points_cap: 80,
};

// Gameplay tuning that only the browser needs (not stored in the database).
export const GAME_RULES = {
  hearts: 3,
  missionEnergy: 3, // wrong answers a mission can absorb before it fails
  missionHints: 2, // hints available per mission
  /**
   * Which activities a student MUST finish before a level's assessment unlocks.
   * (A practice round counts once it is finished with at least one heart left.)
   */
  requiredForAssessment: ["example", "practice", "mission"],
};

/** Defaults + whatever the database provides (unknown / invalid values are ignored). */
export function mergeConfig(remote) {
  const out = {
    ...DEFAULT_CONFIG,
    xp: { ...DEFAULT_CONFIG.xp },
    points: { ...DEFAULT_CONFIG.points },
  };
  if (!remote || typeof remote !== "object") return out;
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : undefined);

  for (const k of ["assessment_questions", "assessment_pass_percent", "practice_max_questions", "daily_xp_cap", "daily_points_cap"]) {
    const v = num(remote[k]);
    if (v !== undefined) out[k] = v;
  }
  out.assessment_questions = Math.max(1, out.assessment_questions);
  out.assessment_pass_percent = Math.min(100, Math.max(1, out.assessment_pass_percent));
  for (const group of ["xp", "points"]) {
    for (const k of Object.keys(out[group])) {
      const v = num(remote[group]?.[k]);
      if (v !== undefined) out[group][k] = v;
    }
  }
  return out;
}

/** Number of correct answers needed to pass an assessment of `total` questions. */
export function passMark(config, total = config.assessment_questions) {
  return Math.ceil((config.assessment_pass_percent * total) / 100);
}
