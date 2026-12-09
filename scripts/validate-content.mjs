// ---------------------------------------------------------------------------
// OctoPi content + logic validator.   Run with:   node scripts/validate-content.mjs
//
// Checks the hand-written learning content so a typo can't ship:
//   * structure of levels, worked examples, missions and story videos
//   * every answer is among its choices, choices are unique
//   * the MATHS of every worked example / mission / video challenge, re-computed independently
//   * story videos: start with "In this town…", 20-60 s, 1-2 per level
//   * progression rules (unlock order, assessment gating) and the guest reward maths
//   * the question generators still produce well-formed questions
// Exits with code 1 if anything fails.
// ---------------------------------------------------------------------------

import { LEVELS, ACTIVITIES } from "../app/progression/levels.js";
import { EXAMPLES } from "../app/progression/examples.js";
import { MISSIONS } from "../app/progression/missions.js";
import { VIDEOS, VIDEO_RULES } from "../app/progression/videos.js";
import { buildTimeline, validateVideo } from "../app/progression/videoTimeline.js";
import { DEFAULT_CONFIG, mergeConfig, passMark, GAME_RULES } from "../app/progression/config.js";
import { levelStatuses, nextStep, applyGuestActivity, EMPTY_GUEST, ledgerKey } from "../app/progression/progress.js";
import { TOPIC_DEFS, buildTopicSession } from "../app/generators.js";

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
const norm = (s) => String(s).replace(/−/g, "-").replace(/\s+/g, " ").trim();

/* ---------- tiny maths helpers (independent of the content) ---------- */

/** "6x + 2", "5x − 2", "7x", "x", "3x - 5" → { a, b } for a·x + b */
function parseLinear(s, v = "x") {
  const t = norm(s).replace(/ /g, "");
  const m = t.match(new RegExp(`^(-?\\d*\\.?\\d*)${v}([+-]\\d+\\.?\\d*)?$`));
  if (!m) return null;
  const a = m[1] === "" ? 1 : m[1] === "-" ? -1 : Number(m[1]);
  return { a, b: m[2] ? Number(m[2]) : 0 };
}
/** "x = 6", "y = 8.5", "x = 23/5", "b = 12" → number */
function parseAssign(s) {
  const t = norm(s).replace(/^[a-z]\s*=\s*/i, "");
  if (t.includes("/")) {
    const [p, q] = t.split("/").map(Number);
    return p / q;
  }
  return Number(t);
}
/** "y = 3x − 3", "y = x/3 + 7/3", "y = 3x" → { m, c } */
function parseLine(s) {
  const t = norm(s).replace(/^y\s*=\s*/, "").replace(/ /g, "");
  let m = t.match(/^(-?\d*\.?\d*)x([+-]\d+\.?\d*)?$/);
  if (m) return { m: m[1] === "" ? 1 : m[1] === "-" ? -1 : Number(m[1]), c: m[2] ? Number(m[2]) : 0 };
  m = t.match(/^x\/(\d+)([+-])(\d+)\/(\d+)$/); // x/3+7/3
  if (m) return { m: 1 / Number(m[1]), c: (m[2] === "-" ? -1 : 1) * (Number(m[3]) / Number(m[4])) };
  return null;
}
const money = (s) => Number(String(s).replace(/[^0-9.]/g, ""));
const num = (s) => Number(String(s).match(/-?\d+(\.\d+)?/)?.[0]);
const close = (a, b) => Math.abs(a - b) < 1e-6;

/** Exactly one choice satisfies `isRight`, and it is the stated answer. */
function exactlyOneCorrect(label, choices, answer, isRight) {
  const right = choices.filter(isRight);
  ok(right.length === 1, `${label}: expected exactly ONE choice to be correct, found ${right.length}: ${JSON.stringify(right)}`);
  ok(right[0] === answer, `${label}: stated answer "${answer}" is not the mathematically correct one ("${right[0]}")`);
}

