"use client";
import { useState } from "react";
export function ShareResource({
  title,
  label,
}: {
  title: string;
  label: string;
}) {
  const [status, set] = useState("");
  async function share() {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      set("Link copied");
    } catch (e) {
      if ((e as Error).name !== "AbortError") set(url);
    }
  }
  return (
    <div className="share-resource">
      <button type="button" className="text-link" onClick={share}>
        {label} ↗
      </button>
      <span role="status">{status}</span>
    </div>
  );
}
