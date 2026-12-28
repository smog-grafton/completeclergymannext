import type { Metadata } from "next";
import { QuizHub } from "@/components/quiz/QuizHub";
import { contentRepository } from "@/lib/data";

export const metadata: Metadata = {
  title: "Students & Youth Hub",
  description: "Play timed Bible quizzes, learn as you go and win gifts. Free for children, students and young people.",
  alternates: { canonical: "/youth" },
};

export default async function YouthPage() {
  const quizzes = await contentRepository.getQuizzes().catch(() => null);
  return <div style={{ background: "var(--surface-muted)" }}><QuizHub initial={quizzes} /></div>;
}