/* ====================================================================== */
section("Levels");
const levelIds = LEVELS.map((l) => l.id);
ok(new Set(levelIds).size === levelIds.length, "level ids are unique");
ok(LEVELS.every((l, i) => l.number === i + 1), "levels are numbered 1..n in order");
for (const l of LEVELS) {
  ok(!!TOPIC_DEFS.find((d) => d.key === l.topicKey), `level ${l.id}: topicKey "${l.topicKey}" exists in TOPIC_DEFS`);
  ok(/^[A-Za-z0-9_-]{1,40}$/.test(l.id), `level ${l.id}: id is safe for the database ledger`);
  ok(Array.isArray(EXAMPLES[l.id]) && EXAMPLES[l.id].length >= 1, `level ${l.id}: has a worked example`);
  ok(!!MISSIONS[l.id], `level ${l.id}: has a mission`);
  const vids = VIDEOS.filter((v) => v.levelId === l.id);
  ok(vids.length >= 1 && vids.length <= VIDEO_RULES.maxPerLevel, `level ${l.id}: has 1-${VIDEO_RULES.maxPerLevel} videos (found ${vids.length})`);
}
ok(ACTIVITIES.filter((a) => a.required).map((a) => a.id).join() === GAME_RULES.requiredForAssessment.join(), "required activities match GAME_RULES");

/* ====================================================================== */
section("Worked examples: structure");
for (const [levelId, list] of Object.entries(EXAMPLES)) {
  ok(levelIds.includes(levelId), `examples: unknown level ${levelId}`);
  list.forEach((ex, i) => {
    const tag = `example ${levelId}#${i + 1}`;
    ok(ex.title && ex.question && ex.answer && ex.reasoning, `${tag}: title/question/answer/reasoning present`);
    ok(ex.steps?.length >= 2 && ex.steps.every((s) => s.do && s.why), `${tag}: every step has "do" and "why"`);
    ok(ex.mistake?.wrong && ex.mistake?.why, `${tag}: has a common mistake`);
    const s = ex.similar;
    ok(s?.question && s.choices?.length >= 3, `${tag}: similar question has choices`);
    ok(new Set(s.choices).size === s.choices.length, `${tag}: similar choices unique`);
    ok(s.choices.includes(s.correct_answer), `${tag}: similar answer is one of the choices`);
    ok(s.explain?.length >= 2, `${tag}: similar question explained`);
  });
}

