"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import Image from "@/components/media/EditorialImage";
import { accountJson } from "@/lib/accountApi";
import type { QuizSummary } from "@/types/quiz";
import { openToAllFirst, percent, quizDate, quizLength } from "./format";
import { GlassWindow } from "./glass";
import { QuizDialog } from "./QuizDialog";
import styles from "./quiz.module.css";

const Art = ({ quiz }: { quiz: QuizSummary }) => (quiz.cover ? <Image alt="" fill sizes="(max-width: 767px) 100vw, 24rem" src={quiz.cover} /> : <GlassWindow seed={quiz.slug} />);

function action(quiz: QuizSummary) {
  const { viewer } = quiz;
  if (viewer.giftWaiting) return "Choose your gift";
  if (viewer.inProgress) return "Carry on";
  if (viewer.blockedBy === "attempts_used") return "See your score";
  return viewer.attemptsUsed ? "Play again" : "Play";
}

export function QuizHub({ initial }: { initial: QuizSummary[] | null }) {
  const [quizzes, setQuizzes] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState<{ slug: string; attempt?: string } | null>(null);
  const { state, user } = useAccountAuth();

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setQuizzes((await accountJson<{ data: QuizSummary[] }>("/quizzes", { cache: "no-store" })).data);
    } catch {
      setFailed(true);
    }
  }, []);

  // The page is shared by everyone. This adds the visitor's own scores and tries.
  useEffect(() => { if (state !== "loading") void load(); }, [load, state, user?.id]);

  // A link such as /youth?quiz=david opens that quiz.
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("quiz");
    if (slug) setPlaying({ slug });
  }, []);

  const open = (quiz: QuizSummary) => {
    setPlaying({ slug: quiz.slug, attempt: quiz.viewer.giftWaiting ?? undefined });
    window.history.replaceState(null, "", `?quiz=${encodeURIComponent(quiz.slug)}`);
  };
  const close = () => {
    setPlaying(null);
    window.history.replaceState(null, "", window.location.pathname);
    void load();
  };

  const at = (stage: QuizSummary["stage"]) => openToAllFirst((quizzes ?? []).filter((quiz) => quiz.stage === stage));
  const [ready, soon, finished] = [at("open"), at("upcoming"), at("closed")];
  const lead = ready[0] ?? soon[0];
  const chosen = quizzes?.find((quiz) => quiz.slug === playing?.slug);

  return (
    <>
      <section className={styles.hero}>
        <div className={`content-width ${styles.heroInner}`}>
          <div className={styles.heroText}>
            <h1>Students &amp; Youth Hub</h1>
            <p>Read the passage, answer before the flame runs out, and see how much of the Bible you know.</p>
            {ready[0] ? (
              <>
                <p className={styles.heroNote}><strong>{ready[0].title}</strong> is open now. {quizLength(ready[0])}.</p>
                <div className={styles.actions}><button className={styles.main} onClick={() => open(ready[0])} type="button">{action(ready[0]) === "Play" ? "Play the quiz" : action(ready[0])}</button></div>
              </>
            ) : soon[0]?.opensAt ? <p className={styles.heroNote}><strong>{soon[0].title}</strong> opens on {quizDate(soon[0].opensAt)}.</p> : null}
          </div>
          <div className={styles.arch}>{lead?.cover ? <Image alt="" fill priority sizes="(max-width: 767px) 21rem, 27rem" src={lead.cover} /> : <GlassWindow seed={lead?.slug ?? "students-and-youth"} />}</div>
        </div>
      </section>

      <div className="content-width" style={{ paddingBottom: "5rem" }}>
        {failed && !quizzes ? <p className="notice" role="alert" style={{ marginTop: "2.5rem" }}>We could not load the quizzes. <button className="inline-link" onClick={() => void load()} type="button">Try again</button></p> : null}
        {quizzes && !quizzes.length ? <section className={styles.section}><h2>The first quiz is coming soon</h2><p>Create a free account now and you will be ready to play when it opens.</p></section> : null}

        {ready.length ? (
          <section className={styles.section}>
            <h2>Play now</h2>
            <ul className={styles.cards}>
              {ready.map((quiz) => (
                <li key={quiz.id}>
                  <article className={styles.card}>
                    <div className={styles.art}><Art quiz={quiz} /></div>
                    <div className={styles.cardBody}>
                      <h3>{quiz.title}</h3>
                      <p>{[quizLength(quiz), quiz.ageGroup].filter(Boolean).join(". ")}.</p>
                      {quiz.scriptureReference ? <p>Read {quiz.scriptureReference}</p> : null}
                      {quiz.hasPrizes ? <p className={styles.win}>Score {quiz.passPercentage}% to win a gift</p> : null}
                      {quiz.requiresMembership ? <p>For members</p> : null}
                      {quiz.viewer.best ? <p>Your best score: <strong>{quiz.viewer.best.correct}/{quiz.viewer.best.total}, {percent(quiz.viewer.best.percentage)}</strong></p> : null}
                      {quiz.closesAt ? <p>Open until {quizDate(quiz.closesAt)}</p> : null}
                      <div className={styles.cardFoot}><button aria-label={`${action(quiz)}: ${quiz.title}`} className="button" onClick={() => open(quiz)} type="button">{action(quiz)}</button></div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className={styles.section}>
          <h2>How it works</h2>
          <ol className={styles.steps}>
            <li><strong>Sign up for free</strong>Use a phone number or an email address.</li>
            <li><strong>Read the passage</strong>Each quiz tells you which part of the Bible to read first.</li>
            <li><strong>Beat the flame</strong>Every question has its own countdown. You see your score at the end.</li>
            <li><strong>Choose a gift</strong>Reach the winning score in a quiz with prizes and open Gift A, B or C.</li>
          </ol>
          <p style={{ marginTop: "1.5rem" }}>{state === "authenticated" ? <Link className="text-link" href="/account/quizzes">See your scores and gifts</Link> : "Under 18? Ask a parent or guardian before you sign up, and use their phone number for prizes."}</p>
        </section>

        {[{ heading: "Opening soon", list: soon }, { heading: "Finished", list: finished }].map(({ heading, list }) => list.length ? (
          <section className={styles.section} key={heading}>
            <h2>{heading}</h2>
            <ul className={styles.cards}>
              {list.map((quiz) => (
                <li key={quiz.id}>
                  <article className={styles.card} data-quiet>
                    <div className={styles.art}><Art quiz={quiz} /></div>
                    <div className={styles.cardBody}>
                      <h3>{quiz.title}</h3>
                      {quiz.stage === "upcoming" && quiz.opensAt ? <p>Opens {quizDate(quiz.opensAt)}</p> : null}
                      {quiz.scriptureReference ? <p>{quiz.stage === "upcoming" ? "Start reading" : "From"} {quiz.scriptureReference}</p> : null}
                      {quiz.viewer.best ? <p>Your best score: <strong>{quiz.viewer.best.correct}/{quiz.viewer.best.total}</strong></p> : null}
                      {quiz.viewer.giftWaiting ? <div className={styles.cardFoot}><button className="button" onClick={() => open(quiz)} type="button">Choose your gift</button></div> : null}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>
        ) : null)}
      </div>
      {playing ? <QuizDialog attemptId={playing.attempt} initial={chosen} key={playing.slug} onChange={() => void load()} onClose={close} slug={playing.slug} title={chosen?.title ?? "Bible quiz"} /> : null}
    </>
  );
}
