"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pieter } from "../pieter";
import { passMark } from "../progression/config";
import GraphPlot from "./GraphPlot";
import { ChoiceList, Explain, FooterBar, LessonShell, RewardChips, SaveNotice, newId, useAwardRunner } from "./ui";

// ---------------------------------------------------------------------------
// LEVEL-UP ASSESSMENT
//
// `config.assessment_questions` questions (default 5), no instant feedback. The student needs
// `passMark(config)` correct (default 80%) to pass. Afterwards every question is reviewed with
// the correct answer and an explanation. A failed attempt can be retried with fresh questions
// after reviewing the worked example. The next level only unlocks on a pass.
//
// The attempt id is the reward key, so a double click or a re-sent request never counts twice.
// ---------------------------------------------------------------------------

const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 29) % 100,
  delay: ((i * 7) % 10) / 10,
  hue: [48, 142, 199, 280, 12][i % 5],
  rot: (i * 53) % 360,
}));

/** Full-screen celebration shown when a level is passed for the first time. */
function LevelUpCelebration({ level, nextLevel, playerLevel, xp, points, onContinue }) {
  return (
    <div className="levelup" role="dialog" aria-modal="true" aria-labelledby="levelup-title">
      <div className="confetti" aria-hidden="true">
        {CONFETTI.map((c, i) => (
          <span key={i} style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, background: `hsl(${c.hue} 90% 55%)`, transform: `rotate(${c.rot}deg)` }} />
        ))}
      </div>
      <div className="levelup-card">
        <Pieter size={140} mood="happy" />
        <div className="levelup-badge" aria-hidden="true">
          <span>LEVEL</span>
          <b>{playerLevel}</b>
        </div>
        <h1 id="levelup-title" className="end-title">Level up! 🎉</h1>
        <p className="end-text">
          You passed <b>Level {level.number}: {level.title}</b>.
          {nextLevel ? (
            <>
              {" "}
              <b>Level {nextLevel.number}: {nextLevel.title}</b> ({nextLevel.place}) is now unlocked.
            </>
          ) : (
            " You've completed the whole learning path!"
          )}
        </p>
        <RewardChips xp={xp} points={points} />
        <button className="btn big" onClick={onContinue} autoFocus>CONTINUE</button>
      </div>
    </div>
  );
}

function ReviewItem({ q, answer, index }) {
  const right = answer === q.correct_answer;
  return (
    <li className={`as-review ${right ? "right" : "wrong"}`}>
      <div className="as-review-head">
        <span className="as-mark">{right ? "✔" : "✖"}</span>
        <span>
          <b>Question {index + 1}.</b> {q.question}
          {q.expr && <span className="as-expr"> {q.expr}</span>}
        </span>
      </div>
      <p className="as-answers">
        Your answer: <b className={right ? "ok" : "bad"}>{answer ?? "No answer"}</b>
        {!right && (
          <>
            {" · "}Correct answer: <b className="ok">{q.correct_answer}</b>
          </>
        )}
      </p>
      {!right && (q.steps?.length > 0 ? <Explain steps={q.steps} title="How to solve it" /> : q.hint ? <p className="as-hint">💡 {q.hint}</p> : null)}
    </li>
  );
}

