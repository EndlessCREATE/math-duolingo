"use client";

import { useState } from "react";
import { CHARACTERS } from "../progression/videos";
import { ChoiceList, Explain, FooterBar, LessonShell, RewardChips, SaveNotice, useAwardRunner, useShuffled } from "./ui";

// ---------------------------------------------------------------------------
// STORY VIDEO LESSON  (two videos per episode)
//
//   intro video  ->  question  ->  correct?  yes -> solution + ending video -> done
//                                            no  -> that choice is greyed out, try again
//
// * Videos are never replayed automatically. A wrong answer only greys out the wrong choice.
// * The ending video is only reachable after a correct answer.
// * No captions are drawn here: they are part of the video files themselves.
// * A clip that is missing or fails to load is replaced by a small "coming soon" card with a
//   Continue button, so the lesson works while videos are being added.
// ---------------------------------------------------------------------------

function ComingSoon({ title, onContinue, label }) {
  return (
    <div className="vid-soon">
      <div className="vid-cast">
        {["hero", "sidekick", "villain"].map((id) => (
          <div key={id} className="vid-char" style={{ "--char": CHARACTERS[id].color }}>
            <span className="vid-face" aria-hidden="true">{CHARACTERS[id].face}</span>
            <span className="vid-name">{CHARACTERS[id].name}</span>
          </div>
        ))}
      </div>
      <p className="vid-soon-text">{title}</p>
      <button className="btn big" onClick={onContinue}>{label}</button>
    </div>
  );
}

export default function VideoLesson({ video, level, award, onExit, onBack }) {
  const [phase, setPhase] = useState("intro"); // intro | question | ending | done
  const [missing, setMissing] = useState({ intro: false, ending: false });
  const [selected, setSelected] = useState(null);
  const [wrongPicks, setWrongPicks] = useState([]); // choices already tried and wrong
  const [result, setResult] = useState(null); // null | "wrong" (just answered) | "correct"
  const { state: reward, run: saveReward, retry } = useAwardRunner(award);
  const choices = useShuffled(video.challenge.choices);
  const correct = result === "correct";
  const clip = phase === "ending" || phase === "done" ? "ending" : "intro";
  const src = clip === "ending" ? video.endingSrc : video.introSrc;
  const showVideo = (phase === "intro" || phase === "ending" || phase === "question" || phase === "done") && !missing[clip];

  const progress = { intro: 15, question: correct ? 70 : 45, ending: 85, done: 100 }[phase];

  function check() {
    if (selected === null || correct) return;
    if (selected === video.challenge.answer) {
      setResult("correct");
      // XP for the correct answer; the bonus points only if nothing wrong was tried first.
      saveReward([{ kind: "video", ref: video.id, detail: { first_try: wrongPicks.length === 0 } }]);
    } else {
      setWrongPicks((w) => [...w, selected]);
      setResult("wrong");
    }
  }

  function tryAgain() {
    setSelected(null);
    setResult(null);
  }

  function toQuestion() {
    setPhase("question");
  }

  function toEnding() {
    setPhase("ending");
  }

  function toDone() {
    setPhase("done");
  }

  const askingQuestion = phase === "question";

  return (
    <LessonShell progress={progress} onExit={onExit} exitLabel="Leave story">
      <div className="quiz-body">
        <p className="quiz-topic">Story · Level {level.number} · {level.title}</p>
        <h2 className="vid-title">{video.title}</h2>
        <p className="vid-desc">{video.description}</p>

        {/* ---- the video (intro before the question, ending only after a correct answer) ---- */}
        {showVideo ? (
          <div className="vid-stage real">
            <video
              key={src}
              className="vid-el"
              src={src}
              poster={clip === "intro" ? video.poster || undefined : undefined}
              controls
              playsInline
              autoPlay={clip === "ending"}
              preload="metadata"
              onEnded={clip === "intro" ? (phase === "intro" ? toQuestion : undefined) : toDone}
              onError={() => setMissing((m) => ({ ...m, [clip]: true }))}
            />
          </div>
        ) : (
          (phase === "intro" || phase === "ending") && (
            <ComingSoon
              title={phase === "intro" ? "This story video is coming soon." : "The ending video is coming soon."}
              label={phase === "intro" ? "CONTINUE TO THE QUESTION" : "FINISH"}
              onContinue={phase === "intro" ? toQuestion : toDone}
            />
          )
        )}

        {phase === "intro" && !missing.intro && (
          <div className="vid-controls">
            <button className="link-btn" onClick={toQuestion}>Skip to the question</button>
          </div>
        )}

        {/* ---- the question (never replays the video) ---- */}
        {(askingQuestion || phase === "ending" || phase === "done") && (
          <div className="vid-challenge">
            <p className="quiz-topic">{correct ? "Solution" : "Your turn: solve the problem from the story"}</p>
            <p className="ex-prompt">{video.challenge.question}</p>
            {video.challenge.expr && <div className="plate">{video.challenge.expr}</div>}
            <ChoiceList
              choices={choices}
              selected={selected}
              onSelect={(c) => {
                if (result === "wrong") setResult(null); // picking another choice clears the "not quite" state
                setSelected(c);
              }}
              answer={video.challenge.answer}
              revealed={correct}
              disabledChoices={correct ? [] : wrongPicks}
            />
            {correct && <Explain steps={video.challenge.explain} title="Why this is the answer" />}

            {correct && (
              <div className="reward-row" aria-live="polite">
                {reward.status === "saving" && <span className="reward-chip">Saving…</span>}
                {reward.status === "done" &&
                  (reward.xp || reward.points ? (
                    <RewardChips xp={reward.xp} points={reward.points} />
                  ) : (
                    <span className="reward-chip">Already earned: no extra rewards this time</span>
                  ))}
              </div>
            )}
            <SaveNotice error={reward.error} onRetry={retry} busy={reward.status === "saving"} />
          </div>
        )}

        {phase === "done" && (
          <div className="vid-done">
            <p><b>The end!</b> That twist leads straight into what comes next.</p>
            <div className="end-actions">
              <button className="btn big" onClick={onBack}>BACK TO LEVEL</button>
            </div>
          </div>
        )}
      </div>

      {askingQuestion && (
        <FooterBar
          result={result}
          title={correct ? "That's right!" : result === "wrong" ? "Not quite, try again!" : null}
          sub={result === "wrong" ? "That choice is crossed out. Pick another one." : null}
        >
          {correct ? (
            <button className="btn big correct" onClick={toEnding}>WATCH THE ENDING</button>
          ) : result === "wrong" ? (
            <button className="btn big wrong" onClick={tryAgain}>TRY AGAIN</button>
          ) : (
            <button className="btn big" disabled={selected === null} onClick={check}>CHECK</button>
          )}
        </FooterBar>
      )}
    </LessonShell>
  );
}
