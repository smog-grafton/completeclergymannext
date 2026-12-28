import type { Metadata } from "next";
import { AccountProfileForm } from "@/components/page/AccountProfileForm";

export const metadata: Metadata = { title: "Profile" };

export default function AccountProfilePage() {
  return <><h1>Profile</h1><AccountProfileForm /></>;
}
