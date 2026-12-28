import type { Metadata } from "next";
import { AuthPageLayout } from "@/components/page/AuthPage";
import { PasswordResetForm } from "@/components/page/PasswordResetForm";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ResetPasswordPage() {
  return <AuthPageLayout text="You will be signed out on your other devices." title="Choose a new password"><PasswordResetForm /></AuthPageLayout>;
}
