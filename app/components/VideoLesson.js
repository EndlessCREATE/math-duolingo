"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHARACTERS } from "../progression/videos";
import { buildTimeline, cueIndexAt, wordsShown } from "../progression/videoTimeline";
import { ChoiceList, Explain, FooterBar, LessonShell, RewardChips, SaveNotice, useAwardRunner, useShuffled } from "./ui";

// ---------------------------------------------------------------------------
// STORY VIDEO LESSON
//
//   watch  ->  the story plays and PAUSES at the challenge  ->  the student answers
//          ->  the solution is revealed and explained       ->  the ending plays (with the twist)
//
// * If the entry in videos.js has a `src`, a real <video> plays (captions follow its clock).
// * Otherwise the "storyboard" plays: the same script with the three recurring characters and
//   word-by-word captions on an estimated timeline. It is labelled clearly as a placeholder:
//   there is no video-generation system in this project, so no 3D render is pretended.
// ---------------------------------------------------------------------------

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Cast({ speaker }) {
  return (
    <div className="vid-cast">
      {["hero", "sidekick", "villain"].map((id) => {
        const c = CHARACTERS[id];
        return (
          <div key={id} className={`vid-char ${speaker === id ? "speaking" : ""}`} style={{ "--char": c.color }}>
            <span className="vid-face" aria-hidden="true">{c.face}</span>
            <span className="vid-name">{c.name}</span>
          </div>
        );
      })}
    </div>
  );
}

function Captions({ cue, time, enabled }) {
  if (!enabled) return <div className="vid-captions off" aria-hidden="true" />;
  if (!cue) return <div className="vid-captions" aria-live="off"><span className="vid-who">In this town…</span></div>;
  const n = wordsShown(cue, time);
  return (
    <div className="vid-captions" aria-live="off">
      <span className="vid-who" style={{ color: CHARACTERS[cue.who]?.color }}>{CHARACTERS[cue.who]?.name}</span>
      <p>
        {cue.words.map((w, i) => (
          <span key={i} className={`vid-word ${i < n ? "on" : ""} ${i === n - 1 ? "now" : ""}`}>
            {w.w}{" "}
          </span>
        ))}
      </p>
    </div>
  );
}

