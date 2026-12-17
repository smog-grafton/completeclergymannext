import type { Metadata } from "next";
import { Reader } from "@/components/reader/Reader";
export const metadata: Metadata = {
  title: "Read book",
  robots: { index: false, follow: false },
};
export default async function Read({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    format?: string;
    page?: string;
    chapter?: string;
    sample?: string;
  }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  return (
    <Reader
      key={slug + query.sample}
      slug={slug}
      requested={query.format}
      initialPage={Number(query.page) || undefined}
      initialChapter={Number(query.chapter) || undefined}
      sample={query.sample === "1"}
    />
  );
}
