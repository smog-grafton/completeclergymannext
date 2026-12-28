"use client";

import { useEffect, useRef, useState } from "react";
import { accessToken, accountJson } from "@/lib/accountApi";
import { useAccountAuth } from "@/components/account/AccountAuthProvider";
import { useAuthDialog } from "@/components/account/AuthDialog";
import { MembershipDialog } from "@/components/page/SubscriptionPlans";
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

/** The number in "1080p", "2160" or "HD 720", used to order the choices. */
const height = (source: PlaybackSource) => Number(/\d{3,4}/.exec(`${source.quality ?? ""} ${source.label ?? ""}`)?.[0] ?? 0);

const qualityName = (source: PlaybackSource) => (height(source) ? `${height(source)}p` : source.quality || source.label || "Standard");

const sameTab = (a: PlaybackSource, b: PlaybackSource) => a.kind === b.kind && Boolean(a.isPreview) === Boolean(b.isPreview);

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
  const [joining, setJoining] = useState(false);
  const loadedSignedIn = useRef(false);
  const { pause } = useAudioPlayback();
  const { state } = useAccountAuth();
  const openAuth = useAuthDialog();
  const locked = Boolean(manifest?.locked);
  useEffect(() => {
    // Signing in anywhere on the page unlocks what the account can open.
    if (state === "authenticated" && locked && !loadedSignedIn.current) retry((n) => n + 1);
  }, [locked, state]);
  useEffect(() => {
    loadedSignedIn.current = accessToken() !== null;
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
            "We couldn’t open this recording. Check your connection, then try again.",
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
  // Several uploads can share one quality. Visitors only need one of each.
  const choices = (manifest?.sources ?? []).filter((item, index, all) => all.findIndex((other) => sameTab(other, item) && (other.provider ?? "") === (item.provider ?? "") && qualityName(other) === qualityName(item)) === index);
  const tabs = choices.filter((item, index) => choices.findIndex((other) => sameTab(other, item)) === index);
  // Up to 720p looks right in this player and spares mobile data.
  const suggested = (tab: PlaybackSource) => {
    const group = choices.filter((item) => sameTab(item, tab)).sort((a, b) => height(b) - height(a));
    return group.find((item) => height(item) > 0 && height(item) <= 720) ?? group[0] ?? tab;
  };
  const firstTab = tabs.find((item) => !item.isPreview && item.kind === kind) ?? tabs[0];
  const source = (manifest?.sources ?? []).find((item) => item.id === (selected ?? sourceId)) ?? (firstTab ? suggested(firstTab) : undefined);
  const qualities = source ? choices.filter((item) => sameTab(item, source)).sort((a, b) => height(b) - height(a)) : [];
  const src = source?.streamUrl ?? source?.url;
  const label = (item: PlaybackSource) => (item.isPreview ? "Preview" : item.kind === "audio" ? "Listen" : "Watch") + (item.isPreview && tabs.filter((other) => other.isPreview).length > 1 ? (item.kind === "audio" ? " (audio)" : " (video)") : "");
  const change = (id: number) => { if (source?.id !== id) { pause(); select(id); } };
  const offer = locked ? onManifest?.(content) : null;
  return (
    <section className={classes} aria-label={title}>
      {tabs.length > 1 || qualities.length > 1 ? (
        <div className={styles.editions}>
          {tabs.length > 1 ? (
            <div aria-label="Listen or watch" role="group">
              {tabs.map((tab) => (
                <button aria-pressed={Boolean(source && sameTab(source, tab))} key={tab.id} onClick={() => { if (!source || !sameTab(source, tab)) change(suggested(tab).id); }} type="button">{label(tab)}</button>
              ))}
            </div>
          ) : null}
          {source && qualities.length > 1 ? (
            <label>
              Quality{" "}
              <select onChange={(event) => change(Number(event.target.value))} value={qualities.find((item) => qualityName(item) === qualityName(source))?.id}>
                {qualities.map((item) => <option key={item.id} value={item.id}>{qualityName(item)}</option>)}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}
      {source?.isPreview && <p className={styles.previewNote}>This is a preview.</p>}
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
          <h2>{manifest.requiresAuthentication ? "Sign in to play the full recording" : "Get the full recording"}</h2>
          <p>{manifest.reason}</p>
          <div className={styles.lockActions}>
            {offer}
            {manifest.accessType !== "purchase" ? <button className={offer ? "button--secondary" : "button"} onClick={() => setJoining(true)} type="button">See membership plans</button> : null}
            {manifest.requiresAuthentication ? <button className="button--secondary" onClick={() => openAuth({ reason: "Sign in to play this recording." })} type="button">Sign in</button> : null}
          </div>
          <MembershipDialog onActive={reload} onClose={() => setJoining(false)} open={joining} reason="Members can play this recording and open the member library." />
        </div>
      )}
    </section>
  );
}
