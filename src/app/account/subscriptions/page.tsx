import type { Metadata } from "next";
import { AccountCommerceList } from "@/components/page/AccountCommerceList";

export const metadata: Metadata = { title: "Membership" };

export default function AccountSubscriptionsPage() {
  return <><h1>Membership</h1><AccountCommerceList kind="subscriptions" /></>;
}
