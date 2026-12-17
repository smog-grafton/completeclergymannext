"use client";
import { Reader } from "@/components/reader/Reader";
export function PdfReader({
  endpoint,
  title,
  initialPage,
  initialMode,
}: {
  endpoint: string;
  title: string;
  initialPage?: number;
  initialMode?: "standard" | "flipbook";
}) {
  return (
    <Reader
      slug={endpoint.split("/")[2]}
      title={title}
      article={endpoint.startsWith("/articles/")}
      initialPage={initialPage}
      requested={initialMode === "flipbook" ? "flipbook" : "pdf"}
    />
  );
}
