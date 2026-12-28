import type { Metadata } from "next";
import { QuizActivity } from "@/components/quiz/QuizActivity";

export const metadata: Metadata = { title: "My quiz activity" };

export default function AccountQuizzesPage() {
  return <><h1>My quiz activity</h1><QuizActivity /></>;
}
