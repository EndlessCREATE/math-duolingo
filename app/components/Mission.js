"use client";

import { useEffect, useRef, useState } from "react";
import { Pieter, PieterSays } from "../pieter";
import { GAME_RULES } from "../progression/config";
import { ChoiceList, Explain, FooterBar, LessonShell, RewardChips, SaveNotice, useAwardRunner, useShuffled } from "./ui";

// ---------------------------------------------------------------------------
// STRATEGY MISSION (content lives in app/progression/missions.js)
//
//   intro -> decision -> (detour, only after a poor choice) -> main challenge -> bonus offer
//         -> optional bonus -> summary          (or "out of energy" -> try again)
//
// Resources: Energy (wrong answers it can absorb) and Hints (limited). An EFFICIENT run uses the
// best method, no hints and makes no mistakes, and earns bonus points. Nothing is random and
// nothing can be bought.
// ---------------------------------------------------------------------------

const QUALITY = {
  best: { label: "Best method", cls: "best", effect: "+1 hint added to your toolkit" },
  ok: { label: "Valid, but longer", cls: "ok", effect: "No bonus, no penalty" },
  poor: { label: "Risky method", cls: "poor", effect: "−1 energy and a quick detour question" },
};

function Hud({ energy, hints }) {
  return (
    <div className="ms-hud" aria-label={`${energy} energy and ${hints} hints left`}>
      <span className="ms-energy" title="Energy: each wrong answer costs 1">
        {Array.from({ length: GAME_RULES.missionEnergy }).map((_, i) => (
          <span key={i} className={i < energy ? "pip on" : "pip"}>⚡</span>
        ))}
      </span>
      <span className="ms-hints" title="Hints left">💡 {hints}</span>
    </div>
  );
}

/** One question inside a mission. Local state resets whenever the parent gives it a new `key`. */
function QuestionStage({ q, mode, energy, hintsLeft, onUseHint, onWrong, onDone }) {
  const choices = useShuffled(q.choices);
  const [selected, setSelected] = useState(null);
  const [tried, setTried] = useState([]);
  const [result, setResult] = useState(null); // null | "correct" | "wrong"
  const [hintShown, setHintShown] = useState(false);
  const [firstTry, setFirstTry] = useState(true);

  const bonus = mode === "bonus";
  const revealed = result === "correct" || (bonus && result === "wrong");

  function check() {
    if (selected === null) return;
    if (selected === q.answer) {
      setResult("correct");
      return;
    }
    setResult("wrong");
    setFirstTry(false);
    setTried((t) => [...t, selected]);
    if (!bonus) onWrong(); // costs 1 energy; the parent ends the mission at 0
  }

  function useHint() {
    if (hintShown || hintsLeft <= 0) return;
    setHintShown(true);
    onUseHint();
  }

  return (
    <>
      <div className="quiz-body">
        <p className="quiz-topic">{bonus ? "Optional bonus objective" : mode === "detour" ? "Detour: quick concept check" : "Mission challenge"}</p>
        <p className="ex-prompt">{q.prompt}</p>
        {q.expr && <div className="plate">{q.expr}</div>}

        {!revealed && (
          <div className="hint-row">
            {hintShown ? (
              <p className="hint-text">💡 {q.hint}</p>
            ) : (
              <button className="hint-btn" onClick={useHint} disabled={hintsLeft <= 0}>
                💡 {hintsLeft > 0 ? `Use a hint (${hintsLeft} left)` : "No hints left"}
              </button>
            )}
          </div>
        )}

        <ChoiceList
          choices={choices}
          selected={selected}
          onSelect={(c) => {
            setSelected(c);
            if (result === "wrong") setResult(null);
          }}
          answer={q.answer}
          revealed={revealed}
          disabledChoices={revealed ? [] : tried}
        />

        {revealed && <Explain steps={q.explain} />}
      </div>

      <FooterBar
        result={result}
        title={
          result === "correct"
            ? firstTry
              ? "Spot on!"
              : "Got it!"
            : result === "wrong"
            ? bonus
              ? "Not this time"
              : "Not quite. −1 energy"
            : null
        }
        sub={
          result === "wrong" && !bonus
            ? `${energy} energy left. Think again, or use a hint.`
            : result === "wrong" && bonus
            ? "No penalty, the bonus is just extra."
            : null
        }
      >
        {revealed ? (
          <button className={`btn big ${result === "correct" ? "correct" : ""}`} onClick={() => onDone(result === "correct" && firstTry)}>
            CONTINUE
          </button>
        ) : (
          <button className="btn big" disabled={selected === null || result === "wrong"} onClick={check}>
            CHECK
          </button>
        )}
      </FooterBar>
    </>
  );
}

