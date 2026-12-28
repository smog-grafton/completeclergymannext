export type QuizBlock = "unavailable" | "upcoming" | "closed" | "sign_in" | "membership" | "attempts_used";

export interface QuizSummary {
  id: number;
  slug: string;
  title: string;
  summary?: string | null;
  scriptureReference?: string | null;
  ageGroup?: string | null;
  cover?: string | null;
  questionCount: number;
  secondsPerQuestion: number;
  passPercentage: number;
  /** Null when there is no limit. */
  attemptsAllowed: number | null;
  requiresMembership: boolean;
  opensAt?: string | null;
  closesAt?: string | null;
  stage: "open" | "upcoming" | "closed";
  hasPrizes: boolean;
  prizes: string[];
  viewer: {
    blockedBy: QuizBlock | null;
    attemptsUsed: number;
    inProgress: boolean;
    best: { correct: number; total: number; percentage: number; qualified: boolean } | null;
    giftWaiting: string | null;
  };
}

export type QuizAwardStatus = "choosing" | "pending" | "approved" | "awarded" | "declined";

export interface QuizAward {
  status: QuizAwardStatus;
  needsPhone: boolean;
  gifts: string[];
  gift: string | null;
  reward: { name: string; type: string; description?: string | null; image?: string | null } | null;
}

export interface QuizOption { id: string; label: string }

export interface QuizReviewItem {
  position: number;
  prompt: string;
  options: QuizOption[];
  chosen: string | null;
  correct: string;
  isCorrect: boolean;
  scriptureReference?: string | null;
  explanation?: string | null;
}

export interface QuizResult {
  correct: number;
  total: number;
  percentage: number;
  passPercentage: number;
  qualified: boolean;
  canTryAgain: boolean;
  prize: "gift" | "already_won" | "none";
  award: QuizAward | null;
  /** Null until the answers may be shown. */
  review: QuizReviewItem[] | null;
}

export interface QuizAttempt {
  id: string;
  quiz: { slug: string; title: string };
  status: "in_progress" | "completed";
  questionCount: number;
  secondsPerQuestion: number;
  question: { position: number; prompt: string; options: QuizOption[]; secondsLeft: number } | null;
  result: QuizResult | null;
}

export interface QuizActivityItem {
  id: string;
  quiz: { slug: string; title: string } | null;
  attemptNumber: number;
  status: "in_progress" | "completed";
  startedAt: string;
  completedAt: string | null;
  correct: number | null;
  total: number;
  percentage: number | null;
  qualified: boolean;
  award: QuizAward | null;
}
