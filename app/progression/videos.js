// ---------------------------------------------------------------------------
// STORY VIDEOS: one episode per level, TWO video files per episode
//
//   intro video  ->  the player answers the question  ->  (only if CORRECT) ending video
//
//   * The intro plays first and ends right before the question.
//   * The player then answers on the website. A wrong answer never replays a video: the
//     wrong choice is greyed out and the player simply tries again.
//   * The ending video only plays after a correct answer.
//   * Captions are burned into the videos themselves; the website shows none.
//
// HOW TO ADD YOUR VIDEOS (no code changes needed):
//   Put the two files for each level in  public/videos/  with exactly these names:
//
//       numbers-intro.mp4      numbers-ending.mp4
//       algebra-intro.mp4      algebra-ending.mp4
//       equations-intro.mp4    equations-ending.mp4
//       proportion-intro.mp4   proportion-ending.mp4
//       lines-intro.mp4        lines-ending.mp4
//       pythagoras-intro.mp4   pythagoras-ending.mp4
//
//   Optional: a thumbnail at public/videos/<level>-poster.jpg (set `poster` below).
//   If a file is missing, the player shows a small "video coming soon" card with a Continue
//   button, so the lesson still works while you add videos one by one.
//
//   Where to cut each episode (script: video-scripts/OctoPi-video-prompts-copy-paste.md):
//     intro  = everything up to and including the sidekick asking the question
//     ending = the reveal and the cliffhanger after the pause
//
// To host a video elsewhere (YouTube is NOT supported, only direct .mp4 links), set `introSrc`
// / `endingSrc` to the full https URL instead.
//
// `node scripts/validate-content.mjs` checks every entry (ids, challenge, answer in the choices).
// ---------------------------------------------------------------------------

/** Recurring cast (used for the "coming soon" placeholder). Keep consistent with the scripts. */
export const CHARACTERS = {
  hero: {
    name: "Stevo",
    role: "Hero and narrator",
    trait: "Blocky builder in a green hoodie and yellow hard hat. Funny, curious and relatable.",
    face: "😄",
    color: "#22c55e",
  },
  sidekick: {
    name: "Kiki",
    role: "Sidekick",
    trait: "Small blocky girl in a purple octopus hat with eight wiggling tentacles. Brave and quick.",
    catchphrase: "Eight arms, zero panic!",
    face: "🐙",
    color: "#a855f7",
  },
  villain: {
    name: "Glitch",
    role: "Villain",
    catchphrase: "Error… YOUR answer!",
    trait: "Black-and-red blocky figure with a cracked, flickering TV head. Bends Blockville's rules into maths traps.",
    face: "😈",
    color: "#ef4444",
  },
};

export const VIDEO_RULES = {
  maxPerLevel: 1, // one episode per level (each episode = an intro file + an ending file)
};

