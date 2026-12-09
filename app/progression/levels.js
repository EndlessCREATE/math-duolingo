// ---------------------------------------------------------------------------
// LEVELS — the learning path.
//
// Each level wraps one existing topic generator (see TOPIC_DEFS in app/generators.js, matched
// through `topicKey`), so its practice rounds and assessments still draw on BOTH the Google
// Sheet questions and the generated ones. Nothing about the sheet integration changes.
//
// A level has these activities (ids are used in the reward ledger, keep them stable):
//   example    worked example + "try it yourself" question       (required)
//   practice   a practice round for the topic                    (required)
//   mission    a strategy mission                                (required)
//   story      a short story video + challenge                   (optional bonus)
//   assessment the level-up assessment, unlocked once the required activities are done
//
// To add a level: add an entry here, then add its worked example in examples.js, its mission in
// missions.js and its video in videos.js (scripts/validate-content.mjs checks all of them).
// ---------------------------------------------------------------------------

export const LEVELS = [
  {
    id: "numbers",
    number: 1,
    topicKey: "numbers",
    title: "Rational or irrational",
    place: "Fraction Falls",
    blurb: "Which numbers can be written as a fraction, and which can't?",
  },
  {
    id: "algebra",
    number: 2,
    topicKey: "algebra",
    title: "Algebra",
    place: "Variable Village",
    blurb: "Expand brackets and collect like terms.",
  },
  {
    id: "equations",
    number: 3,
    topicKey: "equations",
    title: "Linear equations",
    place: "Balance Bay",
    blurb: "Keep the scale balanced and solve for x.",
  },
  {
    id: "proportion",
    number: 4,
    topicKey: "proportion",
    title: "Proportion",
    place: "Ratio Ridge",
    blurb: "Direct and inverse proportion: pick the right method.",
  },
  {
    id: "lines",
    number: 5,
    topicKey: "lines",
    title: "Lines and graphs",
    place: "Gradient Gorge",
    blurb: "Gradient, intercept and the equation of a line.",
  },
  {
    id: "pythagoras",
    number: 6,
    topicKey: "pythagoras",
    title: "Pythagoras",
    place: "Hypotenuse Heights",
    blurb: "Find missing sides of right-angled triangles.",
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id) ?? null;

/** The activities of a level, in the order a student meets them. */
export const ACTIVITIES = [
  { id: "example", label: "Worked example", short: "Example", icon: "📘", required: true },
  { id: "practice", label: "Practice round", short: "Practice", icon: "✏️", required: true },
  { id: "mission", label: "Strategy mission", short: "Mission", icon: "🧭", required: true },
  { id: "story", label: "Story video", short: "Story", icon: "🎬", required: false },
];
