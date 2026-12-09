"use client";

import { useEffect, useRef, useState } from "react";
import { Pieter } from "../pieter";
import { ChoiceList, Explain, FooterBar, LessonShell, RewardChips, SaveNotice, useAwardRunner, useShuffled } from "./ui";

// ---------------------------------------------------------------------------
// WORKED EXAMPLE
//   1. study   the solved example, one step at a time (each step says WHY), then the common
//              mistake, then the answer + reasoning
//   2. try     a similar question for the student to answer alone
// Every example of the level must be solved before the level's "example" activity is rewarded.
// ---------------------------------------------------------------------------

function TryQuestion({ example, onSolved }) {
  const sim = example.similar;
  const choices = useShuffled(sim.choices);
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null); // null | "correct" | "wrong"
  const [tried, setTried] = useState([]); // wrong picks (stay greyed out)
  const [showExplain, setShowExplain] = useState(false);

  function check() {
    if (selected === null) return;
    if (selected === sim.correct_answer) {
      setResult("correct");
    } else {
      setResult("wrong");
      setTried((t) => [...t, selected]);
    }
  }

  return (
    <>
      <div className="quiz-body">
        <p className="quiz-topic">Now you try</p>
        <p className="ex-prompt">{sim.question}</p>
        {sim.expr && <div className="plate">{sim.expr}</div>}

        <ChoiceList
          choices={choices}
          selected={selected}
          onSelect={(c) => {
            setSelected(c);
            if (result === "wrong") setResult(null);
          }}
          answer={sim.correct_answer}
          revealed={result === "correct"}
          disabledChoices={result === "correct" ? [] : tried}
        />

        {result === "wrong" && (
          <div className="ex-tip" role="status">
            <p>
              Not quite. Look back at the steps of the example above: which step did the numbers change in?
            </p>
            {!showExplain && (
              <button className="link-btn" onClick={() => setShowExplain(true)}>
                Show me the explanation
              </button>
            )}
          </div>
        )}
        {(result === "correct" || showExplain) && <Explain steps={sim.explain} title="Solution" />}
      </div>

      <FooterBar
        result={result}
        title={result === "correct" ? "Nicely done!" : result === "wrong" ? "Try again" : null}
        sub={result === "wrong" ? "Pick a different answer." : null}
      >
        {result === "correct" ? (
          <button className="btn big correct" onClick={onSolved}>CONTINUE</button>
        ) : (
          <button className="btn big" disabled={selected === null || result === "wrong"} onClick={check}>
            CHECK
          </button>
        )}
      </FooterBar>
    </>
  );
}

export default function WorkedExample({ level, examples, award, onExit, onBack }) {
  const [exIndex, setExIndex] = useState(0);
  const [phase, setPhase] = useState("study"); // "study" | "try" | "done"
  const [shown, setShown] = useState(0); // how many steps are revealed
  const awarded = useRef(false);
  const { state, run, retry } = useAwardRunner(award);

  const ex = examples[exIndex];
  const allShown = ex ? shown >= ex.steps.length : true;
  const unit = 2; // two stages per example: study + try
  const stage = phase === "done" ? examples.length * unit : exIndex * unit + (phase === "try" ? 1 : 0);
  const progress = (stage / (examples.length * unit)) * 100;

  // Reward once, when the last example has been solved. The ledger key makes repeats harmless.
  useEffect(() => {
    if (phase !== "done" || awarded.current) return;
    awarded.current = true;
    run([{ kind: "example", ref: level.id }]);
  }, [phase, level.id, run]);

  function solved() {
    if (exIndex + 1 < examples.length) {
      setExIndex(exIndex + 1);
      setPhase("study");
      setShown(0);
    } else {
      setPhase("done");
    }
  }

  if (phase === "done") {
    return (
      <div className="center-screen">
        <div className="end-card">
          <Pieter size={150} mood="happy" />
          <h1 className="end-title">Example complete! 🎉</h1>
          <p className="end-text">
            You studied and solved the worked {examples.length === 1 ? "example" : "examples"} for <b>{level.title}</b>.
          </p>
          <div className="reward-row" aria-live="polite">
            {state.status === "saving" && <span className="reward-chip">Saving…</span>}
            {state.status === "done" && (state.xp || state.points ? <RewardChips xp={state.xp} points={state.points} /> : <span className="reward-chip">Already earned: no extra XP this time</span>)}
          </div>
          <SaveNotice error={state.error} onRetry={retry} busy={state.status === "saving"} />
          <div className="end-actions">
            <button className="btn big" onClick={onBack}>BACK TO LEVEL</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LessonShell
      progress={progress}
      onExit={onExit}
      exitLabel="Leave worked example"
      aside={
        examples.length > 1 ? <span className="shell-count">Example {exIndex + 1} / {examples.length}</span> : null
      }
    >
      {phase === "study" ? (
        <>
        <div className="quiz-body">
          <p className="quiz-topic">Worked example · {ex.title}</p>
          <p className="ex-prompt">{ex.question}</p>
          {ex.expr && <div className="plate">{ex.expr}</div>}

          <ol className="ex-steps">
            {ex.steps.slice(0, shown).map((s, i) => (
              <li key={i} className="ex-step">
                <span className="ex-step-n">{i + 1}</span>
                <div>
                  <p className="ex-do">{s.do}</p>
                  <p className="ex-why"><b>Why?</b> {s.why}</p>
                </div>
              </li>
            ))}
          </ol>
          {shown === 0 && <p className="ex-hint">Think about how YOU would start, then reveal the first step.</p>}

          {allShown && (
            <>
              <div className="ex-answer">
                <b>Answer: {ex.answer}</b>
                <p>{ex.reasoning}</p>
              </div>
              <div className="ex-mistake">
                <b>⚠ Common mistake</b>
                <p className="ex-wrong">{ex.mistake.wrong}</p>
                <p>{ex.mistake.why}</p>
              </div>
            </>
          )}
        </div>

        <FooterBar>
          {!allShown && (
            <button className="link-btn" onClick={() => setShown(ex.steps.length)}>
              Show the whole solution
            </button>
          )}
          {allShown ? (
            <button className="btn big" onClick={() => setPhase("try")}>TRY ONE YOURSELF</button>
          ) : (
            <button className="btn big" onClick={() => setShown(shown + 1)}>
              {shown === 0 ? "SHOW STEP 1" : `SHOW STEP ${shown + 1}`}
            </button>
          )}
        </FooterBar>
        </>
      ) : (
        <TryQuestion key={exIndex} example={ex} onSolved={solved} />
      )}
    </LessonShell>
  );
}
