// ---------------------------------------------------------------------------
// WORKED EXAMPLES
//
// One or more per level. The student first reads the solved example (every step has a "why"),
// sees the common mistake, then tries a similar question on their own.
//
//   {
//     title,
//     question,            the example question (plain text)
//     expr?,               big expression shown on a plate
//     steps: [{ do, why }],
//     mistake: { wrong, why },   a common wrong answer and why it happens
//     answer,              the correct answer, as text
//     reasoning,           one sentence tying the steps together
//     similar: { question, expr?, choices, correct_answer, explain: string[] },
//   }
//
// `levelId` must match an id in levels.js. Add a second object to a level's array for a second
// example; the level's "example" activity is complete once every example's similar question is
// answered correctly. `scripts/validate-content.mjs` re-checks the maths of every item here.
// ---------------------------------------------------------------------------

export const EXAMPLES = {
  numbers: [
    {
      title: "Is a square root rational?",
      question: "Is √45 rational or irrational?",
      expr: "√45",
      steps: [
        {
          do: "List the perfect squares closest to 45: 6² = 36 and 7² = 49.",
          why: "A square root only comes out as a whole number when the number inside is a perfect square.",
        },
        {
          do: "45 sits between 36 and 49 and is not a perfect square, so √45 is between 6 and 7 and is not a whole number.",
          why: "A square root of a whole number that is not a perfect square has a decimal that never stops and never repeats.",
        },
        {
          do: "A number whose decimal never stops and never repeats cannot be written as a fraction. So √45 is irrational (√45 = 6.7082039…).",
          why: "Rational numbers are exactly the ones that are fractions: their decimals either stop (0.25) or repeat (0.333…).",
        },
      ],
      mistake: {
        wrong: "“√45 = 6.7082… is a decimal, so it is rational.”",
        why: "Many decimals are rational, but only if they stop or repeat. Digits that go on forever with no pattern are irrational.",
      },
      answer: "Irrational",
      reasoning: "45 is not a perfect square, so its square root can never be written as a fraction.",
      similar: {
        question: "Is √0.49 rational or irrational?",
        expr: "√0.49",
        choices: [
          "Rational: √0.49 = 0.7 = 7/10",
          "Irrational: 0.49 is not a whole number",
          "Irrational: every square root is irrational",
          "There is not enough information",
        ],
        correct_answer: "Rational: √0.49 = 0.7 = 7/10",
        explain: [
          "Ask: what number multiplied by itself gives 0.49? 0.7 × 0.7 = 0.49.",
          "So √0.49 = 0.7, which is the fraction 7/10. It can be written as a fraction, so it is rational.",
          "A decimal inside the root does not make the answer irrational. It matters whether the root comes out neat.",
        ],
      },
    },
  ],

  algebra: [
    {
      title: "Expand and simplify",
      question: "Expand and simplify 2(x + 5) + 3(x − 4).",
      expr: "2(x + 5) + 3(x − 4)",
      steps: [
        {
          do: "Expand the first bracket: 2(x + 5) = 2x + 10.",
          why: "Multiply every term inside the bracket by the number outside: 2 × x and 2 × 5.",
        },
        {
          do: "Expand the second bracket: 3(x − 4) = 3x − 12.",
          why: "3 × (−4) = −12. The minus sign belongs to the 4, so it travels with it.",
        },
        {
          do: "Write both results together: 2x + 10 + 3x − 12.",
          why: "Now there are no brackets, so we can tidy up the expression.",
        },
        {
          do: "Collect like terms: 2x + 3x = 5x and 10 − 12 = −2. The answer is 5x − 2.",
          why: "Only terms with the same letter part can be added together: x-terms with x-terms, plain numbers with plain numbers.",
        },
      ],
      mistake: {
        wrong: "“3(x − 4) = 3x − 4”, which gives 5x + 6.",
        why: "The 3 has to multiply EVERY term inside the bracket, including the −4.",
      },
      answer: "5x − 2",
      reasoning: "Expand each bracket completely first, then add the matching terms.",
      similar: {
        question: "Expand and simplify 4(x + 2) + 2(x − 3).",
        expr: "4(x + 2) + 2(x − 3)",
        choices: ["6x + 2", "6x + 5", "6x + 14", "8x + 2"],
        correct_answer: "6x + 2",
        explain: [
          "4(x + 2) = 4x + 8 and 2(x − 3) = 2x − 6.",
          "Together: 4x + 8 + 2x − 6.",
          "x-terms: 4x + 2x = 6x. Numbers: 8 − 6 = 2. The answer is 6x + 2.",
        ],
      },
    },
  ],

  equations: [
    {
      title: "Solve with brackets",
      question: "Solve 3(x + 2) = 18.",
      expr: "3(x + 2) = 18",
      steps: [
        {
          do: "Step 1: Expand the brackets. 3x + 6 = 18.",
          why: "Multiplying 3 by both x and 2 frees x from the bracket so we can start isolating it.",
        },
        {
          do: "Step 2: Subtract 6 from both sides. 3x = 12.",
          why: "Subtracting 6 undoes the “+ 6”. Doing the same to both sides keeps the equation balanced like a scale.",
        },
        {
          do: "Step 3: Divide both sides by 3. x = 4.",
          why: "Dividing by 3 undoes the “× 3”, leaving x on its own.",
        },
      ],
      mistake: {
        wrong: "“3(x + 2) = 3x + 2”, which leads to 3x = 16.",
        why: "The 3 multiplies both terms in the bracket, so it is 3x + 6. Forgetting to multiply the 2 gives a wrong answer.",
      },
      answer: "x = 4",
      reasoning: "Check it: 3(4 + 2) = 3 × 6 = 18, which matches the right-hand side.",
      similar: {
        question: "Solve 5(x − 3) = 20.",
        expr: "5(x − 3) = 20",
        choices: ["x = 7", "x = 1", "x = 4", "x = 23/5"],
        correct_answer: "x = 7",
        explain: [
          "Expand: 5x − 15 = 20.",
          "Add 15 to both sides: 5x = 35. (Adding undoes the “− 15”.)",
          "Divide both sides by 5: x = 7. Check: 5(7 − 3) = 5 × 4 = 20 ✓",
        ],
      },
    },
  ],

  proportion: [
    {
      title: "Direct proportion",
      question: "A recipe for 4 people uses 300 g of flour. How much flour is needed for 10 people?",
      steps: [
        {
          do: "Decide the type. More people need more flour, and the amount grows at the same rate, so this is direct proportion.",
          why: "Choosing the method first matters: direct proportion means “multiply or divide by the same factor”.",
        },
        {
          do: "Find the amount for ONE person: 300 g ÷ 4 = 75 g.",
          why: "The unit amount is the link between the two quantities.",
        },
        {
          do: "Multiply by the new number of people: 75 g × 10 = 750 g.",
          why: "10 people need 10 times the unit amount.",
        },
      ],
      mistake: {
        wrong: "“10 − 4 = 6 more people, so 300 + 6 = 306 g.”",
        why: "Proportion is about multiplying, not adding. Each extra person needs 75 g, not 1 g.",
      },
      answer: "750 g",
      reasoning: "The flour per person stays the same (75 g), so the total scales with the number of people.",
      similar: {
        question: "5 notebooks cost $12.50. How much do 8 notebooks cost?",
        choices: ["$20.00", "$15.50", "$31.25", "$7.81"],
        correct_answer: "$20.00",
        explain: [
          "More notebooks cost more money: direct proportion.",
          "One notebook: $12.50 ÷ 5 = $2.50.",
          "Eight notebooks: $2.50 × 8 = $20.00.",
        ],
      },
    },
    {
      title: "Inverse proportion",
      question: "6 taps fill a pool in 8 hours. Each tap flows at the same rate. How long would 12 taps take?",
      steps: [
        {
          do: "Decide the type. More taps means LESS time, so this is inverse proportion.",
          why: "In inverse proportion one quantity goes up while the other comes down, and their product stays the same.",
        },
        {
          do: "Find the constant total: 6 taps × 8 hours = 48 tap-hours.",
          why: "Filling the pool always takes the same total “tap work”, no matter how many taps share it.",
        },
        {
          do: "Divide by the new number of taps: 48 ÷ 12 = 4 hours.",
          why: "Twice as many taps share the same total work, so each tap works half as long.",
        },
      ],
      mistake: {
        wrong: "“12 taps is double, so double the time: 16 hours.”",
        why: "That treats it as direct proportion. Doubling the taps should HALVE the time.",
      },
      answer: "4 hours",
      reasoning: "6 × 8 = 12 × 4 = 48, so the product stays constant, which is the sign of inverse proportion.",
      similar: {
        question: "3 painters finish a house in 10 days. How many days would 5 painters take?",
        choices: ["6 days", "16.7 days", "7 days", "15 days"],
        correct_answer: "6 days",
        explain: [
          "More painters means fewer days: inverse proportion.",
          "Total work: 3 × 10 = 30 painter-days.",
          "With 5 painters: 30 ÷ 5 = 6 days.",
        ],
      },
    },
  ],

  lines: [
    {
      title: "Equation of a line from two points",
      question: "Find the equation of the straight line through (1, 3) and (3, 7).",
      steps: [
        {
          do: "Find the gradient: m = (y₂ − y₁) ÷ (x₂ − x₁) = (7 − 3) ÷ (3 − 1) = 4 ÷ 2 = 2.",
          why: "Gradient is “rise over run”: how far the line goes up for each step across.",
        },
        {
          do: "Write y = 2x + c and substitute the point (1, 3): 3 = 2(1) + c, so c = 1.",
          why: "The line must pass through the point, so its coordinates have to fit the equation. That pins down c.",
        },
        {
          do: "Put it together: y = 2x + 1.",
          why: "Now both the gradient and the y-intercept are known.",
        },
      ],
      mistake: {
        wrong: "“m = (x₂ − x₁) ÷ (y₂ − y₁) = 2 ÷ 4 = ½.”",
        why: "Gradient is change in y over change in x, not the other way round.",
      },
      answer: "y = 2x + 1",
      reasoning: "Check the other point: y = 2(3) + 1 = 7 ✓, so the line passes through both points.",
      similar: {
        question: "Find the equation of the straight line through (2, 3) and (4, 9).",
        choices: ["y = 3x − 3", "y = 3x + 3", "y = 3x", "y = x/3 + 7/3"],
        correct_answer: "y = 3x − 3",
        explain: [
          "Gradient: (9 − 3) ÷ (4 − 2) = 6 ÷ 2 = 3.",
          "Substitute (2, 3) into y = 3x + c: 3 = 3(2) + c, so c = −3.",
          "The line is y = 3x − 3. Check (4, 9): 3(4) − 3 = 9 ✓",
        ],
      },
    },
  ],

  pythagoras: [
    {
      title: "Find a shorter side",
      question: "A right-angled triangle has a hypotenuse of 17 cm and one shorter side of 8 cm. Find the other shorter side.",
      steps: [
        {
          do: "Name the sides. The hypotenuse (opposite the right angle) is the longest side: c = 17. One shorter side is a = 8. We need b.",
          why: "Pythagoras only works if you know which side is the hypotenuse.",
        },
        {
          do: "Write a² + b² = c²: 8² + b² = 17², so 64 + b² = 289.",
          why: "The squares on the two shorter sides add up to the square on the hypotenuse.",
        },
        {
          do: "Subtract: b² = 289 − 64 = 225.",
          why: "We are looking for a SHORTER side, so we take away from the hypotenuse's square instead of adding.",
        },
        {
          do: "Square root: b = √225 = 15 cm.",
          why: "Taking the square root undoes the squaring.",
        },
      ],
      mistake: {
        wrong: "“64 + 289 = 353, so b = √353 ≈ 18.8 cm.”",
        why: "Adding is for finding the hypotenuse. A shorter side can never be longer than the hypotenuse (18.8 > 17), which is a sign something went wrong.",
      },
      answer: "15 cm",
      reasoning: "Check: 8² + 15² = 64 + 225 = 289 = 17² ✓",
      similar: {
        question: "A right-angled triangle has a hypotenuse of 20 cm and one shorter side of 12 cm. Find the other shorter side.",
        choices: ["16 cm", "√544 cm (about 23.3 cm)", "8 cm", "32 cm"],
        correct_answer: "16 cm",
        explain: [
          "The hypotenuse is 20, so 12² + b² = 20², that is 144 + b² = 400.",
          "b² = 400 − 144 = 256.",
          "b = √256 = 16 cm. Check: 144 + 256 = 400 ✓",
        ],
      },
    },
  ],
};

export const examplesFor = (levelId) => EXAMPLES[levelId] ?? [];