export default function VideoLesson({ video, level, award, onExit, onBack }) {
  const timeline = useMemo(() => buildTimeline(video), [video]);
  const { cues, challengeAt, duration } = timeline;

  const [broken, setBroken] = useState(false); // real file failed to load -> storyboard
  const hasSrc = !!video.src && !broken;
  const videoRef = useRef(null);

  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [phase, setPhase] = useState("watch"); // watch | challenge | ending | done

  const [run, setRun] = useState(0); // incremented on rewatch -> reshuffles the choices
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null); // null | "correct" | "wrong"
  const { state: reward, run: saveReward, retry } = useAwardRunner(award);

  const choices = useShuffled(video.challenge.choices);

  /* ---- storyboard clock ---- */
  useEffect(() => {
    if (!playing || hasSrc) return;
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((t) => Math.min(duration, t + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, hasSrc, duration]);

  const pause = useCallback(() => {
    setPlaying(false);
    videoRef.current?.pause();
  }, []);
  const play = useCallback(() => {
    setStarted(true);
    setPlaying(true);
    videoRef.current?.play?.().catch(() => setPlaying(false));
  }, []);

  /* ---- pause for the challenge / finish the ending ---- */
  useEffect(() => {
    if (!playing) return;
    if (phase === "watch" && time >= challengeAt) {
      pause();
      setPhase("challenge");
    } else if (phase === "ending" && time >= duration - 0.02) {
      pause();
      setPhase("done");
    }
  }, [time, playing, phase, challengeAt, duration, pause]);

  function seek(t) {
    setTime(t);
    if (videoRef.current) videoRef.current.currentTime = t;
  }

  function skipToChallenge() {
    if (phase !== "watch") return;
    seek(challengeAt);
    pause();
    setStarted(true);
    setPhase("challenge");
  }

  function check() {
    if (selected === null) return;
    const right = selected === video.challenge.answer;
    setResult(right ? "correct" : "wrong");
    // XP only for a correct answer (understanding matters); points for getting it right in this viewing.
    if (right) saveReward([{ kind: "video", ref: video.id, detail: { first_try: true } }]);
  }

  function playEnding() {
    setPhase("ending");
    play();
  }

  function rewatch() {
    seek(0);
    setPhase("watch");
    setSelected(null);
    setResult(null);
    setRun((r) => r + 1);
    play();
  }

  /* ---- which caption is showing ---- */
  const preChallenge = phase === "watch" || phase === "challenge";
  const visible = preChallenge ? cues.filter((c) => c.start < challengeAt) : cues;
  const idx = cueIndexAt(visible, time);
  const cue = idx >= 0 ? visible[idx] : null;
  const speaker = playing && cue ? cue.who : null;

  const progress = duration > 0 ? (time / duration) * 100 : 0;
  const showChallenge = phase === "challenge" || result !== null;

  return (
    <LessonShell
      progress={progress}
      onExit={onExit}
      exitLabel="Leave story"
      aside={<span className="shell-count">{fmt(time)} / {fmt(duration)}</span>}
    >
      <div className="quiz-body">
        <p className="quiz-topic">Story · Level {level.number} · {level.title}</p>
        <h2 className="vid-title">{video.title}</h2>
        <p className="vid-desc">{video.description}</p>

        <div className={`vid-stage ${hasSrc ? "real" : "board"}`}>
          {hasSrc ? (
            <video
              key={video.src}
              ref={videoRef}
              className="vid-el"
              src={video.src}
              poster={video.poster || undefined}
              playsInline
              preload="metadata"
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              onEnded={() => {
                setPlaying(false);
                if (phase === "ending") setPhase("done");
              }}
              onError={() => setBroken(true)}
            />
          ) : (
            <>
              <div className="vid-sky" aria-hidden="true" />
              <Cast speaker={speaker} />
              <span className="vid-badge">STORYBOARD PREVIEW · 3D render not attached yet</span>
            </>
          )}

          {!playing && phase !== "done" && phase !== "challenge" && (
            <button className="vid-play" onClick={play} aria-label={started ? "Resume" : "Play the story"}>
              <span>▶</span>
              <small>{started ? "RESUME" : `WATCH · about ${Math.round(duration)}s`}</small>
            </button>
          )}
        </div>

        {broken && video.src && (
          <p className="notice" role="status">The video file couldn&apos;t be loaded, so the storyboard version is playing instead.</p>
        )}

        <div className="vid-controls">
          <button className="vid-btn" onClick={playing ? pause : play} disabled={phase === "challenge" || phase === "done"} aria-label={playing ? "Pause" : "Play"}>
            {playing ? "⏸" : "▶"}
          </button>
          <button className="vid-btn" onClick={rewatch} aria-label="Restart the story">↺</button>
          <button className={`vid-btn cc ${captionsOn ? "on" : ""}`} onClick={() => setCaptionsOn((c) => !c)} aria-pressed={captionsOn} aria-label="Toggle captions">CC</button>
          {phase === "watch" && (
            <button className="link-btn" onClick={skipToChallenge}>Skip to the challenge</button>
          )}
          {timeline.timing === "estimated" && <span className="vid-note" title="Captions are timed from the script, not from audio">estimated caption timing</span>}
        </div>

        <Captions cue={cue} time={time} enabled={captionsOn} />

        {showChallenge && (
          <div className="vid-challenge">
            <p className="quiz-topic">{result ? "Solution" : "Your turn: solve the problem from the story"}</p>
            <p className="ex-prompt">{video.challenge.question}</p>
            {video.challenge.expr && <div className="plate">{video.challenge.expr}</div>}
            <ChoiceList
              key={run}
              choices={choices}
              selected={selected}
              onSelect={setSelected}
              answer={video.challenge.answer}
              revealed={result !== null}
            />
            {result !== null && <Explain steps={video.challenge.explain} title="Why this is the answer" />}

            {result === "correct" && (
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
            {result === "wrong" && (
              <p className="ex-tip">No XP this time, because the solution was shown. Rewatch the story and answer again to earn it.</p>
            )}
          </div>
        )}

        {phase === "done" && (
          <div className="vid-done">
            <p><b>The end!</b> That twist leads straight into what comes next.</p>
            <div className="end-actions">
              <button className="btn big" onClick={onBack}>BACK TO LEVEL</button>
              <button className="btn ghost big" onClick={rewatch}>WATCH AGAIN</button>
            </div>
          </div>
        )}
      </div>

      {phase === "challenge" && (
        <FooterBar
          result={result}
          title={result === "correct" ? "That's right!" : result === "wrong" ? "Not quite" : null}
          sub={result === "wrong" ? "Read the solution above, then watch the ending." : null}
        >
          {result ? (
            <>
              {result === "wrong" && <button className="link-btn" onClick={rewatch}>Rewatch &amp; retry</button>}
              <button className={`btn big ${result}`} onClick={playEnding}>WATCH THE ENDING</button>
            </>
          ) : (
            <button className="btn big" disabled={selected === null} onClick={check}>CHECK</button>
          )}
        </FooterBar>
      )}
    </LessonShell>
  );
}
