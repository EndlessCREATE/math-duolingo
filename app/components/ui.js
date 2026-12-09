"use client";

// ---------------------------------------------------------------------------
// Small shared UI pieces for the learning screens. They deliberately reuse the existing quiz
// classes from globals.css (.quiz, .quiz-top, .choice, .quiz-footer, ...), so worked examples,
// missions, videos and assessments look exactly like the rest of OctoPi.
// ---------------------------------------------------------------------------

import { useCallback, useRef, useState } from "react";
import { shuf } from "../generators";

/** A shuffled copy of `items`, fixed for the lifetime of the component (remount to reshuffle). */
export function useShuffled(items) {
  const [copy] = useState(() => shuf(items));
  return copy;
}

/** Fresh id for one attempt / round. Used as the idempotency key, so retries never double-pay. */
export function newId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Runs a batch of reward calls ({ kind, ref, detail }) through the page's `award` function.
 *
 * - A call that already succeeded is never sent again, so pressing "Retry saving" after a
 *   network error only re-sends what failed, and the server's idempotent ledger makes even
 *   that safe.
 * - `state` = { status: "idle" | "saving" | "done" | "error", xp, points, error, results }
 *   where xp / points are the totals earned across the batch.
 */
export function useAwardRunner(award) {
  const [state, setState] = useState({ status: "idle", xp: 0, points: 0, error: "", results: [] });
  const calls = useRef([]);
  const done = useRef(new Map()); // `${kind}:${ref}` -> result

  const execute = useCallback(async () => {
    setState((s) => ({ ...s, status: "saving", error: "" }));
    for (const c of calls.current) {
      const key = `${c.kind}:${c.ref}`;
      if (done.current.has(key)) continue;
      const res = await award(c.kind, c.ref, c.detail ?? {});
      if (!res.ok) {
        const finished = [...done.current.values()];
        setState({
          status: "error",
          xp: finished.reduce((n, r) => n + (r.xp || 0), 0),
          points: finished.reduce((n, r) => n + (r.points || 0), 0),
          error: res.error,
          results: finished,
        });
        return null;
      }
      done.current.set(key, res);
    }
    const finished = calls.current.map((c) => done.current.get(`${c.kind}:${c.ref}`));
    setState({
      status: "done",
      xp: finished.reduce((n, r) => n + (r.xp || 0), 0),
      points: finished.reduce((n, r) => n + (r.points || 0), 0),
      error: "",
      results: finished,
    });
    return finished;
  }, [award]);

  const run = useCallback(
    (batch) => {
      calls.current = batch;
      return execute();
    },
    [execute]
  );
  const retry = useCallback(() => execute(), [execute]);

  return { state, run, retry };
}

/**
 * Multiple choice list.
 *   revealed  – show right (green) / wrong (red) states
 *   disabledChoices – choices that can't be picked again (e.g. an answer already tried)
 */
export function ChoiceList({ choices, selected, onSelect, answer, revealed = false, disabledChoices = [], locked = false }) {
  return (
    <div className="choices">
      {choices.map((choice) => {
        let state = "";
        if (revealed) {
          if (choice === answer) state = "correct";
          else if (choice === selected) state = "wrong";
        } else if (choice === selected) {
          state = "selected";
        } else if (disabledChoices.includes(choice)) {
          state = "wrong";
        }
        return (
          <button
            key={choice}
            type="button"
            className={`choice ${state}`}
            disabled={locked || revealed || disabledChoices.includes(choice)}
            onClick={() => onSelect(choice)}
          >
            {choice}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Same frame as the practice quiz: close button, progress bar and a slot on the right at the top.
 * Children are the screen's own `<div className="quiz-body">` and `<FooterBar>` (siblings), exactly
 * like the practice quiz is laid out.
 */
export function LessonShell({ progress = 0, onExit, exitLabel = "Leave", aside = null, children }) {
  return (
    <div className="quiz">
      <div className="quiz-top">
        <button className="close-btn" onClick={onExit} aria-label={exitLabel}>✕</button>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
        {aside}
      </div>
      {children}
    </div>
  );
}

/**
 * Bottom bar. `result` = "correct" | "wrong" | null colours it green / red exactly like the quiz.
 * `children` is the action button(s).
 */
export function FooterBar({ result = null, title = null, sub = null, children }) {
  return (
    <div className={`quiz-footer ${result ?? ""}`}>
      <div className="footer-inner">
        <div className="feedback">
          {result === "correct" && <span className="feedback-icon">✔</span>}
          {result === "wrong" && <span className="feedback-icon">✖</span>}
          {(title || sub) && (
            <div>
              {title && <div className="feedback-title">{title}</div>}
              {sub && <div className="feedback-sub">{sub}</div>}
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/** "How to solve it" block, numbered like the quiz's explanation. */
export function Explain({ steps, title = "How to solve it" }) {
  if (!steps?.length) return null;
  return (
    <div className="explain">
      <b>{title}</b>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  );
}

/** Reward chips: ⚡ XP and 🪙 points (hidden when zero). */
export function RewardChips({ xp = 0, points = 0 }) {
  if (!xp && !points) return null;
  return (
    <span className="reward-chips">
      {xp > 0 && <span className="reward-chip xp">⚡ +{xp} XP</span>}
      {points > 0 && <span className="reward-chip pts">🪙 +{points} pts</span>}
    </span>
  );
}

/** Banner for a failed save, with an optional retry that reuses the same reward key. */
export function SaveNotice({ error, onRetry, busy }) {
  if (!error) return null;
  return (
    <div className="notice error" role="alert">
      {error}
      {onRetry && (
        <>
          {" "}
          <button className="link-btn" onClick={onRetry} disabled={busy}>
            {busy ? "Retrying…" : "Retry saving"}
          </button>
        </>
      )}
    </div>
  );
}
