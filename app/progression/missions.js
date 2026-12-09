// ---------------------------------------------------------------------------
// STRATEGY MISSIONS (one per level, id === level id)
//
// A mission is a small story where the student has to THINK about method before calculating:
//
//   1. decision  Choose how to attack the problem. The choice matters:
//                  best  -> the efficient method: +1 extra hint for the mission
//                  ok    -> a valid but longer method: no bonus
//                  poor  -> a flawed method: -1 mission energy AND a short "detour" question
//                           that fixes the misunderstanding before the real challenge.
//   2. detour    (only after a poor choice) a quick concept check.
//   3. main      the mission's maths challenge. A wrong answer costs 1 energy.
//   4. bonus     an OPTIONAL extra objective worth bonus points.
//
// Resources: Energy (wrong answers it can absorb before the mission fails) and Hints (limited;
// using one removes the "efficient" rating). An EFFICIENT run = best decision(s) + no hints +
// no mistakes, and earns bonus points on top of the mission XP.
//
// Rewards are fixed per mission (no randomness, nothing to buy): see config.js.
//
// Question shape: { prompt, expr?, choices, answer, hint, explain: string[] }.
// `answer` must equal one of `choices`. scripts/validate-content.mjs checks this.
// ---------------------------------------------------------------------------

export const MISSIONS = {
  numbers: {
    id: "numbers",
    levelId: "numbers",
    title: "The Toll Bridge Test",
    scene:
      "Baron Von Fudge has locked the bridge out of Fraction Falls. His new rule: only RATIONAL numbers may be paid as a toll. Thingaling and Tenta need to sort the coins, and fast!",
    objective: "Pick a method, then find the one irrational coin hiding in the toll box.",
    decision: {
      prompt: "How will Thingaling check whether a coin is rational?",
      options: [
        {
          label: "Check each number: does its decimal stop or repeat, or is it the root of a perfect square?",
          quality: "best",
          feedback: "Smart! That test works for every coin. Tenta hands you an extra hint.",
        },
        {
          label: "Type it into a calculator and see if the digits look like they stop.",
          quality: "poor",
          feedback: "Oops! The calculator cut the digits off. A quick concept check first.",
        },
      ],
    },
    detour: {
      prompt: "Why can't a calculator screen prove that a number is rational?",
      choices: [
        "It only shows a limited number of digits, so you can't see whether they really stop or repeat",
        "Calculators only work with fractions",
        "Irrational numbers can't be typed in",
        "Calculators are always wrong",
      ],
      answer: "It only shows a limited number of digits, so you can't see whether they really stop or repeat",
      hint: "Think about how many digits fit on the screen.",
      explain: [
        "A calculator shows about 10 digits and then cuts off.",
        "√2 and 1.41421356 look the same on the screen, but only one of them is a fraction.",
        "So we use rules (stops, repeats, perfect-square roots) instead of how a number looks.",
      ],
    },
    main: {
      prompt: "Which of these coins is irrational?",
      choices: ["0.272727… (the 27 repeats forever)", "7/8", "√50", "−2.5"],
      answer: "√50",
      hint: "Which perfect squares sit on either side of 50?",
      explain: [
        "0.2727… repeats, so it is the fraction 3/11. 7/8 is a fraction. −2.5 stops, so it is −5/2.",
        "50 is not a perfect square (7² = 49 and 8² = 64), so √50 never stops and never repeats.",
        "√50 is the irrational coin.",
      ],
    },
    bonus: {
      prompt: "Bonus: write 0.8181… (the 81 repeats forever) as a fraction in its simplest form.",
      choices: ["9/11", "81/100", "8/11", "1/9"],
      answer: "9/11",
      hint: "Let x = 0.8181…, then compare x with 100x.",
      explain: [
        "Let x = 0.8181…. Then 100x = 81.8181….",
        "Subtract: 100x − x = 81, so 99x = 81 and x = 81/99.",
        "Divide top and bottom by 9: x = 9/11.",
      ],
    },
  },

  algebra: {
    id: "algebra",
    levelId: "algebra",
    title: "The Price Tag Puzzle",
    scene:
      "In Variable Village every price is a puzzle. Baron Von Fudge has priced 3 shirts at (x + 4) coins each and a hat at (2x − 1) coins. The cashier will only accept ONE simplified total.",
    objective: "Choose your first move, then simplify the shopping bill.",
    decision: {
      prompt: "What is the smartest first move for the total 3(x + 4) + (2x − 1)?",
      options: [
        {
          label: "Expand 3(x + 4) first, then collect like terms.",
          quality: "best",
          feedback: "Exactly. Brackets first, then tidy up. Tenta slips you an extra hint.",
        },
        {
          label: "Add everything straight away: 3 + x + 4 + 2x − 1.",
          quality: "poor",
          feedback: "That changes the bill! The 3 must multiply the whole bracket. A quick check first.",
        },
      ],
    },
    detour: {
      prompt: "Which expression is equal to 3(x + 4)?",
      choices: ["3x + 12", "3x + 4", "x + 12", "3x + 7"],
      answer: "3x + 12",
      hint: "The 3 multiplies BOTH x and 4.",
      explain: ["3 × x = 3x and 3 × 4 = 12.", "So 3(x + 4) = 3x + 12, not 3 + x + 4."],
    },
    main: {
      prompt: "Simplify the total bill: 3(x + 4) + (2x − 1).",
      expr: "3(x + 4) + (2x − 1)",
      choices: ["5x + 11", "5x + 13", "5x + 3", "6x + 11"],
      answer: "5x + 11",
      hint: "Expand first: 3(x + 4) = 3x + 12. Then add the x-terms and the numbers separately.",
      explain: [
        "Expand: 3(x + 4) = 3x + 12.",
        "The bill is 3x + 12 + 2x − 1.",
        "x-terms: 3x + 2x = 5x. Numbers: 12 − 1 = 11. Total: 5x + 11.",
      ],
    },
    bonus: {
      prompt: "Bonus: if x = 2 coins, what is the total bill 5x + 11?",
      choices: ["21", "17", "23", "12"],
      answer: "21",
      hint: "Replace x with 2, then multiply before you add.",
      explain: ["Substitute x = 2: 5(2) + 11.", "5 × 2 = 10, and 10 + 11 = 21 coins."],
    },
  },

  equations: {
    id: "equations",
    levelId: "equations",
    title: "The Balance Door",
    scene:
      "At Balance Bay the harbour door only opens when the scale in front of it is solved. Today it reads 4(x + 3) = 36. Baron Von Fudge is timing you!",
    objective: "Choose the shortest route to x, then open the door.",
    decision: {
      prompt: "Which route to solve 4(x + 3) = 36 is the most efficient?",
      options: [
        {
          label: "Divide both sides by 4 first, to get x + 3 = 9.",
          quality: "best",
          feedback: "Efficient! Skipping the expansion saves a whole step. Tenta gives you a bonus hint.",
        },
        {
          label: "Expand the bracket first (4x + 12 = 36), then carry on.",
          quality: "ok",
          feedback: "That works too, it just takes one more step. No penalty, but not the shortest route.",
        },
        {
          label: "Guess numbers for x until the door opens.",
          quality: "poor",
          feedback: "Guessing wastes energy! Let's review why we solve step by step.",
        },
      ],
    },
    detour: {
      prompt: "When solving an equation, why do we do the same operation to BOTH sides?",
      choices: [
        "It keeps the two sides equal, like keeping a scale balanced",
        "It makes the numbers smaller",
        "Because the teacher said so",
        "It always makes x equal to zero",
      ],
      answer: "It keeps the two sides equal, like keeping a scale balanced",
      hint: "Picture a balance scale with a weight added to just one pan.",
      explain: [
        "An equation says two things are equal.",
        "If you change only one side, they are no longer equal, so the solution would change.",
        "Doing the same to both sides keeps the equation true at every step.",
      ],
    },
    main: {
      prompt: "Solve 4(x + 3) = 36.",
      expr: "4(x + 3) = 36",
      choices: ["x = 6", "x = 9", "x = 3", "x = 33/4"],
      answer: "x = 6",
      hint: "Undo the multiplication by 4 first, then undo the + 3.",
      explain: [
        "Divide both sides by 4: x + 3 = 9.",
        "Subtract 3 from both sides: x = 6.",
        "Check: 4(6 + 3) = 4 × 9 = 36 ✓ (Expanding first works too: 4x + 12 = 36, 4x = 24, x = 6.)",
      ],
    },
    bonus: {
      prompt: "Bonus: the second lock reads 7(y − 2) = 3y + 10. Solve for y.",
      expr: "7(y − 2) = 3y + 10",
      choices: ["y = 6", "y = 3", "y = 4", "y = 8.5"],
      answer: "y = 6",
      hint: "Expand first, then collect the y-terms on one side.",
      explain: [
        "Expand: 7y − 14 = 3y + 10.",
        "Subtract 3y from both sides: 4y − 14 = 10. Add 14: 4y = 24.",
        "Divide by 4: y = 6. Check: 7(6 − 2) = 28 and 3(6) + 10 = 28 ✓",
      ],
    },
  },

  proportion: {
    id: "proportion",
    levelId: "proportion",
    title: "The Method Matcher",
    scene:
      "The castle moat at Ratio Ridge is flooding! 4 pumps would drain it in 15 hours. Baron Von Fudge sneers: “Just add 2 more pumps. How long NOW?” Choosing the wrong type of proportion will sink the village.",
    objective: "Match the right proportion method to the problem, then drain the moat.",
    decision: {
      prompt: "4 pumps take 15 hours. How will you work out the time for 6 pumps?",
      options: [
        {
          label: "Inverse proportion: pumps × hours stays the same (4 × 15 = 60).",
          quality: "best",
          feedback: "Yes! More pumps means less time. Tenta hands you an extra hint.",
        },
        {
          label: "Unit method: one pump would need 60 hours, so share 60 hours between 6 pumps.",
          quality: "best",
          feedback: "A different road to the same answer. Both methods are solid. Extra hint for you!",
        },
        {
          label: "Direct proportion: more pumps, so scale the time UP by 6 ÷ 4.",
          quality: "poor",
          feedback: "Careful! More pumps should make the job faster, not slower. A quick check first.",
        },
      ],
    },
    detour: {
      prompt: "4 pumps take 15 hours. Should 6 pumps take more or less than 15 hours, and why?",
      choices: [
        "Less than 15 hours, because more pumps share the work",
        "More than 15 hours, because there are more pumps",
        "Exactly 15 hours, because the moat is the same size",
        "It is impossible to tell",
      ],
      answer: "Less than 15 hours, because more pumps share the work",
      hint: "Would more helpers make a job quicker or slower?",
      explain: [
        "When one quantity goes up and the other comes DOWN, that is inverse proportion.",
        "More pumps means the same job takes less time.",
        "A good habit: estimate whether the answer should be bigger or smaller before you calculate.",
      ],
    },
    main: {
      prompt: "How many hours will 6 pumps need to drain the moat?",
      choices: ["10 hours", "22.5 hours", "13 hours", "9 hours"],
      answer: "10 hours",
      hint: "The total work is 4 × 15 pump-hours. Share it between 6 pumps.",
      explain: [
        "Total work: 4 pumps × 15 hours = 60 pump-hours.",
        "With 6 pumps: 60 ÷ 6 = 10 hours.",
        "Sense check: 10 is less than 15, as it should be with more pumps.",
      ],
    },
    bonus: {
      prompt: "Bonus: the 4 pump operators earn $60 per hour in total, shared equally. What do 6 operators earn per hour in total at the same rate each?",
      choices: ["$90", "$40", "$66", "$96"],
      answer: "$90",
      hint: "Is this direct or inverse? More operators means more total wages.",
      explain: [
        "More operators means more total wages, so this is DIRECT proportion.",
        "Each operator earns $60 ÷ 4 = $15 per hour.",
        "6 operators: 6 × $15 = $90 per hour.",
      ],
    },
  },

  lines: {
    id: "lines",
    levelId: "lines",
    title: "The Bridge Planner",
    scene:
      "Gradient Gorge is too wide to cross, so Thingaling and Tenta must build a straight bridge. Baron Von Fudge has fixed two posts at A(1, 4) and B(3, 10), and the bridge has to pass through both.",
    objective: "Plan your route to the equation of the bridge, then check a point further along.",
    decision: {
      prompt: "What is the most efficient first step to find the bridge's equation?",
      options: [
        {
          label: "Work out the gradient with (y₂ − y₁) ÷ (x₂ − x₁).",
          quality: "best",
          feedback: "That is the key first step. Tenta rewards you with a hint.",
        },
        {
          label: "Plot both points on a grid and read the gradient from the picture.",
          quality: "ok",
          feedback: "Works, but it is slower and easy to misread. No penalty this time.",
        },
        {
          label: "Guess a y-intercept and hope the line fits.",
          quality: "poor",
          feedback: "A guess can't reach both posts! Let's review how gradient works.",
        },
      ],
    },
    detour: {
      prompt: "What does the gradient of a line measure?",
      choices: [
        "How far the line goes up (or down) for each 1 step across",
        "Where the line crosses the x-axis",
        "The length of the line",
        "The value of y when x = 0",
      ],
      answer: "How far the line goes up (or down) for each 1 step across",
      hint: "Rise over run.",
      explain: [
        "Gradient = change in y ÷ change in x, “rise over run”.",
        "It tells you how steep the line is.",
        "The y-intercept is a different idea: it is where the line crosses the y-axis.",
      ],
    },
    main: {
      prompt: "Which equation describes the bridge through A(1, 4) and B(3, 10)?",
      choices: ["y = 3x + 1", "y = 3x + 4", "y = 3x − 5", "y = 6x − 2"],
      answer: "y = 3x + 1",
      hint: "Gradient first. Then put one of the points into y = mx + c to find c.",
      explain: [
        "Gradient: (10 − 4) ÷ (3 − 1) = 6 ÷ 2 = 3.",
        "Substitute A(1, 4) into y = 3x + c: 4 = 3 + c, so c = 1.",
        "The bridge is y = 3x + 1. Check B: 3(3) + 1 = 10 ✓",
      ],
    },
    bonus: {
      prompt: "Bonus: the bridge keeps going. What is y when x = 10?",
      choices: ["31", "30", "34", "13"],
      answer: "31",
      hint: "Use the equation y = 3x + 1.",
      explain: ["Substitute x = 10 into y = 3x + 1.", "y = 3(10) + 1 = 30 + 1 = 31."],
    },
  },

  pythagoras: {
    id: "pythagoras",
    levelId: "pythagoras",
    title: "The Ladder Rescue",
    scene:
      "A kitten is stuck on a ledge at Hypotenuse Heights! Baron Von Fudge has moved the rescue ladder 9 m away from the wall. The ladder is 15 m long, and Thingaling needs to know how high it reaches.",
    objective: "Set up the right triangle, find the height, then check a second rescue.",
    decision: {
      prompt: "How will you set up the ladder problem?",
      options: [
        {
          label: "Sketch the triangle and label the sides. The ladder is the hypotenuse (c = 15).",
          quality: "best",
          feedback: "A labelled sketch prevents most mistakes. Tenta gives you an extra hint.",
        },
        {
          label: "Use a² + b² = c² with c = 15 straight away and subtract to find the height.",
          quality: "best",
          feedback: "Correct setup, nicely done. Tenta gives you an extra hint.",
        },
        {
          label: "Add the squares: 9² + 15², because Pythagoras means adding.",
          quality: "poor",
          feedback: "Adding only finds a hypotenuse! Here the ladder IS the hypotenuse. A quick check first.",
        },
      ],
    },
    detour: {
      prompt: "In a ladder leaning against a vertical wall, which side is the hypotenuse?",
      choices: [
        "The ladder itself, opposite the right angle between wall and ground",
        "The wall",
        "The ground",
        "Any side you like",
      ],
      answer: "The ladder itself, opposite the right angle between wall and ground",
      hint: "The hypotenuse is opposite the right angle and is the longest side.",
      explain: [
        "The right angle is where the wall meets the ground.",
        "The side opposite that angle, the ladder, is the hypotenuse.",
        "It is always the longest side, so a shorter side is found by SUBTRACTING squares.",
      ],
    },
    main: {
      prompt: "How high up the wall does the 15 m ladder reach when its foot is 9 m from the wall?",
      choices: ["12 m", "√306 m (about 17.5 m)", "6 m", "24 m"],
      answer: "12 m",
      hint: "9² + h² = 15². Subtract to find h².",
      explain: [
        "9² + h² = 15², so 81 + h² = 225.",
        "h² = 225 − 81 = 144.",
        "h = √144 = 12 m. Check: 81 + 144 = 225 ✓",
      ],
    },
    bonus: {
      prompt: "Bonus: a second kitten is 24 m up a tower and the ladder's foot must be 7 m from the tower. How long must the ladder be?",
      choices: ["25 m", "31 m", "17 m", "√527 m (about 23 m)"],
      answer: "25 m",
      hint: "Now the ladder is the hypotenuse, so ADD the squares.",
      explain: [
        "The ladder is the hypotenuse: c² = 7² + 24².",
        "c² = 49 + 576 = 625.",
        "c = √625 = 25 m.",
      ],
    },
  },
};

export const missionFor = (levelId) => MISSIONS[levelId] ?? null;
