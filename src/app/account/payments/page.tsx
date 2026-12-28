import type { Metadata } from "next";
import { AccountCommerceList } from "@/components/page/AccountCommerceList";

export const metadata: Metadata = { title: "Payments" };

export default function AccountPaymentsPage() {
  return <><h1>Payments</h1><AccountCommerceList kind="payments" /></>;
}
