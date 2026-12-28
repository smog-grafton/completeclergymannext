import type { Metadata } from "next";
import { AccountCommerceList } from "@/components/page/AccountCommerceList";

export const metadata: Metadata = { title: "My library" };

export default function AccountLibraryPage() {
  return <><h1>My library</h1><AccountCommerceList kind="library" /></>;
}