export default function Assessment({ level, nextLevel, questions, config, alreadyPassed, award, onExit, onBack, onReviewExample, onRetry }) {
  const total = questions.length;
  const mark = passMark(config, total);

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]); // chosen answer per question
  const [selected, setSelected] = useState(null);
  const [phase, setPhase] = useState("quiz"); // "quiz" | "result"
  const [celebrated, setCelebrated] = useState(false);

  const attemptId = useRef(newId());
  const submitted = useRef(false);
  const { state, run, retry } = useAwardRunner(award);

  const q = questions[index];
  const correct = useMemo(() => answers.filter((a, i) => a === questions[i]?.correct_answer).length, [answers, questions]);

  function next() {
    if (selected === null) return;
    const all = [...answers, selected];
    setAnswers(all);
    setSelected(null);
    if (index + 1 < total) {
      setIndex(index + 1);
    } else {
      setPhase("result");
    }
  }

  // Submit once, when the last answer is in.
  useEffect(() => {
    if (phase !== "result" || submitted.current) return;
    submitted.current = true;
    run([{ kind: "assessment_attempt", ref: `${level.id}:${attemptId.current}`, detail: { correct, total } }]);
  }, [phase, correct, total, level.id, run]);

  /* ---------------- result ---------------- */
  if (phase === "result") {
    const server = state.results?.[0];
    const passed = server ? server.passed : correct >= mark;
    const levelUp = !!server?.levelUp && !celebrated;

    return (
      <div className="as-result">
        {levelUp && (
          <LevelUpCelebration
            level={level}
            nextLevel={nextLevel}
            playerLevel={server.playerLevel ?? level.number + 1}
            xp={state.xp}
            points={state.points}
            onContinue={() => setCelebrated(true)}
          />
        )}

        <div className="end-card as-card">
          <Pieter size={130} mood={passed ? "happy" : "oops"} />
          <h1 className={`end-title ${passed ? "" : "bad"}`}>{passed ? "You passed! 🎉" : "Not quite there yet"}</h1>
          <div className="as-score" aria-label={`Score ${correct} out of ${total}`}>
            <b>{correct}</b>
            <span>/ {total}</span>
          </div>
          <p className="end-text">
            You needed {mark} correct ({config.assessment_pass_percent}%).{" "}
            {passed
              ? alreadyPassed
                ? "You'd already passed this level, so there are no extra rewards."
                : nextLevel
                ? `Level ${nextLevel.number} is unlocked.`
                : "You've completed the learning path!"
              : "Review the explanations below, revisit the worked example, then try again with fresh questions."}
          </p>

          <div className="reward-row" aria-live="polite">
            {state.status === "saving" && <span className="reward-chip">Saving your result…</span>}
            {state.status === "done" && (state.xp || state.points) ? <RewardChips xp={state.xp} points={state.points} /> : null}
          </div>
          <SaveNotice error={state.error} onRetry={retry} busy={state.status === "saving"} />

          <div className="end-actions">
            {passed ? (
              <button className="btn big" onClick={onBack}>BACK TO YOUR PATH</button>
            ) : (
              <>
                <button className="btn big" onClick={onReviewExample}>REVIEW THE WORKED EXAMPLE</button>
                <button className="btn ghost big" onClick={onRetry}>RETRY WITH NEW QUESTIONS</button>
                <button className="link-btn" onClick={onExit}>Back to level</button>
              </>
            )}
          </div>

          <h2 className="as-review-title">Review your answers</h2>
          <ol className="as-review-list">
            {questions.map((qq, i) => (
              <ReviewItem key={i} q={qq} answer={answers[i]} index={i} />
            ))}
          </ol>
        </div>
      </div>
    );
  }

  /* ---------------- questions ---------------- */
  return (
    <LessonShell
      progress={(index / total) * 100}
      onExit={onExit}
      exitLabel="Leave the assessment"
      aside={<span className="shell-count">Question {index + 1} / {total}</span>}
    >
      <div className="quiz-body" key={index}>
        <p className="quiz-topic">Level-up assessment · {level.title}</p>
        <p className="ex-prompt">{q.question}</p>
        {q.expr && <div className="plate">{q.expr}</div>}
        {q.generated && q.visual && <div className="qvisual" dangerouslySetInnerHTML={{ __html: q.visual }} />}
        {!q.visual && q.graph && (
          <div className="qvisual">
            <GraphPlot points={q.graph} />
          </div>
        )}
        <ChoiceList choices={q.choices} selected={selected} onSelect={setSelected} answer={q.correct_answer} />
        <p className="as-note">No instant feedback here. You&apos;ll see every explanation at the end.</p>
      </div>

      <FooterBar>
        <button className="btn big" disabled={selected === null} onClick={next}>
          {index + 1 < total ? "NEXT" : "FINISH"}
        </button>
      </FooterBar>
    </LessonShell>
  );
}