function MissionRun({ mission, level, award, onExit, onBack, onRestart }) {
  const [phase, setPhase] = useState("intro"); // intro | decision | decided | detour | main | bonusOffer | bonus | summary | failed
  const [energy, setEnergy] = useState(GAME_RULES.missionEnergy);
  const [hints, setHints] = useState(GAME_RULES.missionHints);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [pick, setPick] = useState(null); // the chosen decision option
  const [bonusCorrect, setBonusCorrect] = useState(false);
  const [failedQ, setFailedQ] = useState(null);
  const awarded = useRef(false);
  const failTimer = useRef(null);
  const { state, run, retry } = useAwardRunner(award);

  useEffect(() => () => clearTimeout(failTimer.current), []);

  const best = pick?.quality === "best";
  const efficient = best && hintsUsed === 0 && mistakes === 0;

  // progress bar: intro 0, decision 1, detour (optional) , main, bonus
  const steps = { intro: 0, decision: 1, decided: 1, detour: 2, main: 3, bonusOffer: 4, bonus: 4, summary: 5, failed: 3 };
  const progress = (steps[phase] / 5) * 100;

  function wrongAnswer(q) {
    setMistakes((m) => m + 1);
    const left = Math.max(0, energy - 1);
    setEnergy(left);
    if (left === 0) {
      setFailedQ(q);
      // let the red "wrong" state show for a moment before the fail screen
      failTimer.current = setTimeout(() => setPhase("failed"), 900);
    }
  }

  function chooseOption(option) {
    setPick(option);
    if (option.quality === "best") setHints((h) => h + 1);
    if (option.quality === "poor") {
      setMistakes((m) => m + 1);
      setEnergy((e) => Math.max(1, e - 1)); // a poor plan can cost energy but never ends the mission by itself
    }
    setPhase("decided");
  }

  function useHint() {
    setHints((h) => Math.max(0, h - 1));
    setHintsUsed((n) => n + 1);
  }

  // Rewards, once, on the summary screen.
  useEffect(() => {
    if (phase !== "summary" || awarded.current) return;
    awarded.current = true;
    const batch = [{ kind: "mission", ref: mission.id }];
    if (efficient) batch.push({ kind: "mission_efficient", ref: mission.id, detail: { efficient: true } });
    if (bonusCorrect) batch.push({ kind: "mission_bonus", ref: mission.id });
    run(batch);
  }, [phase, efficient, bonusCorrect, mission.id, run]);

  const shell = (children) => (
    <LessonShell progress={progress} onExit={onExit} exitLabel="Leave mission" aside={phase === "intro" ? null : <Hud energy={energy} hints={hints} />}>
      {children}
    </LessonShell>
  );

  /* ---------- screens ---------- */

  if (phase === "failed") {
    return (
      <div className="center-screen">
        <div className="end-card ms-card">
          <Pieter size={140} mood="oops" />
          <h1 className="end-title bad">Out of energy!</h1>
          <p className="end-text">The mission isn&apos;t lost. Here is how to solve that challenge, then try again with a fresh plan.</p>
          {failedQ && <Explain steps={failedQ.explain} title={`Solution: ${failedQ.prompt}`} />}
          <div className="end-actions">
            <button className="btn big" onClick={onRestart}>TRY THE MISSION AGAIN</button>
            <button className="btn ghost big" onClick={onBack}>BACK TO LEVEL</button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "summary") {
    return (
      <div className="center-screen">
        <div className="end-card ms-card">
          <Pieter size={150} mood="happy" />
          <h1 className="end-title">Mission complete! 🧭</h1>
          <p className="end-text"><b>{mission.title}</b>. Thingaling and Tenta made it through.</p>

          <ul className="ms-summary">
            <li className={best ? "yes" : "no"}>{best ? "✓" : "–"} Best method chosen</li>
            <li className={hintsUsed === 0 ? "yes" : "no"}>{hintsUsed === 0 ? "✓" : "–"} No hints used</li>
            <li className={mistakes === 0 ? "yes" : "no"}>{mistakes === 0 ? "✓" : "–"} No mistakes</li>
            <li className={bonusCorrect ? "yes" : "no"}>{bonusCorrect ? "✓" : "–"} Bonus objective</li>
          </ul>
          {efficient && <p className="ms-badge">⭐ Efficient run</p>}

          <div className="reward-row" aria-live="polite">
            {state.status === "saving" && <span className="reward-chip">Saving…</span>}
            {state.status === "done" &&
              (state.xp || state.points ? (
                <RewardChips xp={state.xp} points={state.points} />
              ) : (
                <span className="reward-chip">Already earned: no extra rewards this time</span>
              ))}
          </div>
          <SaveNotice error={state.error} onRetry={retry} busy={state.status === "saving"} />
          <div className="end-actions">
            <button className="btn big" onClick={onBack}>BACK TO LEVEL</button>
            {!efficient && <button className="btn ghost big" onClick={onRestart}>REPLAY FOR AN EFFICIENT RUN</button>}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "intro") {
    return shell(
      <>
        <div className="quiz-body">
          <p className="quiz-topic">Strategy mission · Level {level.number}</p>
          <PieterSays size={96}>
            <b>{mission.title}</b>
            <br />
            {mission.scene}
          </PieterSays>
          <div className="ms-rules">
            <p><b>Objective:</b> {mission.objective}</p>
            <ul>
              <li>⚡ <b>Energy:</b> you start with {GAME_RULES.missionEnergy}. Each wrong answer costs 1, and at 0 the mission ends (you can retry).</li>
              <li>💡 <b>Hints:</b> you start with {GAME_RULES.missionHints}. Thinking first earns you more points.</li>
              <li>🧭 <b>Your plan matters:</b> the best method gives an extra hint, a risky one costs energy.</li>
              <li>⭐ <b>Efficient run:</b> best method, no hints, no mistakes for bonus points.</li>
            </ul>
          </div>
        </div>
        <FooterBar>
          <button className="btn big" onClick={() => setPhase("decision")}>BEGIN MISSION</button>
        </FooterBar>
      </>
    );
  }

  if (phase === "decision") {
    return shell(
      <div className="quiz-body">
        <p className="quiz-topic">Step 1 · Choose your strategy</p>
        <PieterSays size={88}>
          <b>{mission.decision.prompt}</b>
        </PieterSays>
        <div className="choices">
          {mission.decision.options.map((o) => (
            <button key={o.label} className="choice" onClick={() => chooseOption(o)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (phase === "decided") {
    const meta = QUALITY[pick.quality];
    const next = pick.quality === "poor" ? "detour" : "main";
    return shell(
      <>
        <div className="quiz-body">
          <p className="quiz-topic">Step 1 · Your strategy</p>
          <div className={`ms-decision ${meta.cls}`}>
            <span className="ms-quality">{meta.label}</span>
            <p className="ms-pick">“{pick.label}”</p>
            <p>{pick.feedback}</p>
            <p className="ms-effect">{meta.effect}</p>
          </div>
        </div>
        <FooterBar>
          <button className="btn big" onClick={() => setPhase(next)}>CONTINUE</button>
        </FooterBar>
      </>
    );
  }

  if (phase === "detour" || phase === "main") {
    const q = phase === "detour" ? mission.detour : mission.main;
    return shell(
      <QuestionStage
        key={phase}
        q={q}
        mode={phase}
        energy={energy}
        hintsLeft={hints}
        onUseHint={useHint}
        onWrong={() => wrongAnswer(q)}
        onDone={() => setPhase(phase === "detour" ? "main" : "bonusOffer")}
      />
    );
  }

  if (phase === "bonusOffer") {
    return shell(
      <>
        <div className="quiz-body">
          <p className="quiz-topic">Main objective complete</p>
          <PieterSays size={88} mood="happy">
            <b>The way is clear! 🎉</b>
            <br />
            There&apos;s an optional bonus objective. It can&apos;t cost you energy. Want to try it for extra points?
          </PieterSays>
        </div>
        <FooterBar>
          <button className="link-btn" onClick={() => setPhase("summary")}>Skip the bonus</button>
          <button className="btn big" onClick={() => setPhase("bonus")}>TRY THE BONUS</button>
        </FooterBar>
      </>
    );
  }

  // bonus
  return shell(
    <QuestionStage
      key="bonus"
      q={mission.bonus}
      mode="bonus"
      energy={energy}
      hintsLeft={hints}
      onUseHint={useHint}
      onWrong={() => {}}
      onDone={(correct) => {
        setBonusCorrect(correct);
        setPhase("summary");
      }}
    />
  );
}

export default function Mission(props) {
  const [attempt, setAttempt] = useState(0);
  return <MissionRun key={attempt} {...props} onRestart={() => setAttempt((a) => a + 1)} />;
}
