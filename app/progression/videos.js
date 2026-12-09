// ---------------------------------------------------------------------------
// STORY VIDEOS — "In this town…" mission stories
//
// HOW TO ADD OR UPDATE A VIDEO (no code changes needed outside this file):
//
//   1. Copy an entry below and give it a new unique `id` (letters, numbers, - and _ only).
//      Set `levelId` to a level id from levels.js. Rules: 1 to 2 videos per level, each
//      20 to 60 seconds, always starting with "In this town…".
//   2. Write the story in `lines`. Each line is { who, text, pause? }:
//        who   "hero" (Thingaling, first-person narrator), "sidekick" (Tenta) or "villain"
//              (Baron Von Fudge). Characters live in CHARACTERS and must stay consistent.
//        pause seconds of silence after the line (use it for dramatic beats)
//      Put exactly ONE `{ challenge: true }` entry in `lines`: the video pauses there and the
//      student answers the challenge. Lines after it are the "reveal + twist" and play once the
//      student has answered.
//   3. Fill in `challenge` (question, choices, answer, explain[]). The story must give the
//      viewer everything needed to solve it, and it must NOT be a question from the live
//      question bank (Google Sheet or generators).
//   4. When the rendered 3D video exists: upload it (for example to /public/videos/<id>.mp4, or
//      any hosted URL), then set `src` (and optionally `poster`). Provide real timings by adding
//      `captions` (see below) and `challengeAt`. Until `src` is set, OctoPi plays the animated
//      "storyboard" version of the script (characters + word-by-word captions) so the whole
//      lesson flow already works.
//
//   Optional exact caption timing for a real video file:
//      captions: [{ who, text, start: 0, end: 3.2, words: [{ w: "In", t: 0 }, { w: "this", t: 0.3 }, …] }]
//      (`words` is optional; without it the words of a cue are spread evenly across start→end)
//      challengeAt: 31.5          // seconds into the video where it pauses for the challenge
//      durationSeconds: 42        // real length of the file
//
// `node scripts/validate-content.mjs` checks every video (length, "In this town…", challenge).
// ---------------------------------------------------------------------------

/** Recurring cast. Keep names, looks and catchphrases the same in every video. */
export const CHARACTERS = {
  hero: {
    name: "Thingaling",
    role: "Hero and narrator",
    trait: "Funny, curious and relatable.",
    face: "😄",
    color: "#22c55e",
  },
  sidekick: {
    name: "Tenta",
    role: "Sidekick",
    trait: "A tiny, brave octopus.",
    catchphrase: "Eight arms, zero panic!",
    face: "🐙",
    color: "#a855f7",
  },
  villain: {
    name: "Baron Von Fudge",
    role: "Villain",
    trait: "Bends the town's rules into maths traps.",
    face: "😈",
    color: "#ef4444",
  },
};

export const VIDEO_RULES = {
  minSeconds: 20,
  maxSeconds: 60,
  maxPerLevel: 2,
  wordsPerSecond: 3.0, // speaking speed used to time the storyboard version
  openingLine: /^in this town,?/i,
};

