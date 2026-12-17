"use client";

import { useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { MediaPlaybackGate } from "@/components/media";
import { PaymentCheckout } from "@/components/page/PaymentCheckout";

export function PodcastPlaybackGate({
  slug,
  title,
  artwork,
  artist,
  format = "audio",
}: {
  slug: string;
  title: string;
  artwork?: string;
  artist?: string;
  format?: "audio" | "video";
}) {
  const [version, reload] = useState(0);
  const { state } = useAccountAuth();
  return (
    <MediaPlaybackGate
      key={version}
      manifestEndpoint={`/podcasts/${encodeURIComponent(slug)}`}
      title={title}
      artwork={artwork}
      artist={artist || "The Complete Clergyman Podcast"}
      kind={format}
      onManifest={(content) =>
        state === "authenticated" &&
        ["purchase", "purchase_or_subscription"].includes(
          content?.accessType ?? "",
        ) &&
        Number(content?.price ?? 0) > 0 ? (
          <div style={{ marginTop: 18 }}>
            <PaymentCheckout
              kind="podcast"
              onPaid={() => reload((v) => v + 1)}
              slug={slug}
              title={title}
              amount={Number(content?.price)}
              currency={content?.currency ?? "UGX"}
            />
          </div>
        ) : null
      }
    />
  );
}
