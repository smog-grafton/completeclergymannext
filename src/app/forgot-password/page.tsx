import type { Metadata } from "next";
import { AuthPage } from "@/components/page/AuthPage";

export const metadata: Metadata = { title: "Forgot your password", robots: { index: false, follow: false } };

export default function ForgotPasswordPage() {
  return <AuthPage mode="forgot" />;
}
