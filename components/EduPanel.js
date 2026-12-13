"use client";
import { useState } from "react";
import { WALI_LESSONS, ADAB_ZIARAH, ROAD_SAFETY, answerQuiz, eduScore } from "@/lib/edu-values.mjs";

// Nine lessons from the Walisongo, each with a value to practise and a one-question quiz.
export function WaliLesson({ lesson, progress, onAnswer }) {
  const [picked, setPicked] = useState(null);
  const solved = progress?.answered?.[lesson.id] !== undefined;
  const correct = picked !== null && picked === lesson.quiz.answer;
  return (
    <article className={"edu-card" + (solved ? " solved" : "")}>
      <header><span className="edu-star" aria-label={solved ? "Selesai" : "Belum"}>{solved ? "★" : "☆"}</span><div><h3>{lesson.wali}</h3><p className="edu-value">Nilai: {lesson.value}</p></div></header>
      <p>{lesson.story}</p>
      <p className="edu-practice"><b>Amalkan:</b> {lesson.practice}</p>
      <div className="edu-quiz">
        <p><b>Kuis:</b> {lesson.quiz.q}</p>
        <div className="edu-options">
          {lesson.quiz.options.map((option, i) => (
            <button key={option} type="button" disabled={solved}
              className={(solved && i === lesson.quiz.answer) || (picked === i && correct) ? "right" : picked === i ? "wrong" : ""}
              onClick={() => { setPicked(i); onAnswer?.(lesson.id, i); }}>{option}</button>
          ))}
        </div>
        {picked !== null && !solved && <p className={correct ? "edu-feedback ok" : "edu-feedback"}>{correct ? "Benar! Bintang didapat." : "Belum tepat. Baca kisahnya sekali lagi, lalu coba lagi."}</p>}
      </div>
    </article>
  );
}

export default function EduPanel({ progress, onProgress }) {
  const [tab, setTab] = useState("wali");
  const score = eduScore(progress);
  function answer(id, choice) { const result = answerQuiz(progress, id, choice); if (result.correct) onProgress(result.progress); }
  return (
    <div className="edu-panel">
      <div className="edu-score"><b>{"★".repeat(score.done)}{"☆".repeat(score.total - score.done)}</b><span>{score.done}/{score.total} pelajaran wali selesai</span></div>
      <div className="edu-tabs" role="tablist">
        {[["wali", "Teladan Walisongo"], ["adab", "Adab ziarah"], ["aman", "Aman berkendara"]].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === "wali" && <div className="edu-list">{WALI_LESSONS.map((lesson) => <WaliLesson key={lesson.id} lesson={lesson} progress={progress} onAnswer={answer} />)}</div>}
      {tab === "adab" && <ol className="edu-points">{ADAB_ZIARAH.map((t) => <li key={t}>{t}</li>)}</ol>}
      {tab === "aman" && <ol className="edu-points">{ROAD_SAFETY.map((t) => <li key={t}>{t}</li>)}</ol>}
      <p className="small muted">Kisah mengikuti riwayat yang umum diajarkan. Beberapa karya seni disebut “dikaitkan” karena berasal dari tradisi lisan.</p>
    </div>
  );
}
