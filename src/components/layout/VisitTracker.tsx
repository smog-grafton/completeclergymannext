"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { accessToken } from "@/lib/accountApi";

const visitorKey = "cc_visitor";
const visitKey = "cc_visit";
const visitEndsAfter = 30 * 60_000;
const heartbeat = 45_000;

/** Reuses the visit in progress, or starts one after half an hour of silence. */
function currentVisit(): { visitor: string; session: string; isNew: boolean } {
  let visitor = localStorage.getItem(visitorKey);
  if (!visitor) localStorage.setItem(visitorKey, (visitor = crypto.randomUUID()));
  const saved = JSON.parse(localStorage.getItem(visitKey) ?? "null") as { id: string; at: number } | null;
  const isNew = !saved || Date.now() - saved.at > visitEndsAfter;
  const session = isNew ? crypto.randomUUID() : saved.id;
  localStorage.setItem(visitKey, JSON.stringify({ id: session, at: Date.now() }));
  return { visitor, session, isNew };
}

/**
 * Tells the portal which page is open, so the dashboard can count visitors. It
 * sends a random ID and the page path: no name, email address or cookie.
 */
export function VisitTracker({ country }: { country?: string }) {
  const pathname = usePathname();
  const lastPath = useRef("");

  useEffect(() => {
    const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
    if (!api || navigator.webdriver) return;

    const send = (event: "view" | "ping") => {
      try {
        const { visitor, session, isNew } = currentVisit();
        const token = accessToken();
        void fetch(`${api}/api/v1/analytics/visits`, {
          method: "POST",
          keepalive: true,
          headers: { Accept: "application/json", "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({
            visitor, session, path: pathname, country,
            // Coming back to an old tab begins a new visit on this page.
            event: isNew ? "view" : event,
            referrer: isNew ? document.referrer || null : null,
            campaign: isNew ? new URLSearchParams(window.location.search).get("utm_source")?.slice(0, 120) : null,
          }),
        }).catch(() => undefined);
      } catch {
        // Private browsing can block storage. Counting never disturbs a visitor.
      }
    };

    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      send("view");
    }
    const ping = () => { if (!document.hidden) send("ping"); };
    const timer = window.setInterval(ping, heartbeat);
    const onVisibility = () => send("ping");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [country, pathname]);

  return null;
}