/* ====================================================================== */
section("Worked examples: maths");
{
  // numbers
  const sq = (n) => Number.isInteger(Math.sqrt(n));
  ok(!sq(45) && 36 < 45 && 45 < 49, "√45 is irrational (45 is between 6² and 7², not a square)");
  ok(close(Math.sqrt(0.49), 0.7), "√0.49 = 0.7 (rational)");

  // algebra: 2(x+5)+3(x−4) = 5x − 2 ; 4(x+2)+2(x−3) = 6x + 2
  const f1 = (x) => 2 * (x + 5) + 3 * (x - 4);
  const g1 = parseLinear("5x − 2");
  ok([-3, 0, 2, 7].every((x) => close(f1(x), g1.a * x + g1.b)), "example algebra: 2(x+5)+3(x−4) = 5x − 2");
  ok(f1(1) !== 5 * 1 + 6, "example algebra: the 'mistake' result 5x + 6 really is different from the true value");
  const f2 = (x) => 4 * (x + 2) + 2 * (x - 3);
  const sim = EXAMPLES.algebra[0].similar;
  exactlyOneCorrect("example algebra similar", sim.choices, sim.correct_answer, (c) => {
    const p = parseLinear(c);
    return p && [-2, 0, 3, 5].every((x) => close(f2(x), p.a * x + p.b));
  });

  // equations: 3(x+2) = 18 → 4 ; 5(x−3) = 20 → 7
  ok(3 * (4 + 2) === 18, "example equations: x = 4 solves 3(x+2)=18");
  {
    // the written steps must contain each intermediate line of the solution
    const text = EXAMPLES.equations[0].steps.map((s) => norm(s.do)).join(" ");
    ok(["3x + 6 = 18", "3x = 12", "x = 4"].every((line) => text.includes(line)), "example equations: the written steps show 3x + 6 = 18, 3x = 12, x = 4");
  }
  const eqS = EXAMPLES.equations[0].similar;
  exactlyOneCorrect("example equations similar", eqS.choices, eqS.correct_answer, (c) => close(5 * (parseAssign(c) - 3), 20));

  // proportion
  ok((300 / 4) * 10 === 750, "example proportion: 300 g for 4 → 750 g for 10");
  const p1 = EXAMPLES.proportion[0].similar;
  exactlyOneCorrect("example proportion direct similar", p1.choices, p1.correct_answer, (c) => close(money(c), (12.5 / 5) * 8));
  ok(6 * 8 === 12 * 4, "example proportion: 6 taps × 8 h = 12 taps × 4 h");
  const p2 = EXAMPLES.proportion[1].similar;
  exactlyOneCorrect("example proportion inverse similar", p2.choices, p2.correct_answer, (c) => close(num(c), (3 * 10) / 5));

  // lines
  const slope = (a, b) => (b[1] - a[1]) / (b[0] - a[0]);
  ok(slope([1, 3], [3, 7]) === 2 && 3 - 2 * 1 === 1 && 2 * 3 + 1 === 7, "example lines: through (1,3),(3,7) is y = 2x + 1");
  const lS = EXAMPLES.lines[0].similar;
  exactlyOneCorrect("example lines similar", lS.choices, lS.correct_answer, (c) => {
    const L = parseLine(c);
    return L && close(L.m * 2 + L.c, 3) && close(L.m * 4 + L.c, 9);
  });

  // pythagoras
  {
    const sq = (n) => n * n;
    ok(sq(17) - sq(8) === sq(15), "example pythagoras: 17² − 8² = 15²");
    ok(sq(8) + sq(17) === 353, "example pythagoras: the 'mistake' (adding the squares) gives 353");
    const text = EXAMPLES.pythagoras[0].steps.map((s) => norm(s.do)).join(" ");
    ok(["64 + b² = 289", "b² = 289 - 64 = 225", "b = √225 = 15"].every((line) => text.includes(line)), "example pythagoras: the written steps show 289 − 64 = 225 and b = 15");
    ok(norm(EXAMPLES.pythagoras[0].mistake.wrong).includes("353"), "example pythagoras: the common mistake quotes 353");
  }
  const pyS = EXAMPLES.pythagoras[0].similar;
  exactlyOneCorrect("example pythagoras similar", pyS.choices, pyS.correct_answer, (c) => /^\d+ cm$/.test(c) && close(12 ** 2 + num(c) ** 2, 20 ** 2));
}