export const VIDEOS = [
  {
    id: "numbers-story",
    levelId: "numbers",
    title: "The Badge Gate",
    description: "Every number needs a badge to cross the bridge. Which coin gets the green one?",
    src: "", // e.g. "/videos/numbers-story.mp4" once the 3D render exists
    poster: "",
    lines: [
      { who: "hero", text: "In this town, every number needs a badge to cross the bridge." },
      { who: "hero", text: "Fractions get a green badge. Never-ending, never-repeating numbers get a purple one." },
      {
        who: "villain",
        text: "Mwahaha! Only green badges may pass! Today's coins: root fifty, pi over two, root of forty-nine over four, or zero point one zero one zero zero one forever.",
        pause: 0.4,
      },
      { who: "sidekick", text: "Eight arms, zero panic!" },
      { who: "hero", text: "Rule: a number is a fraction if it stops, repeats, or is the root of a perfect square, or of a fraction of perfect squares." },
      { who: "sidekick", text: "Which coin gets the green badge?", pause: 0.6 },
      { challenge: true },
      { who: "hero", text: "Root of forty-nine over four is seven over two. Green badge!" },
      { who: "villain", text: "Curses! But wait… every price in town is now an algebra puzzle!" },
    ],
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
    title: "The Algebraic Price Tags",
    description: "In Variable Village every object has an algebraic price. Help Thingaling pay the bill.",
    src: "",
    poster: "",
    lines: [
      { who: "hero", text: "In this town, every object has an algebraic price." },
      { who: "hero", text: "A sandwich costs three x plus four coins. A drink costs x minus five coins." },
      { who: "sidekick", text: "Eight arms, zero panic! We need two sandwiches and one drink." },
      { who: "villain", text: "Mwahaha! The cashier accepts ONE simplified total. No brackets allowed!", pause: 0.4 },
      { who: "hero", text: "Tip: multiply the number outside the bracket by everything inside, then add the matching terms." },
      { who: "sidekick", text: "What is the total price?", pause: 0.6 },
      { challenge: true },
      { who: "hero", text: "Two times three x plus four is six x plus eight. Add x minus five: seven x plus three!" },
      { who: "villain", text: "Argh! Then solve THIS: my harbour door only opens when both sides are equal!" },
    ],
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
    src: "",
    poster: "",
    lines: [
      { who: "hero", text: "In this town, every door is a balance scale, and it only opens when both sides weigh the same." },
      { who: "hero", text: "The left pan holds four bags and seven coins. The right pan holds two bags and nineteen coins." },
      { who: "sidekick", text: "Eight arms, zero panic! Every bag weighs the same." },
      { who: "villain", text: "Mwahaha! Find the weight of one bag, or the door stays locked!", pause: 0.4 },
      { who: "hero", text: "Do the same thing to both pans and the scale stays balanced." },
      { who: "sidekick", text: "How many coins does one bag weigh?", pause: 0.6 },
      { challenge: true },
      { who: "hero", text: "Take two bags from each pan. Two bags equal twelve coins, so one bag is six!" },
      { who: "villain", text: "Hmph! But my pizza ovens are next, and they need PERFECT proportion!" },
    ],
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
    description: "Baron Von Fudge sends chefs away. How long will the giant pizza take now?",
    src: "",
    poster: "",
    lines: [
      { who: "hero", text: "In this town, every pizza must be baked in perfect proportion." },
      { who: "hero", text: "Five chefs bake the giant pizza in twelve minutes. Every chef works at the same speed." },
      { who: "villain", text: "Mwahaha! I'm sending two chefs away! Only three are left!", pause: 0.4 },
      { who: "sidekick", text: "Eight arms, zero panic! Fewer chefs means more time." },
      { who: "hero", text: "The total chef work stays the same, so multiply chefs by minutes." },
      { who: "sidekick", text: "How long will three chefs take?", pause: 0.6 },
      { challenge: true },
      { who: "hero", text: "Five times twelve is sixty chef-minutes. Sixty divided by three is twenty minutes!" },
      { who: "villain", text: "Fine! But my next trap is a perfectly straight road with a secret equation!" },
    ],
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
    description: "Every road in town is a straight line. Which equation does the Baron's road follow?",
    src: "",
    poster: "",
    lines: [
      { who: "hero", text: "In this town, every road must be a perfectly straight line." },
      { who: "hero", text: "The Baron's road starts at the point zero, two, and passes through the point three, eleven." },
      { who: "villain", text: "Mwahaha! Give me its equation, y equals m x plus c, or I tilt the road!", pause: 0.4 },
      { who: "sidekick", text: "Eight arms, zero panic!" },
      { who: "hero", text: "Gradient is rise over run. And c is where the road crosses the y axis." },
      { who: "sidekick", text: "Which equation is the road?", pause: 0.6 },
      { challenge: true },
      { who: "hero", text: "The rise is nine and the run is three, so the gradient is three. It crosses at two: y equals three x plus two!" },
      { who: "villain", text: "Gah! Then try THIS: every ladder in my town must be exactly the right length!" },
    ],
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
    src: "",
    poster: "",
    lines: [
      { who: "hero", text: "In this town, every ladder must be exactly long enough to reach its window." },
      { who: "hero", text: "This ladder is twenty-six metres long, and its foot stands ten metres from the wall." },
      { who: "villain", text: "Mwahaha! Tell me how high the window is, or the ladder falls!", pause: 0.4 },
      { who: "sidekick", text: "Eight arms, zero panic! The ladder is the longest side." },
      { who: "hero", text: "The squares of the two short sides add up to the square of the longest side." },
      { who: "sidekick", text: "How high is the window?", pause: 0.6 },
      { challenge: true },
      { who: "hero", text: "Twenty-six squared is six hundred seventy-six. Ten squared is a hundred. Subtract and square root: twenty-four metres!" },
      { who: "sidekick", text: "Wait… who is that standing behind the Baron?", pause: 0.8 },
    ],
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
