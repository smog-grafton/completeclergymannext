import type { Metadata } from "next";
import { AccountCommerceList } from "@/components/page/AccountCommerceList";

export const metadata: Metadata = { title: "Orders" };

export default function AccountOrdersPage() {
  return <><h1>Orders</h1><AccountCommerceList kind="orders" /></>;
}
