import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/page/PageIntro";
import { currentQuiz } from "@/components/quiz/format";
import { QuizBand } from "@/components/quiz/QuizBand";
import { contentRepository } from "@/lib/data";

export const metadata: Metadata = { title: "Community", description: "Stay connected to thoughtful resources and gatherings for faithful ministry.", alternates: { canonical: "/community" } };

export default async function CommunityPage() {
  const [community, quizzes] = await Promise.all([contentRepository.getCommunityOffering(), contentRepository.getQuizzes().catch(() => [])]);
  const quiz = currentQuiz(quizzes);
  return <section className="page page--muted"><div className="content-width"><PageIntro eyebrow="The Complete Clergyman Community" title={community.title} description={community.description}><p style={{ marginTop: 26 }}><Link className="button" href="/join">Join the community</Link></p></PageIntro><div className="grid-4">{community.benefits.map((benefit) => <article className="surface-panel" key={benefit.title}><h2 style={{ margin: "0 0 10px", fontFamily: "var(--heading-font)", fontSize: "1.7rem", fontWeight: 500 }}>{benefit.title}</h2><p style={{ margin: 0, color: "var(--muted)" }}>{benefit.description}</p></article>)}</div>{quiz ? <div style={{ marginTop: 72 }}><QuizBand quiz={quiz} /></div> : null}<div className="dark-panel" style={{ marginTop: 72 }}><h2 style={{ margin: "0 0 12px", fontFamily: "var(--heading-font)", fontSize: "clamp(2.1rem, 4vw, 3.7rem)", fontWeight: 500, letterSpacing: "-.05em", lineHeight: 1 }}>Everything public stays open to you.</h2><p style={{ maxWidth: 690 }}>Read articles, browse books and listen to conversations without signing in. A free account keeps your books, event places and quiz results in one place.</p></div></div></section>;
}
