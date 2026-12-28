import Link from "next/link";
import Image from "@/components/media/EditorialImage";
import type { QuizSummary } from "@/types/quiz";
import { quizDate, quizLength } from "./format";
import { GlassWindow } from "./glass";
import styles from "./quiz.module.css";

/** Points the home page at the quiz that is open, or the next one. */
export function QuizBand({ quiz }: { quiz: QuizSummary }) {
  const open = quiz.stage === "open";
  return (
    <section className={styles.band}>
      <div className={styles.bandArt}>{quiz.cover ? <Image alt="" fill sizes="(max-width: 767px) 100vw, 45vw" src={quiz.cover} /> : <GlassWindow seed={quiz.slug} />}</div>
      <div className={styles.bandText}>
        <h2>{open ? `Bible quiz: ${quiz.title}` : `${quiz.title} opens soon`}</h2>
        <p>{open ? `${quizLength(quiz)}. ${quiz.hasPrizes ? `Score ${quiz.passPercentage}% or more to choose a gift.` : "Free for everyone."}` : `${quiz.opensAt ? `Opens ${quizDate(quiz.opensAt)}. ` : ""}${quiz.scriptureReference ? `Start reading ${quiz.scriptureReference}.` : ""}`}</p>
        <Link className={styles.main} href={open ? `/youth?quiz=${encodeURIComponent(quiz.slug)}` : "/youth"}>{open ? "Play the quiz" : "Visit the Youth Hub"}</Link>
      </div>
    </section>
  );
}
