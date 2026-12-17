"use client";
import type { Book } from "@/types";
import { Reader } from "@/components/reader/Reader";

export interface BookReaderProps {
  book: Pick<Book, "title" | "slug" | "chapters">;
  initialChapter?: number;
  className?: string;
  preview?: boolean;
}

export function BookReader({ book, initialChapter, preview }: BookReaderProps) {
  return (
    <Reader
      slug={book.slug}
      title={book.title}
      requested="chapters"
      initialChapter={initialChapter}
      sample={preview}
    />
  );
}