/* ====================================================================== */
section("Missions: structure + maths");
function checkQuestion(tag, q) {
  ok(q.prompt, `${tag}: has a prompt`);
  ok(Array.isArray(q.choices) && q.choices.length >= 3, `${tag}: has choices`);
  ok(new Set(q.choices).size === q.choices.length, `${tag}: choices are unique`);
  ok(q.choices.includes(q.answer), `${tag}: answer is one of the choices`);
  ok(q.hint, `${tag}: has a hint`);
  ok(q.explain?.length >= 2, `${tag}: has a step-by-step explanation`);
}
for (const m of Object.values(MISSIONS)) {
  const tag = `mission ${m.id}`;
  ok(m.id === m.levelId && levelIds.includes(m.levelId), `${tag}: id equals a level id`);
  ok(m.title && m.scene && m.objective, `${tag}: has title/scene/objective`);
  ok(m.decision.options.length >= 2, `${tag}: decision has options`);
  ok(m.decision.options.some((o) => o.quality === "best"), `${tag}: at least one best option`);
  ok(m.decision.options.some((o) => o.quality === "poor"), `${tag}: at least one poor option`);
  ok(m.decision.options.every((o) => o.label && o.feedback && ["best", "ok", "poor"].includes(o.quality)), `${tag}: options well-formed`);
  ok(!m.decision.options.every((o) => o.quality === "poor"), `${tag}: not all options are poor`);
  checkQuestion(`${tag} detour`, m.detour);
  checkQuestion(`${tag} main`, m.main);
  checkQuestion(`${tag} bonus`, m.bonus);
}
{
  const M = MISSIONS;
  // numbers: √50 irrational; others rational; 0.8181… = 9/11
  exactlyOneCorrect("mission numbers main", M.numbers.main.choices, M.numbers.main.answer, (c) => c === "√50");
  ok(!Number.isInteger(Math.sqrt(50)) && 7 ** 2 === 49 && 8 ** 2 === 64, "mission numbers: 50 is not a perfect square");
  ok(close(27 / 99, 3 / 11), "mission numbers: 0.2727… = 3/11");
  ok(close(81 / 99, 9 / 11), "mission numbers: 0.8181… = 9/11");

  // algebra: 3(x+4)+(2x−1) = 5x+11 ; at x=2 → 21
  const fa = (x) => 3 * (x + 4) + (2 * x - 1);
  exactlyOneCorrect("mission algebra main", M.algebra.main.choices, M.algebra.main.answer, (c) => {
    const p = parseLinear(c);
    return p && [-3, 0, 1, 6].every((x) => close(fa(x), p.a * x + p.b));
  });
  exactlyOneCorrect("mission algebra detour", M.algebra.detour.choices, M.algebra.detour.answer, (c) => {
    const p = parseLinear(c);
    return p && [-3, 0, 5].every((x) => close(3 * (x + 4), p.a * x + p.b));
  });
  exactlyOneCorrect("mission algebra bonus", M.algebra.bonus.choices, M.algebra.bonus.answer, (c) => num(c) === fa(2));

  // equations: 4(x+3)=36 → 6 ; 7(y−2)=3y+10 → 6
  exactlyOneCorrect("mission equations main", M.equations.main.choices, M.equations.main.answer, (c) => close(4 * (parseAssign(c) + 3), 36));
  exactlyOneCorrect("mission equations bonus", M.equations.bonus.choices, M.equations.bonus.answer, (c) => {
    const y = parseAssign(c);
    return close(7 * (y - 2), 3 * y + 10);
  });

  // proportion: 4×15 = 60 → 6 pumps: 10 h ; bonus $90
  exactlyOneCorrect("mission proportion main", M.proportion.main.choices, M.proportion.main.answer, (c) => close(num(c), (4 * 15) / 6));
  exactlyOneCorrect("mission proportion bonus", M.proportion.bonus.choices, M.proportion.bonus.answer, (c) => close(money(c), (60 / 4) * 6));

  // lines: A(1,4) B(3,10) → y = 3x+1 ; x=10 → 31
  exactlyOneCorrect("mission lines main", M.lines.main.choices, M.lines.main.answer, (c) => {
    const L = parseLine(c);
    return L && close(L.m * 1 + L.c, 4) && close(L.m * 3 + L.c, 10);
  });
  exactlyOneCorrect("mission lines bonus", M.lines.bonus.choices, M.lines.bonus.answer, (c) => num(c) === 3 * 10 + 1);

  // pythagoras: 15 ladder, foot 9 → 12 ; bonus 7,24 → 25
  exactlyOneCorrect("mission pythagoras main", M.pythagoras.main.choices, M.pythagoras.main.answer, (c) => /^\d+ m$/.test(c) && close(9 ** 2 + num(c) ** 2, 15 ** 2));
  exactlyOneCorrect("mission pythagoras bonus", M.pythagoras.bonus.choices, M.pythagoras.bonus.answer, (c) => /^\d+ m$/.test(c) && close(7 ** 2 + 24 ** 2, num(c) ** 2));
}