export const VIDEOS = [
  {
    id: "numbers-story",
    levelId: "numbers",
    title: "The Badge Gate",
    description: "Glitch has locked the bridge. Every number needs a badge to cross. Which coin gets the green one?",
    introSrc: "/videos/numbers-intro.mp4",
    endingSrc: "/videos/numbers-ending.mp4",
    poster: "",
    challenge: {
      question: "Which coin gets the green badge, because it can be written as a fraction?",
      choices: ["√50", "π ÷ 2", "√(49/4)", "0.1010010001… (never repeats)"],
      answer: "√(49/4)",
      explain: [
        "√50: 50 is not a perfect square (7² = 49, 8² = 64), so it never stops or repeats. Purple.",
        "π ÷ 2: π never stops or repeats, and halving it doesn't change that. Purple.",
        "√(49/4) = √49 ÷ √4 = 7 ÷ 2 = 3.5, which is the fraction 7/2. Green!",
        "0.1010010001…: the 0s keep growing, so there is no repeating pattern. Purple.",
      ],
    },
  },

  {
    id: "algebra-story",
    levelId: "algebra",
    title: "The Price Tag Market",
    description: "In Blockville's market every object has an algebraic price. Help Stevo and Kiki pay the bill.",
    introSrc: "/videos/algebra-intro.mp4",
    endingSrc: "/videos/algebra-ending.mp4",
    poster: "",
    challenge: {
      question: "Two sandwiches cost (3x + 4) coins each and one drink costs (x − 5) coins. Simplify the total price.",
      expr: "2(3x + 4) + (x − 5)",
      choices: ["7x + 3", "7x − 1", "7x + 13", "9x + 3"],
      answer: "7x + 3",
      explain: [
        "Two sandwiches: 2(3x + 4) = 6x + 8.",
        "Add the drink: 6x + 8 + x − 5.",
        "x-terms: 6x + x = 7x. Numbers: 8 − 5 = 3. Total: 7x + 3.",
      ],
    },
  },

  {
    id: "equations-story",
    levelId: "equations",
    title: "The Door of Heavy Bags",
    description: "A door that only opens when both pans weigh the same. How heavy is one bag?",
    introSrc: "/videos/equations-intro.mp4",
    endingSrc: "/videos/equations-ending.mp4",
    poster: "",
    challenge: {
      question: "Left pan: 4 bags and 7 coins. Right pan: 2 bags and 19 coins. The scale balances. How many coins does one bag weigh?",
      expr: "4b + 7 = 2b + 19",
      choices: ["b = 6", "b = 13", "b = 3", "b = 12"],
      answer: "b = 6",
      explain: [
        "Balanced means 4b + 7 = 2b + 19.",
        "Take 2b from both pans: 2b + 7 = 19.",
        "Take 7 from both pans: 2b = 12. Divide by 2: b = 6.",
        "Check: 4(6) + 7 = 31 and 2(6) + 19 = 31 ✓",
      ],
    },
  },

  {
    id: "proportion-story",
    levelId: "proportion",
    title: "The Pizza Proportion",
    description: "Glitch sends chefs away. How long will the giant pizza take now?",
    introSrc: "/videos/proportion-intro.mp4",
    endingSrc: "/videos/proportion-ending.mp4",
    poster: "",
    challenge: {
      question: "5 chefs bake the giant pizza in 12 minutes. Every chef works at the same speed. How long do 3 chefs take?",
      choices: ["20 minutes", "7.2 minutes", "10 minutes", "36 minutes"],
      answer: "20 minutes",
      explain: [
        "Fewer chefs means MORE time, so this is inverse proportion: chefs × minutes stays the same.",
        "Total work: 5 × 12 = 60 chef-minutes.",
        "With 3 chefs: 60 ÷ 3 = 20 minutes. (Sense check: more than 12, as it should be.)",
      ],
    },
  },

  {
    id: "lines-story",
    levelId: "lines",
    title: "The Straight Road",
    description: "Every road in town is a straight line. Which equation does Glitch's road follow?",
    introSrc: "/videos/lines-intro.mp4",
    endingSrc: "/videos/lines-ending.mp4",
    poster: "",
    challenge: {
      question: "A straight road passes through (0, 2) and (3, 11). Which equation describes it?",
      choices: ["y = 3x + 2", "y = 2x + 3", "y = 9x + 2", "y = 3x + 11"],
      answer: "y = 3x + 2",
      explain: [
        "Gradient = rise ÷ run = (11 − 2) ÷ (3 − 0) = 9 ÷ 3 = 3.",
        "The road passes through (0, 2), so it crosses the y-axis at 2: c = 2.",
        "The equation is y = 3x + 2. Check (3, 11): 3(3) + 2 = 11 ✓",
      ],
    },
  },

  {
    id: "pythagoras-story",
    levelId: "pythagoras",
    title: "The Window Ladder",
    description: "A ladder, a wall and a very high window. How high does the ladder reach?",
    introSrc: "/videos/pythagoras-intro.mp4",
    endingSrc: "/videos/pythagoras-ending.mp4",
    poster: "",
    challenge: {
      question: "A 26 m ladder leans against a vertical wall with its foot 10 m from the wall. How high up the wall does it reach?",
      choices: ["24 m", "√776 m (about 27.9 m)", "16 m", "36 m"],
      answer: "24 m",
      explain: [
        "The ladder is the hypotenuse (the longest side): c = 26. The ground side is 10.",
        "10² + h² = 26², so 100 + h² = 676.",
        "h² = 676 − 100 = 576, so h = √576 = 24 m.",
        "Check: 100 + 576 = 676 ✓",
      ],
    },
  },
];

export const videosForLevel = (levelId) => VIDEOS.filter((v) => v.levelId === levelId);
export const videoById = (id) => VIDEOS.find((v) => v.id === id) ?? null;

/** Problems with a video entry, as readable strings (empty array = valid). */
export function validateVideo(video, levelIds) {
  const problems = [];
  const say = (m) => problems.push(`${video.id}: ${m}`);
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(video.id ?? "")) say("id must be letters, numbers, - or _");
  if (!levelIds.includes(video.levelId)) say(`unknown levelId "${video.levelId}"`);
  if (!video.title) say("missing title");
  if (!video.description) say("missing description");
  for (const key of ["introSrc", "endingSrc"]) {
    if (!video[key]) say(`missing ${key}`);
    else if (!/^(\/|https:\/\/)\S+\.(mp4|webm)$/i.test(video[key])) say(`${key} must be a /path or https URL ending in .mp4 or .webm`);
  }
  if (video.introSrc && video.introSrc === video.endingSrc) say("introSrc and endingSrc must be two different files");

  const c = video.challenge;
  if (!c) say("missing challenge");
  else {
    if (!c.question) say("challenge needs a question");
    if (!Array.isArray(c.choices) || c.choices.length < 2) say("challenge needs at least 2 choices");
    else if (new Set(c.choices).size !== c.choices.length) say("challenge choices must be unique");
    if (!c.choices?.includes(c.answer)) say("challenge answer must match one of the choices exactly");
    if (!Array.isArray(c.explain) || c.explain.length === 0) say("challenge needs a step-by-step explanation");
  }
  return problems;
}
