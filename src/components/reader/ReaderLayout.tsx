"use client";
import { usePathname } from "next/navigation";
import { Children, type ReactNode } from "react";
export function ReaderLayout({
  header,
  footer,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  if (/^\/(books|articles)\/[^/]+\/read\/?$/.test(usePathname()))
    return (
      <main id="main-content" data-reading>
        {children}
      </main>
    );
  return (
    <div className="site-canvas">
      {Children.toArray(header)}
      <main id="main-content">{children}</main>
      {Children.toArray(footer)}
    </div>
  );
}
