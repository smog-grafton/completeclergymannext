"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import styles from "@/components/account/account.module.css";
import { accountJson } from "@/lib/accountApi";
import type { QuizActivityItem } from "@/types/quiz";
import { awardStatus, percent, shortDate } from "./format";
import { QuizDialog } from "./QuizDialog";

export function QuizActivity() {
  const [items, setItems] = useState<QuizActivityItem[]>();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<QuizActivityItem | null>(null);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      setItems((await accountJson<{ data: QuizActivityItem[] }>("/account/quizzes", { cache: "no-store" })).data);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (failed && !items) return <p className="notice" role="alert">We could not load your quizzes. <button className="inline-link" onClick={() => void load()} type="button">Try again</button></p>;
  if (!items) return <p role="status">Loading your quizzes…</p>;
  if (!items.length) return <div className={styles.empty}><h2>You have not played a quiz yet</h2><p>Your scores and gifts will be kept here.</p><Link className="button" href="/youth">Go to the Youth Hub</Link></div>;

  const finished = items.filter((item) => item.completedAt);
  const best = Math.max(0, ...finished.map((item) => item.percentage ?? 0));
  const gifts = items.filter((item) => item.award && item.award.status !== "declined").length;
  return (
    <>
      {finished.length ? (
        <dl className={styles.totals}>
          <div><dt>Quizzes finished</dt><dd>{finished.length}</dd></div>
          <div><dt>Best score</dt><dd>{percent(best)}</dd></div>
          <div><dt>Gifts won</dt><dd>{gifts}</dd></div>
        </dl>
      ) : null}
      <ul className={styles.records}>
        {items.map((item) => (
          <li key={item.id}>
            <div>
              <h2>{item.quiz?.title ?? "Bible quiz"}</h2>
              <p>{item.completedAt ? <><strong>{item.correct}/{item.total}, {percent(item.percentage ?? 0)}</strong> on {shortDate(item.completedAt)}</> : `Started ${shortDate(item.startedAt)}, not finished`}</p>
              {item.award ? <p>{item.award.reward ? <><strong>{item.award.reward.name}.</strong> {awardStatus(item.award)}</> : "You won a gift. Choose which one to open."}</p> : null}
            </div>
            <button className={item.award?.status === "choosing" || !item.completedAt ? "button" : "button--secondary"} onClick={() => setOpen(item)} type="button">{item.award?.status === "choosing" ? "Choose your gift" : item.completedAt ? "See result" : "Carry on"}</button>
          </li>
        ))}
      </ul>
      {open?.quiz ? <QuizDialog attemptId={open.completedAt ? open.id : undefined} onClose={() => { setOpen(null); void load(); }} slug={open.quiz.slug} title={open.quiz.title} /> : null}
    </>
  );
}
