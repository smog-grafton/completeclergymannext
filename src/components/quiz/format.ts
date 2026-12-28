import type { QuizAward, QuizSummary } from "@/types/quiz";

const local = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Africa/Kampala" });

export function quizDate(value: string) {
  const date = new Date(value);
  const time = local({ hour: "numeric", minute: "2-digit", hour12: true }).format(date).replace(":00", "").toLowerCase();
  return `${local({ weekday: "long", day: "numeric", month: "long" }).format(date)}, ${time}`;
}

export const shortDate = (value: string) => local({ day: "numeric", month: "long", year: "numeric" }).format(new Date(value));

export const percent = (value: number) => `${Math.round(value * 10) / 10}%`;

export function quizLength(quiz: Pick<QuizSummary, "questionCount" | "secondsPerQuestion">) {
  const minutes = Math.max(1, Math.ceil((quiz.questionCount * quiz.secondsPerQuestion) / 60));
  return `${quiz.questionCount} ${quiz.questionCount === 1 ? "question" : "questions"}, up to ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** Quizzes anybody can play come before the ones for members. */
export const openToAllFirst = (quizzes: QuizSummary[]) => [...quizzes].sort((a, b) => Number(a.requiresMembership) - Number(b.requiresMembership));

/** The one to point visitors at: open now, or else the next to open. */
export function currentQuiz(quizzes: QuizSummary[]) {
  const ordered = openToAllFirst(quizzes);
  return ordered.find((quiz) => quiz.stage === "open") ?? ordered.find((quiz) => quiz.stage === "upcoming");
}

export function awardStatus(award: QuizAward): string {
  return {
    choosing: "Choose your gift",
    pending: "Being checked by our team",
    approved: "Approved, on its way to you",
    awarded: "Delivered",
    declined: "Not approved. Contact us if you have a question",
  }[award.status];
}
