"use client";

import { useState } from "react";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import { formatPrice } from "@/components/books/BookCard";
import { MediaPlaybackGate } from "@/components/media";
import { PaymentDialog } from "@/components/page/PaymentDialog";

export function PodcastPlaybackGate({ slug, title, artwork, artist, format = "audio" }: {
  slug: string;
  title: string;
  artwork?: string;
  artist?: string;
  format?: "audio" | "video";
}) {
  const [version, setVersion] = useState(0);
  const [offer, setOffer] = useState<{ amount: number; currency: string } | null>(null);
  const [paid, setPaid] = useState(false);
  const { state } = useAccountAuth();
  const openAuth = useAuthDialog();

  return (
    <>
      <MediaPlaybackGate
        artist={artist || "The Complete Clergyman Podcast"}
        artwork={artwork}
        key={version}
        kind={format}
        manifestEndpoint={`/podcasts/${encodeURIComponent(slug)}`}
        onManifest={(content) => {
          const amount = Number(content?.price ?? 0);
          if (!["purchase", "purchase_or_subscription"].includes(content?.accessType ?? "") || amount <= 0) return null;
          const next = { amount, currency: content?.currency ?? "UGX" };
          return (
            <button
              className="button"
              onClick={() => state === "authenticated" ? setOffer(next) : openAuth({ mode: "register", reason: "Create an account or sign in so the episode stays yours.", onDone: () => setOffer(next) })}
              type="button"
            >
              Buy this episode for {formatPrice(next.amount, next.currency)}
            </button>
          );
        }}
        title={title}
      />
      {offer ? (
        <PaymentDialog
          amount={offer.amount} currency={offer.currency} heading="Buy this episode" kind="podcast"
          onClose={() => { setOffer(null); if (paid) setVersion((value) => value + 1); }}
          onPaid={() => setPaid(true)} open slug={slug} title={title}
        />
      ) : null}
    </>
  );
}
