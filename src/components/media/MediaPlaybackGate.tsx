"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountJson } from "@/lib/accountApi";
import { CustomAudioPlayer } from "./CustomAudioPlayer";
import { CustomVideoPlayer } from "./CustomVideoPlayer";
import { ProviderPlayer } from "./ProviderPlayer";
import { useAudioPlayback, type AudioTrack } from "./AudioPlaybackProvider";
import type {
  MediaEndpointPayload,
  PlaybackManifest,
  PlaybackSource,
} from "./types";
import styles from "./media-player.module.css";

interface Props {
  manifestEndpoint?: string;
  sourceId?: number;
  title: string;
  artwork?: string;
  artist?: string;
  kind: "audio" | "video";
  compact?: boolean;
  className?: string;
  onManifest?: (payload: MediaEndpointPayload["data"]) => React.ReactNode;
  onAudioEnded?: () => void;
  autoPlay?: boolean;
  queue?: AudioTrack["queue"];
}

export function MediaPlaybackGate({
  manifestEndpoint,
  sourceId,
  title,
  artwork,
  artist,
  kind,
  compact,
  className,
  onManifest,
  onAudioEnded,
  autoPlay,
  queue,
}: Props) {
  const [manifest, setManifest] = useState<PlaybackManifest>();
  const [content, setContent] = useState<MediaEndpointPayload["data"]>();
  const [selected, select] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const { pause } = useAudioPlayback();
  useEffect(() => {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 20000);
    let alive = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const options = { signal: abort.signal, cache: "no-store" as const };
        const detail = sourceId
          ? undefined
          : (
              await accountJson<MediaEndpointPayload>(
                manifestEndpoint!,
                options,
              )
            ).data;
        const id = sourceId ?? detail?.media?.primarySourceId;
        const resolved = id
          ? (
              await accountJson<{ data: PlaybackManifest }>(
                "/media/" + id,
                options,
              )
            ).data
          : detail?.media;
        if (!resolved) throw new Error("This recording is not available yet.");
        if (alive) {
          setManifest(resolved);
          setContent(detail);
        }
      } catch {
        if (alive)
          setError(
            "We couldn’t open this recording. Check your connection or sign in again.",
          );
      } finally {
        clearTimeout(timeout);
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timeout);
      abort.abort();
    };
  }, [manifestEndpoint, sourceId, attempt]);

  const classes = [styles.gate, className].filter(Boolean).join(" ");
  const reload = () => retry((n) => n + 1);
  if (loading)
    return (
      <section className={classes} aria-busy="true">
        <p role="status">Opening recording…</p>
      </section>
    );
  if (error)
    return (
      <section className={classes}>
        <div className={styles.problem} role="alert">
          {error}{" "}
          <button type="button" onClick={reload}>
            Try again
          </button>
        </div>
      </section>
    );
  const choices = manifest?.sources ?? [];
  const source =
    choices.find((s) => s.id === (selected ?? sourceId)) ??
    choices.find((s) => !s.isPreview && s.kind === kind) ??
    choices[0];
  const src = source?.streamUrl ?? source?.url;
  const label = (s: PlaybackSource) => {
    const action = s.kind === "audio" ? "Listen" : "Watch";
    const name = s.isPreview
      ? s.kind === "audio"
        ? "Listen to preview"
        : "Watch preview"
      : action;
    return choices.filter(
      (o) => o.kind === s.kind && o.isPreview === s.isPreview,
    ).length > 1
      ? name + " · " + (s.quality || s.label || s.provider || s.id)
      : name;
  };
  return (
    <section className={classes} aria-label={title}>
      {choices.length > 1 && (
        <div
          className={styles.editions}
          role="group"
          aria-label="Available recordings"
        >
          {choices.map((s) => (
            <button
              type="button"
              key={s.id}
              aria-pressed={source?.id === s.id}
              onClick={() => {
                if (source.id !== s.id) {
                  pause();
                  select(s.id);
                }
              }}
            >
              {label(s)}
            </button>
          ))}
        </div>
      )}
      {source?.isPreview && <p className={styles.lockEyebrow}>Preview</p>}
      {source &&
        (source.providerId &&
        ["youtube", "vimeo"].includes(source.provider ?? "") ? (
          <ProviderPlayer key={source.id} source={source} title={title} />
        ) : src ? (
          (source.kind ?? kind) === "audio" ? (
            <CustomAudioPlayer
              key={source.id}
              compact={compact}
              sourceId={source.id}
              src={src}
              sourceType={source.type}
              title={title}
              artist={artist}
              artwork={artwork}
              durationSeconds={source.durationSeconds}
              positionSeconds={source.positionSeconds}
              expiresAt={source.expiresAt}
              onEnded={onAudioEnded}
              autoPlay={autoPlay}
              queue={queue}
            />
          ) : (
            <CustomVideoPlayer
              key={source.id}
              sourceId={source.id}
              src={src}
              sourceType={source.type}
              title={title}
              poster={artwork}
              durationSeconds={source.durationSeconds}
              positionSeconds={source.positionSeconds}
              tracks={source.tracks ?? manifest?.tracks}
              onRetry={reload}
            />
          )
        ) : null)}
      {source?.isDownloadable && src && (
        <a
          className={styles.downloadLink}
          href={source.downloadUrl ?? src}
          download
        >
          Download recording
        </a>
      )}
      {!source && !manifest?.locked && (
        <p className={styles.problem}>
          This recording is currently unavailable.{" "}
          <button type="button" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      {manifest?.locked && (
        <div className={styles.locked}>
          <p className={styles.lockEyebrow}>Full recording</p>
          <h2>
            {manifest.requiresAuthentication
              ? "Sign in to continue"
              : "Access required"}
          </h2>
          <p>{manifest.reason}</p>
          <div className={styles.lockActions}>
            {manifest.requiresAuthentication && (
              <Link
                className="button"
                href={
                  "/login?next=" +
                  encodeURIComponent(
                    typeof window === "undefined"
                      ? "/"
                      : window.location.pathname,
                  )
                }
              >
                Sign in
              </Link>
            )}
            {manifest.accessType !== "purchase" && (
              <Link className="button--secondary" href="/subscriptions">
                View memberships
              </Link>
            )}
          </div>
          {onManifest?.(content)}
        </div>
      )}
    </section>
  );
}
