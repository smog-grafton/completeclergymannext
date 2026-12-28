"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import Image from "@/components/media/EditorialImage";
import { MembershipDialog } from "@/components/page/SubscriptionPlans";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { AccountApiError, accountJson } from "@/lib/accountApi";
import type { QuizAttempt, QuizAward, QuizResult, QuizReviewItem, QuizSummary } from "@/types/quiz";
import { awardStatus, percent, quizDate } from "./format";
import { GiftBox, GlassWindow, ScoreWindow } from "./glass";
import styles from "./quiz.module.css";

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const letters = "ABCDEFGH";
/** Nothing reached the server, or the server is struggling. Trying again is safe. */
const temporary = (reason: unknown) => reason instanceof AccountApiError && (!reason.status || reason.status >= 500 || reason.status === 429);

interface QuizDialogProps {
  slug: string;
  title: string;
  /** What the page already knows, shown while the latest details load. */
  initial?: QuizSummary;
  /** Opens a finished attempt, for example to choose a waiting gift. */
  attemptId?: string;
  onClose: () => void;
  /** Something was played or won. */
  onChange?: () => void;
}

/** The whole quiz in one window: rules, questions, score and gift. */
export function QuizDialog({ slug, title, initial, attemptId, onClose, onChange }: QuizDialogProps) {
  const [quiz, setQuiz] = useState(initial);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [joining, setJoining] = useState(false);
  const [problem, setProblem] = useState("");
  const { state, user } = useAccountAuth();
  const openAuth = useAuthDialog();
  const alive = useRef(true);
  const changed = useRef(onChange);
  changed.current = onChange;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const load = useCallback(async () => {
    try {
      const { data } = await accountJson<{ data: QuizSummary }>(`/quizzes/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (alive.current) setQuiz(data);
    } catch (reason) {
      if (alive.current) setProblem(reason instanceof AccountApiError && reason.status === 404 ? "This quiz is no longer available." : "We could not load this quiz. Check your connection and try again.");
    }
  }, [slug]);

  const openAttempt = useCallback(async (id: string) => {
    setProblem("");
    try {
      const { data } = await accountJson<{ data: QuizAttempt }>(`/quiz-attempts/${id}`, { cache: "no-store" });
      if (alive.current) setAttempt(data);
    } catch {
      if (alive.current) setProblem("We could not open your result. Check your connection and try again.");
    }
  }, []);

  useEffect(() => {
    if (state === "loading") return;
    if (attemptId) void openAttempt(attemptId);
    else void load();
  }, [attemptId, load, openAttempt, state, user?.id]);

  const start = useCallback(async () => {
    try {
      const { data } = await accountJson<{ data: QuizAttempt }>(`/quizzes/${encodeURIComponent(slug)}/attempts`, { method: "POST" });
      if (!alive.current) return;
      setAttempt(data);
      changed.current?.();
    } catch (reason) {
      if (!alive.current) return;
      setAttempt(null);
      setProblem(reason instanceof Error ? reason.message : "We could not start the quiz. Please try again.");
      void load();
    } finally {
      if (alive.current) setCount(null);
    }
  }, [load, slug]);

  // The server starts the clock when it hands over a question, so ask for it only after "1".
  useEffect(() => {
    if (count === null) return;
    if (count === 0) { void start(); return; }
    const timer = window.setTimeout(() => setCount(count - 1), 900);
    return () => window.clearTimeout(timer);
  }, [count, start]);

  const begin = () => { setProblem(""); setLeaving(false); setAttempt(null); setCount(3); };
  const update = useCallback((next: QuizAttempt) => {
    setAttempt(next);
    if (next.result) changed.current?.();
  }, []);
  const playing = Boolean(attempt?.question) || count !== null;
  const close = () => { if (playing && !leaving) setLeaving(true); else onClose(); };

  return (
    <Dialog bare onClose={close} open size="stage" title={title}>
      <div className={styles.stage}>
        <header className={styles.bar}>
          <p>{title}</p>
          <button aria-label="Close the quiz" onClick={close} type="button">
            <svg aria-hidden="true" height="20" viewBox="0 0 20 20" width="20"><path d="m3 3 14 14M17 3 3 17" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
          </button>
        </header>
        {leaving && playing ? (
          <div className={styles.leaving} role="alert">
            <p><strong>Leave the quiz?</strong> The clock keeps running while you are away, and questions that run out of time are marked wrong.</p>
            <div><button className={styles.main} onClick={() => setLeaving(false)} type="button">Keep playing</button><button className={styles.plain} onClick={onClose} type="button">Leave</button></div>
          </div>
        ) : null}
        {count !== null ? (
          <div aria-live="assertive" className={styles.count}><p>Get ready</p><strong key={count}>{count || "Go"}</strong></div>
        ) : attempt?.question ? (
          <Questions attempt={attempt} onLost={(message) => { setAttempt(null); setProblem(message); void load(); }} onUpdate={update} />
        ) : attempt?.result ? (
          <Finish attempt={attempt} key={attempt.id} onAgain={begin} onAward={(award) => { setAttempt({ ...attempt, result: { ...attempt.result!, award } }); changed.current?.(); }} onClose={onClose} phone={user?.phone} result={attempt.result} />
        ) : quiz && !attemptId ? (
          <Intro
            onGift={(id) => void openAttempt(id)}
            onJoin={() => setJoining(true)}
            onSignIn={() => openAuth({ mode: "register", reason: "Your free account saves your score and any prize you win." })}
            onStart={begin}
            problem={problem}
            quiz={quiz}
            signedOut={state === "unauthenticated"}
          />
        ) : (
          <div className={styles.centre} role="status">
            <p>{problem || "Opening the quiz…"}</p>
            {problem ? <button className={styles.main} onClick={() => { setProblem(""); void (attemptId ? openAttempt(attemptId) : load()); }} type="button">Try again</button> : null}
          </div>
        )}
      </div>
      <MembershipDialog onActive={() => void load()} onClose={() => setJoining(false)} open={joining} reason="This quiz is for members. Join now and you can play straight away." />
    </Dialog>
  );
}

function Intro({ quiz, problem, signedOut, onStart, onSignIn, onJoin, onGift }: { quiz: QuizSummary; problem: string; signedOut: boolean; onStart: () => void; onSignIn: () => void; onJoin: () => void; onGift: (attempt: string) => void }) {
  const { viewer } = quiz;
  const left = quiz.attemptsAllowed === null ? null : Math.max(0, quiz.attemptsAllowed - viewer.attemptsUsed);
  const blocked = viewer.blockedBy;
  const message = blocked === "upcoming" && quiz.opensAt ? `This quiz opens on ${quizDate(quiz.opensAt)}.`
    : blocked === "closed" ? "This quiz has finished."
    : blocked === "attempts_used" ? "You have used all your tries for this quiz."
    : blocked === "unavailable" ? "This quiz is not ready yet."
    : "";
  return (
    <div className={styles.intro}>
      <div className={styles.introArt}>{quiz.cover ? <Image alt="" fill sizes="(max-width: 720px) 100vw, 28rem" src={quiz.cover} /> : <GlassWindow seed={quiz.slug} />}</div>
      <div className={styles.introText}>
        <h3>{quiz.title}</h3>
        {quiz.summary ? <p>{quiz.summary}</p> : null}
        {quiz.scriptureReference ? <p className={styles.reading}>Read first: <strong>{quiz.scriptureReference}</strong></p> : null}
        <ul className={styles.rules}>
          <li>{quiz.questionCount} {quiz.questionCount === 1 ? "question" : "questions"}, {quiz.secondsPerQuestion} seconds for each one.</li>
          <li>Your first answer counts. You cannot go back.</li>
          <li>{quiz.hasPrizes ? `Score ${quiz.passPercentage}% or more to choose a gift.` : `Score ${quiz.passPercentage}% or more to pass.`}</li>
          <li>{quiz.attemptsAllowed === null ? "Play as many times as you like." : quiz.attemptsAllowed === 1 ? "You can play once, so take your time to prepare." : viewer.attemptsUsed ? `You have ${left} of ${quiz.attemptsAllowed} tries left.` : `You can play ${quiz.attemptsAllowed} times.`}</li>
        </ul>
        {quiz.prizes.length ? <p className={styles.prizes}>You could win: {quiz.prizes.join(", ")}.</p> : null}
        {viewer.best ? <p>Your best score so far: <strong>{viewer.best.correct}/{viewer.best.total}, {percent(viewer.best.percentage)}</strong></p> : null}
        {problem ? <p className={styles.problem} role="alert">{problem}</p> : null}
        {message ? <p className={styles.reading}>{message}</p> : null}
        <div className={styles.actions}>
          {viewer.giftWaiting ? <button className={styles.main} onClick={() => onGift(viewer.giftWaiting!)} type="button">Choose your gift</button> : null}
          {message ? null
            : signedOut || blocked === "sign_in" ? <><button className={styles.main} onClick={onSignIn} type="button">Sign up or sign in to play</button><p>It is free. Members and new friends are all welcome.</p></>
            : blocked === "membership" ? <button className={styles.main} onClick={onJoin} type="button">See membership plans</button>
            : <button className={viewer.giftWaiting ? styles.plain : styles.main} onClick={onStart} type="button">{viewer.inProgress ? "Carry on with your quiz" : viewer.attemptsUsed ? "Play again" : "Start the quiz"}</button>}
        </div>
      </div>
    </div>
  );
}

function Questions({ attempt, onUpdate, onLost }: { attempt: QuizAttempt; onUpdate: (attempt: QuizAttempt) => void; onLost: (message: string) => void }) {
  const question = attempt.question!;
  const [left, setLeft] = useState(question.secondsLeft);
  const [chosen, setChosen] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [offline, setOffline] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const answer = useCallback(async (option: string | null) => {
    if (busy.current) return;
    busy.current = true;
    setChosen(option);
    setSending(true);
    const seen = wait(option ? 420 : 700);
    while (alive.current) {
      try {
        const { data } = await accountJson<{ data: QuizAttempt }>(`/quiz-attempts/${attempt.id}/answers`, { method: "POST", body: JSON.stringify({ position: question.position, option }) });
        await seen;
        if (alive.current) onUpdate(data);
        return;
      } catch (reason) {
        if (!alive.current) return;
        if (!temporary(reason)) {
          onLost(reason instanceof AccountApiError && reason.status === 401 ? "You were signed out. Sign in to carry on with your quiz." : "Something went wrong with that answer. Open the quiz again to carry on.");
          return;
        }
        // The first answer to arrive is kept, so sending it again is safe.
        setOffline(true);
        await wait(1500);
      }
    }
  }, [attempt.id, onLost, onUpdate, question.position]);

  // Each question brings its own time from the server.
  useEffect(() => {
    busy.current = false;
    setChosen(null);
    setSending(false);
    setOffline(false);
    setLeft(question.secondsLeft);
    heading.current?.focus();
    const ends = performance.now() + question.secondsLeft * 1000;
    const timer = window.setInterval(() => {
      if (busy.current) return;
      const remaining = Math.max(0, (ends - performance.now()) / 1000);
      setLeft(remaining);
      if (remaining === 0) void latest.current(null);
    }, 100);
    return () => window.clearInterval(timer);
  }, [question.position, question.secondsLeft]);
  const latest = useRef(answer);
  latest.current = answer;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const index = /^[1-8]$/.test(event.key) ? Number(event.key) - 1 : letters.indexOf(event.key.toUpperCase());
      const option = event.key.length === 1 && index >= 0 ? question.options[index] : undefined;
      if (option) void latest.current(option.id);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [question.options]);

  const share = Math.min(100, (left / attempt.secondsPerQuestion) * 100);
  return (
    <div className={styles.play}>
      <div className={styles.progress}>
        <p>Question {question.position} of {attempt.questionCount}</p>
        <div aria-hidden="true">{Array.from({ length: attempt.questionCount }, (_, index) => <i data-state={index + 1 < question.position ? "done" : index + 1 === question.position ? "now" : undefined} key={index} />)}</div>
      </div>
      <div aria-label="Time left" className={styles.timer} data-low={left <= 5 || undefined} role="timer">
        <div aria-hidden="true" className={styles.wick}>
          <span style={{ width: `${share}%` }}><svg height="30" viewBox="0 0 20 30" width="20"><path d="M10 0c2 7 9 10 9 18a9 9 0 0 1-18 0c0-5 3-7 4-11 2 2 3 3 3 5 2-3 3-7 2-12z" fill="#f3a63a" /><path d="M10 13c1 4 5 5 5 10a5 5 0 0 1-10 0c0-4 4-5 5-10z" fill="#fff3c4" /></svg></span>
        </div>
        <strong>{Math.ceil(left)}</strong>
      </div>
      <h3 className={styles.prompt} key={question.position} ref={heading} tabIndex={-1}>{question.prompt}</h3>
      <div className={styles.options} data-sending={sending || undefined}>
        {question.options.map((option, index) => (
          <button aria-pressed={chosen === option.id} disabled={sending} key={`${question.position}-${option.id}`} onClick={() => void answer(option.id)} type="button">
            <span aria-hidden="true">{letters[index]}</span>{option.label}
          </button>
        ))}
      </div>
      <p aria-live="polite" className={styles.note}>{offline ? "Your connection dropped. We are sending your answer again…" : sending && !chosen ? "Time is up." : ""}</p>
    </div>
  );
}

function Finish({ attempt, result, phone, onAgain, onAward, onClose }: { attempt: QuizAttempt; result: QuizResult; phone?: string | null; onAgain: () => void; onAward: (award: QuizAward) => void; onClose: () => void }) {
  const { award } = result;
  const [view, setView] = useState<"score" | "gift" | "review">("score");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [view]);

  if (view === "review" && result.review) return <Review items={result.review} onBack={() => setView("score")} />;
  if (view === "gift" && award) return <Gifts attemptId={attempt.id} award={award} canReview={Boolean(result.review)} onAward={onAward} onClose={onClose} onReview={() => setView("review")} phone={phone} />;

  const again = result.canTryAgain ? <button className={award || result.qualified ? styles.plain : styles.main} onClick={onAgain} type="button">{result.qualified ? "Play again" : "Try again"}</button> : null;
  return (
    <div className={styles.finish}>
      <div className={styles.score}><ScoreWindow className={styles.window} correct={result.correct} paneClass={styles.lit} total={result.total} /><p aria-hidden="true"><strong>{result.correct}</strong>of {result.total}</p></div>
      <div className={styles.finishText}>
        <h3 ref={heading} tabIndex={-1}>Your score: {result.correct}/{result.total}, {percent(result.percentage)}</h3>
        <p className={styles.verdict}>
          {result.prize === "gift" ? "Congratulations! You have qualified for a reward."
            : result.prize === "already_won" ? "Well done! You passed again. You already have a gift from this quiz, and each person can win once."
            : result.qualified ? "Well done! You passed."
            : `You needed ${percent(result.passPercentage)} this time. Read the passage again and ${result.canTryAgain ? "have another go" : "try another quiz"}. Every question teaches you something.`}
        </p>
        {award && award.status !== "choosing" ? <p className={styles.reading}><strong>{award.reward?.name}</strong><br />{awardStatus(award)}</p> : null}
        <div className={styles.actions}>
          {award?.status === "choosing" ? <button className={styles.main} onClick={() => setView("gift")} type="button">Choose your gift</button> : null}
          {again}
          {result.review ? <button className={styles.plain} onClick={() => setView("review")} type="button">See the answers</button> : null}
          <button className={!again && award?.status !== "choosing" ? styles.main : styles.plain} onClick={onClose} type="button">{again ? "Finish" : "Back to the quizzes"}</button>
        </div>
        {!result.review ? <p className={styles.small}>The answers are shown when the quiz closes, so everyone gets a fair try.</p> : null}
      </div>
    </div>
  );
}

function Gifts({ attemptId, award, phone, canReview, onAward, onReview, onClose }: { attemptId: string; award: QuizAward; phone?: string | null; canReview: boolean; onAward: (award: QuizAward) => void; onReview: () => void; onClose: () => void }) {
  const [number, setNumber] = useState("");
  const [askPhone, setAskPhone] = useState(award.needsPhone);
  const [phoneError, setPhoneError] = useState("");
  const [problem, setProblem] = useState("");
  const [picking, setPicking] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const reward = award.reward;
  useEffect(() => { heading.current?.focus(); }, [reward]);

  async function pick(gift: string) {
    if (picking) return;
    setPhoneError("");
    setProblem("");
    if (askPhone && !number.trim()) {
      setPhoneError("Enter the phone number first, then choose your gift.");
      return;
    }
    setPicking(gift);
    try {
      const { data } = await accountJson<{ data: QuizAward }>(`/quiz-attempts/${attemptId}/gift`, { method: "POST", body: JSON.stringify({ gift, phone: askPhone ? number.trim() : null }) });
      onAward(data);
    } catch (reason) {
      const message = reason instanceof AccountApiError ? reason.fields?.phone?.[0] : undefined;
      if (message) { setAskPhone(true); setPhoneError(message); }
      else setProblem(reason instanceof Error ? reason.message : "We could not open your gift. Please try again.");
    } finally {
      setPicking("");
    }
  }

  if (reward) {
    const index = Math.max(0, award.gifts.indexOf(award.gift ?? ""));
    return (
      <div className={styles.reveal}>
        <div className={styles.opened}><GiftBox className={styles.box} index={index} lidClass={styles.lid} />{reward.image ? <Image alt="" height={136} src={reward.image} width={136} /> : null}</div>
        <h3 ref={heading} tabIndex={-1}><span>You selected Gift {award.gift} and won</span>{reward.name}</h3>
        {reward.description ? <p>{reward.description}</p> : null}
        <p>Our team checks every winner and then sends the prize. {phone || number ? `We will use ${phone && !askPhone ? phone : number}. ` : ""}You can follow it in your quiz activity.</p>
        <div className={styles.actions}>
          <Link className={styles.main} href="/account/quizzes" onClick={onClose}>My quiz activity</Link>
          {canReview ? <button className={styles.plain} onClick={onReview} type="button">See the answers</button> : null}
          <button className={styles.plain} onClick={onClose} type="button">Finish</button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.reveal}>
      <h3 ref={heading} tabIndex={-1}>Choose one gift</h3>
      <p>Each box hides a prize. Once you open one, you cannot change it.</p>
      {askPhone ? (
        <div className={styles.phone}>
          <Field autoComplete="tel" error={phoneError} help="We use it to send your prize. Under 18? Use a parent or guardian’s number." inputMode="tel" label="Phone number for your prize" name="phone" onChange={(event) => { setNumber(event.target.value); setPhoneError(""); }} placeholder="0772 123456" type="tel" value={number} />
        </div>
      ) : null}
      <div className={styles.gifts}>
        {award.gifts.map((gift, index) => (
          <button data-picking={picking === gift || undefined} disabled={Boolean(picking)} key={gift} onClick={() => void pick(gift)} type="button"><GiftBox className={styles.box} index={index} />Gift {gift}</button>
        ))}
      </div>
      {problem ? <p className={styles.problem} role="alert">{problem}</p> : null}
    </div>
  );
}

function Review({ items, onBack }: { items: QuizReviewItem[]; onBack: () => void }) {
  return (
    <div className={styles.review}>
      <h3>The answers</h3>
      <ol>
        {items.map((item) => {
          const label = (id: string | null) => item.options.find((option) => option.id === id)?.label;
          return (
            <li data-right={item.isCorrect || undefined} key={item.position}>
              <h4>{item.prompt}</h4>
              <p>{item.isCorrect ? "You were right: " : "Answer: "}<strong>{label(item.correct)}</strong></p>
              {!item.isCorrect ? <p>{item.chosen ? <>You chose: {label(item.chosen)}</> : "You ran out of time."}</p> : null}
              {item.explanation || item.scriptureReference ? <p className={styles.why}>{item.explanation} {item.scriptureReference ? <cite>{item.scriptureReference}</cite> : null}</p> : null}
            </li>
          );
        })}
      </ol>
      <div className={styles.actions}><button className={styles.main} onClick={onBack} type="button">Back to my score</button></div>
    </div>
  );
}