/* ====================================================================== */
section("Story videos");
for (const v of VIDEOS) {
  const problems = validateVideo(v, levelIds);
  ok(problems.length === 0, problems.join("; "));
  const t = buildTimeline(v);
  console.log(`  • ${v.id.padEnd(18)} ${t.duration.toFixed(1).padStart(5)}s  (${t.cues.length} cues, challenge at ${t.challengeAt.toFixed(1)}s, ${t.timing})`);
  ok(t.challengeAt > 0 && t.challengeAt < t.duration, `${v.id}: challenge happens inside the video`);
  ok(t.cues.every((c) => ["hero", "sidekick", "villain"].includes(c.who)), `${v.id}: only known characters speak`);
  ok(v.lines.some((l) => l.who === "sidekick" && /eight arms, zero panic/i.test(l.text ?? "")), `${v.id}: the sidekick says the catchphrase`);
  ok(v.lines.some((l) => l.who === "villain"), `${v.id}: the villain appears`);
}
{
  const V = Object.fromEntries(VIDEOS.map((v) => [v.id, v.challenge]));
  exactlyOneCorrect("video numbers", V["numbers-story"].choices, V["numbers-story"].answer, (c) => c === "√(49/4)");
  ok(close(Math.sqrt(49 / 4), 3.5), "video numbers: √(49/4) = 7/2");

  const fv = (x) => 2 * (3 * x + 4) + (x - 5);
  exactlyOneCorrect("video algebra", V["algebra-story"].choices, V["algebra-story"].answer, (c) => {
    const p = parseLinear(c);
    return p && [-2, 0, 3, 9].every((x) => close(fv(x), p.a * x + p.b));
  });
  exactlyOneCorrect("video equations", V["equations-story"].choices, V["equations-story"].answer, (c) => {
    const b = parseAssign(c);
    return close(4 * b + 7, 2 * b + 19);
  });
  exactlyOneCorrect("video proportion", V["proportion-story"].choices, V["proportion-story"].answer, (c) => close(num(c), (5 * 12) / 3));
  exactlyOneCorrect("video lines", V["lines-story"].choices, V["lines-story"].answer, (c) => {
    const L = parseLine(c);
    return L && close(L.m * 0 + L.c, 2) && close(L.m * 3 + L.c, 11);
  });
  exactlyOneCorrect("video pythagoras", V["pythagoras-story"].choices, V["pythagoras-story"].answer, (c) => /^\d+ m$/.test(c) && close(10 ** 2 + num(c) ** 2, 26 ** 2));
}

/* ====================================================================== */
section("Progression rules");
{
  const K = (arr) => new Set(arr);
  const first = LEVELS[0].id;
  const second = LEVELS[1].id;
  let s = levelStatuses(K([]));
  ok(s[0].status === "active", "a new player's level 1 is unlocked");
  ok(s.slice(1).every((x) => x.status === "locked"), "all other levels start locked");
  ok(nextStep(K([])).activity === "example", "first thing to do is the worked example");

  const required = [ledgerKey("example", first), ledgerKey("level_practice", first), ledgerKey("mission", first)];
  s = levelStatuses(K(required.slice(0, 2)));
  ok(s[0].status === "active" && !s[0].progress.readyForAssessment, "2 of 3 required activities: assessment still locked");
  s = levelStatuses(K(required));
  ok(s[0].status === "assessment" && s[0].progress.readyForAssessment, "all required activities done: assessment unlocks");
  ok(s[1].status === "locked", "next level stays locked until the assessment is passed");
  ok(nextStep(K(required)).activity === "assessment", "next step is the assessment");

  s = levelStatuses(K([...required, ledgerKey("assessment_pass", first)]));
  ok(s[0].status === "completed" && s[1].status === "active", "passing the assessment completes the level and unlocks the next");
  ok(nextStep(K([...required, ledgerKey("assessment_pass", first)])).level.id === second, "next step moves to level 2");
  s = levelStatuses(K([ledgerKey("assessment_pass", second)]));
  ok(s[1].status === "locked", "passing level 2 without level 1 does not unlock it");

  const allKeys = LEVELS.flatMap((l) => [ledgerKey("assessment_pass", l.id)]);
  ok(nextStep(K(allKeys)) === null, "finished path has no next step");

  // optional story video never blocks the assessment
  ok(!GAME_RULES.requiredForAssessment.includes("story"), "story video is optional");

  // config merge + pass mark
  ok(passMark(DEFAULT_CONFIG) === 4, "5 questions at 80% needs 4 correct");
  ok(passMark(mergeConfig({ assessment_pass_percent: 60 })) === 3, "pass mark follows configuration");
  ok(mergeConfig({ xp: { example: "bad" }, assessment_questions: -3 }).xp.example === DEFAULT_CONFIG.xp.example, "invalid remote values are ignored");
  ok(mergeConfig(null).assessment_questions === 5, "no remote config falls back to defaults");
}

