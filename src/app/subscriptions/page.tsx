import type { Metadata } from "next";
import { PageIntro } from "@/components/page/PageIntro";
import { SubscriptionPlans } from "@/components/page/SubscriptionPlans";

export const metadata: Metadata = { title: "Membership", description: "Join to read every book in the member library." };

export default function SubscriptionsPage() {
  return <section className="page page--muted"><div className="content-width"><PageIntro title="Membership" description="Read every book in the member library for as long as your membership is active. Books you buy on their own stay yours." /><SubscriptionPlans /></div></section>;
}
