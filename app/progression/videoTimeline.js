// ---------------------------------------------------------------------------
// VIDEO TIMELINE (pure functions, no React)
//
// Turns a video entry from videos.js into a timeline the player can follow:
//
//   {
//     cues:        [{ who, text, start, end, words: [{ w, t }] }]   t = seconds from the video's start
//     challengeAt: seconds where the video pauses for the student's challenge
//     duration:    total seconds
//     timing:      "authored" | "estimated"
//   }
//
// * With real caption data (`captions` + `challengeAt` on the entry) the authored times are used.
// * Otherwise the times are ESTIMATED from the script: words are spread at VIDEO_RULES.wordsPerSecond,
//   plus each line's `pause`. The storyboard player is clearly labelled as an estimate.
// ---------------------------------------------------------------------------

import { VIDEO_RULES } from "./videos.js";

const splitWords = (text) => text.trim().split(/\s+/).filter(Boolean);

/** Spread a cue's words evenly between start and end. */
function spreadWords(text, start, end) {
  const words = splitWords(text);
  const span = Math.max(end - start, 0.01);
  return words.map((w, i) => ({ w, t: +(start + (span * i) / words.length).toFixed(3) }));
}

export function buildTimeline(video) {
  // ---- authored timings (a real rendered video with caption data) ----
  if (Array.isArray(video.captions) && video.captions.length > 0) {
    const cues = video.captions.map((c) => ({
      who: c.who ?? "hero",
      text: c.text,
      start: c.start,
      end: c.end,
      words: Array.isArray(c.words) && c.words.length > 0 ? c.words : spreadWords(c.text, c.start, c.end),
    }));
    const last = cues[cues.length - 1];
    return {
      cues,
      challengeAt: video.challengeAt ?? last.end,
      duration: video.durationSeconds ?? last.end,
      timing: "authored",
    };
  }

  // ---- estimated timings from the script ----
  const cues = [];
  let clock = 0;
  let challengeAt = null;
  for (const line of video.lines ?? []) {
    if (line.challenge) {
      challengeAt = clock;
      continue;
    }
    const n = splitWords(line.text).length;
    const start = clock;
    const end = start + n / VIDEO_RULES.wordsPerSecond;
    cues.push({ who: line.who, text: line.text, start, end, words: spreadWords(line.text, start, end) });
    clock = end + (line.pause ?? 0.25); // a small natural gap between lines
  }
  return {
    cues,
    challengeAt: challengeAt ?? clock,
    duration: +clock.toFixed(2),
    timing: "estimated",
  };
}

/** Index of the cue that is "on screen" at time t (-1 before the first cue). */
export function cueIndexAt(cues, t) {
  let idx = -1;
  for (let i = 0; i < cues.length; i++) {
    if (t >= cues[i].start) idx = i;
    else break;
  }
  return idx;
}

/** How many words of a cue have been spoken by time t. */
export function wordsShown(cue, t) {
  let n = 0;
  for (const w of cue.words) if (t >= w.t) n++;
  return n;
}

/** Problems with a video entry, as readable strings (empty array = valid). */
export function validateVideo(video, levelIds) {
  const problems = [];
  const say = (m) => problems.push(`${video.id}: ${m}`);
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(video.id ?? "")) say("id must be letters, numbers, - or _");
  if (!levelIds.includes(video.levelId)) say(`unknown levelId "${video.levelId}"`);
  if (!video.title) say("missing title");
  if (!video.description) say("missing description");

  const first = (video.lines ?? []).find((l) => !l.challenge);
  if (!first || !VIDEO_RULES.openingLine.test(first.text)) say('the story must begin with "In this town…"');
  const challengeMarks = (video.lines ?? []).filter((l) => l.challenge).length;
  if (!video.captions && challengeMarks !== 1) say("`lines` needs exactly one { challenge: true } marker");

  const { duration } = buildTimeline(video);
  if (duration < VIDEO_RULES.minSeconds || duration > VIDEO_RULES.maxSeconds) {
    say(`length is ${duration.toFixed(1)}s, must be ${VIDEO_RULES.minSeconds}-${VIDEO_RULES.maxSeconds}s`);
  }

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