/* ====================================================================== */
section("Guest reward maths (mirrors the database function)");
{
  const cfg = DEFAULT_CONFIG;
  let g = EMPTY_GUEST;
  let r;
  ({ state: g, result: r } = applyGuestActivity(g, "practice", "round1", { correct: 8, total: 10, hearts_left: 3, level_id: "algebra" }, cfg));
  ok(r.xp === 95 && g.xp === 95 && g.streak === 1, "practice 8/10 with 3 hearts = 95 XP, streak 1");
  ok(g.keys.includes("level_practice:algebra"), "level practice recorded");
  ({ state: g, result: r } = applyGuestActivity(g, "practice", "round1", { correct: 8, total: 10, hearts_left: 3 }, cfg));
  ok(r.duplicate && r.xp === 0 && g.xp === 95, "same round twice pays once");
  ({ state: g, result: r } = applyGuestActivity(g, "practice", "round2", { correct: 10, total: 10, hearts_left: 3 }, cfg));
  ok(r.xp === 115 && r.points === 5, "perfect round = 115 XP + 5 points");
  ({ state: g, result: r } = applyGuestActivity(g, "assessment_attempt", "algebra:a1", { correct: 3, total: 5 }, cfg));
  ok(!r.passed && g.level === 1, "3/5 fails the assessment");
  ({ state: g, result: r } = applyGuestActivity(g, "assessment_attempt", "algebra:a2", { correct: 4, total: 5 }, cfg));
  ok(r.passed && r.level_up && r.xp === 60 && g.level === 2, "4/5 passes: +60 XP and level 2");
  ({ state: g, result: r } = applyGuestActivity(g, "assessment_attempt", "algebra:a3", { correct: 5, total: 5 }, cfg));
  ok(r.passed && !r.level_up && r.xp === 0 && r.points === 0, "passing the same level again pays nothing");
  ({ state: g, result: r } = applyGuestActivity(g, "assessment_attempt", "equations:b1", { correct: 5, total: 5 }, cfg));
  ok(r.xp === 60 && r.points === 10 && g.level === 3, "perfect pass on a new level = 60 XP + 10 points");
  ({ state: g, result: r } = applyGuestActivity(g, "mission_efficient", "algebra", {}, cfg));
  ok(r.xp === 0 && r.points === 0 && r.duplicate, "efficient points need the efficient flag");
  ({ state: g, result: r } = applyGuestActivity(g, "mission_efficient", "algebra", { efficient: true }, cfg));
  ok(r.points === 10, "efficient mission = 10 points");
  ({ state: g, result: r } = applyGuestActivity(g, "practice", "bad", { correct: 12, total: 10, hearts_left: 3 }, cfg));
  ok(r.duplicate && r.xp === 0, "impossible practice result is rejected");
}

/* ====================================================================== */
section("Question generators (assessment source)");
{
  for (const def of TOPIC_DEFS) {
    const entry = { def, sheetNames: [] };
    for (let i = 0; i < 25; i++) {
      const session = buildTopicSession(entry, [], DEFAULT_CONFIG.assessment_questions);
      ok(session.length === DEFAULT_CONFIG.assessment_questions, `${def.key}: assessment-sized session has ${DEFAULT_CONFIG.assessment_questions} questions`);
      for (const q of session) {
        const good = q.question && Array.isArray(q.choices) && q.choices.includes(q.correct_answer) && new Set(q.choices).size === q.choices.length;
        if (!good) ok(false, `${def.key}: malformed generated question ${JSON.stringify(q).slice(0, 120)}`);
      }
    }
  }
  ok(true, "generators produce well-formed questions");
}

console.log(`\n${checks - failures} of ${checks} checks passed${failures ? `, ${failures} FAILED` : ""}`);
process.exit(failures ? 1 : 0);
