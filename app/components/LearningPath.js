"use client";

import { TopicIcon } from "../icons";
import { PieterSays } from "../pieter";
import { ACTIVITIES } from "../progression/levels";
import { passMark } from "../progression/config";
import { videosForLevel } from "../progression/videos";

/* ========================================================================
   HOME: "Your learning path" (sits between Pieter's greeting and free practice)
   ======================================================================== */

const STATUS_TEXT = {
  locked: "Locked",
  active: "In progress",
  assessment: "Assessment ready",
  completed: "Completed",
};

function StatusNode({ status, number }) {
  return (
    <span className={`lvl-node ${status}`} aria-hidden="true">
      {status === "completed" ? "✓" : status === "locked" ? "🔒" : number}
    </span>
  );
}

export function PathSection({ statuses, next, profile, signedIn, onOpenLevel, onContinue, loading }) {
  const passed = statuses.filter((s) => s.status === "completed").length;
  const total = statuses.length;

  return (
    <section className="path" aria-labelledby="path-title">
      <div className="path-head">
        <div className="level-badge" title="Your level goes up each time you pass a level-up assessment">
          <span>LEVEL</span>
          <b>{profile.level}</b>
        </div>
        <div className="path-head-main">
          <h2 id="path-title">Your learning path</h2>
          <div className="progress thin" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={passed} aria-label="Levels passed">
            <div className="progress-fill" style={{ width: `${(passed / total) * 100}%` }} />
          </div>
          <p className="path-stats">
            {passed} of {total} levels passed
            <span aria-hidden="true"> · </span>
            <span title="XP ranks you in the league">⚡ {profile.xp} XP</span>
            <span aria-hidden="true"> · </span>
            <span title="Points reward great challenge performance">🪙 {profile.points ?? 0} points</span>
          </p>
        </div>
      </div>

      {!signedIn && (
        <p className="path-guest">
          Playing as a guest: your path is saved on this device. Log in to keep it in the cloud and join the league.
        </p>
      )}

      {loading ? (
        <div className="up-next skeleton" aria-busy="true">Loading your progress…</div>
      ) : next ? (
        <button className="up-next" onClick={onContinue}>
          <span className="up-next-tag">UP NEXT</span>
          <span className="up-next-text">
            <b>{next.label}</b>
            <small>
              Level {next.level.number} · {next.level.title}
            </small>
          </span>
          <span className="up-next-go">GO</span>
        </button>
      ) : (
        <div className="up-next done">
          <span className="up-next-tag">🏆 DONE</span>
          <span className="up-next-text">
            <b>You finished every level!</b>
            <small>Keep practising below, or climb the league.</small>
          </span>
        </div>
      )}

      <ol className="lvl-list">
        {statuses.map(({ level, progress, status }) => (
          <li key={level.id}>
            <button
              className={`lvl-card ${status} ${next?.level.id === level.id ? "current" : ""}`}
              onClick={() => onOpenLevel(level.id)}
              disabled={status === "locked"}
              aria-label={`Level ${level.number}: ${level.title}. ${STATUS_TEXT[status]}`}
            >
              <StatusNode status={status} number={level.number} />
              <span className="lvl-icon">
                <TopicIcon kind={level.topicKey} />
              </span>
              <span className="lvl-main">
                <span className="lvl-title">{level.title}</span>
                <span className="lvl-sub">
                  {status === "locked"
                    ? `Pass the Level ${level.number - 1} assessment to unlock`
                    : `${level.place} · ${STATUS_TEXT[status]}`}
                </span>
                {status !== "locked" && (
                  <span className="lvl-steps" aria-hidden="true">
                    {ACTIVITIES.filter((a) => a.required).map((a) => (
                      <span key={a.id} className={`lvl-step ${progress.done[a.id] ? "done" : ""}`} title={a.label}>
                        {progress.done[a.id] ? "✓" : a.icon} {a.short}
                      </span>
                    ))}
                    <span className={`lvl-step ${progress.passed ? "done" : ""}`} title="Level-up assessment">
                      {progress.passed ? "✓" : "🏁"} Assessment
                    </span>
                  </span>
                )}
              </span>
              <span className="lvl-bar" aria-hidden="true">
                <span style={{ width: `${progress.fraction * 100}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ========================================================================
   LEVEL HUB: every activity of one level
   ======================================================================== */

function ActivityRow({ icon, title, desc, reward, status, cta, onClick, optional }) {
  return (
    <li className={`act-row ${status}`}>
      <span className="act-icon" aria-hidden="true">{status === "done" ? "✓" : status === "locked" ? "🔒" : icon}</span>
      <span className="act-main">
        <span className="act-title">
          {title}
          {optional && <em className="opt-tag">BONUS</em>}
        </span>
        <span className="act-desc">{desc}</span>
        {reward && <span className="act-reward">{reward}</span>}
      </span>
      <button className={`btn ${status === "done" ? "ghost" : ""}`} onClick={onClick} disabled={status === "locked"}>
        {cta}
      </button>
    </li>
  );
}

export function LevelHub({ item, config, signedIn, onBack, onStart }) {
  const { level, progress, status } = item;
  const videos = videosForLevel(level.id);
  const needed = progress.requiredTotal - progress.requiredDone;
  const mark = passMark(config);

  const state = (id) => (progress.done[id] ? "done" : "todo");

  return (
    <section className="hub">
      <button className="back-link" onClick={onBack}>← All levels</button>

      <PieterSays size={96} className="hub-pieter" mood={status === "completed" ? "happy" : null}>
        <b>
          Level {level.number}: {level.title}
        </b>
        <br />
        {status === "completed"
          ? "You passed this level! Replay anything to sharpen your skills."
          : status === "assessment"
          ? "You've done the groundwork. Ready for the level-up assessment?"
          : `Welcome to ${level.place}! ${level.blurb} Start with the worked example.`}
      </PieterSays>

      <div className="hub-progress">
        <div className="progress thin" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
          <div className="progress-fill" style={{ width: `${progress.fraction * 100}%` }} />
        </div>
        <span>
          {progress.passed ? "Level complete" : `${progress.requiredDone} of ${progress.requiredTotal} steps done`}
        </span>
      </div>

      <ul className="act-list">
        <ActivityRow
          icon="📘"
          title="Worked example"
          desc="See how a problem is solved step by step, why each step works, and a common mistake. Then try a similar one yourself."
          reward={`+${config.xp.example} XP`}
          status={state("example")}
          cta={progress.done.example ? "REVIEW" : "START"}
          onClick={() => onStart("example")}
        />
        <ActivityRow
          icon="✏️"
          title="Practice round"
          desc="A round on this topic mixing Google Sheet questions with freshly generated ones. You have 3 hearts."
          reward={`+${config.xp.practice_correct} XP per correct answer, +${config.xp.practice_heart} per heart left`}
          status={state("practice")}
          cta={progress.done.practice ? "PLAY AGAIN" : "START"}
          onClick={() => onStart("practice")}
        />
        <ActivityRow
          icon="🧭"
          title="Strategy mission"
          desc="Choose the best method, plan your route and use limited hints wisely to help Thingaling and Tenta."
          reward={`+${config.xp.mission} XP · +${config.points.mission_efficient} pts for an efficient run · +${config.points.mission_bonus} pts bonus objective`}
          status={state("mission")}
          cta={progress.done.mission ? "REPLAY" : "START"}
          onClick={() => onStart("mission")}
        />
        {videos.length > 0 && (
          <ActivityRow
            icon="🎬"
            title={videos.length === 1 ? `Story: ${videos[0].title}` : "Story videos"}
            desc="A short “In this town…” story with a maths challenge hidden inside."
            reward={`+${config.xp.video} XP · +${config.points.video_first_try} pts for a first-try answer`}
            status={state("story")}
            cta={progress.done.story ? "WATCH AGAIN" : "WATCH"}
            onClick={() => onStart("story", videos[0].id)}
            optional
          />
        )}
        <ActivityRow
          icon="🏁"
          title="Level-up assessment"
          desc={
            progress.passed
              ? "Passed! You can retake it any time for practice (no extra rewards)."
              : progress.readyForAssessment
              ? `${config.assessment_questions} questions. Get at least ${mark} right (${config.assessment_pass_percent}%) to unlock the next level.`
              : `Finish the ${needed} remaining required ${needed === 1 ? "step" : "steps"} above to unlock this.`
          }
          reward={`+${config.xp.assessment_pass} XP (+${config.points.assessment_perfect} pts for a perfect score)`}
          status={progress.passed ? "done" : progress.readyForAssessment ? "todo" : "locked"}
          cta={progress.passed ? "RETAKE" : "TAKE IT"}
          onClick={() => onStart("assessment")}
        />
      </ul>

      {!signedIn && (
        <p className="path-guest">Rewards earned as a guest stay on this device. Log in to save them and rank in the league.</p>
      )}
    </section>
  );
}
