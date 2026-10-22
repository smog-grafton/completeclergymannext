import { redirect } from "next/navigation";

/** Kept for legacy links; legal content is managed inside the About section. */
export default function PrivacyPage() {
  redirect("/about/privacy");
}
