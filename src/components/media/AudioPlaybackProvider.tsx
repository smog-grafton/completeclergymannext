"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { accessToken, accountFetch, accountJson } from "@/lib/accountApi";
import type { PlaybackManifest } from "./types";
import styles from "./media-player.module.css";

export interface AudioTrack {
  sourceId?: number;
  src: string;
  sourceType?: string | null;
  title: string;
  artist?: string;
  artwork?: string;
  durationSeconds?: number | null;
  expiresAt?: string;
  positionSeconds?: number;
  autoPlay?: boolean;
  queue?: {
    sourceId: number;
    title: string;
    chapter: number;
    bookSlug: string;
  }[];
  onEnded?: () => void;
}

interface AudioState {
  active?: AudioTrack;
  playing: boolean;
  buffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  error?: string;
}

interface AudioContextValue extends AudioState {
  play: (track: AudioTrack) => Promise<void>;
  pause: () => void;
  toggle: (track?: AudioTrack) => void;
  seek: (seconds: number) => void;
  skip: (seconds: number) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPlaybackRate: (rate: number) => void;
}

const AudioPlaybackContext = createContext<AudioContextValue | null>(null);

function isHls(track?: AudioTrack): boolean {
  return (
    track?.sourceType === "hls" || /\.m3u8(?:$|[?#])/i.test(track?.src ?? "")
  );
}

function durationLabel(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remaining = safe % 60;
  return `${hours ? `${hours}:` : ""}${String(minutes).padStart(hours ? 2 : 1, "0")}:${String(remaining).padStart(2, "0")}`;
}

export function useAudioPlayback(): AudioContextValue {
  const context = useContext(AudioPlaybackContext);
  if (!context)
    throw new Error(
      "Audio playback must be used inside MediaPlaybackProvider.",
    );
  return context;
}

export function MediaPlaybackProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const serial = useRef(0);
  const progressTimer = useRef(0);
  const [state, setState] = useState<AudioState>({
    playing: false,
    buffering: false,
    currentTime: 0,
    duration: 0,
    volume: 1,
    muted: false,
    playbackRate: 1,
  });

  const reportProgress = useCallback(
    (final = false) => {
      const audio = audioRef.current;
      const track = state.active;
      if (
        !audio ||
        !track?.sourceId ||
        (!final && Math.abs(audio.currentTime - progressTimer.current) < 15)
      )
        return;
      progressTimer.current = audio.currentTime;
      try {
        localStorage.setItem(
          "cc.position." + track.sourceId,
          String(audio.ended ? 0 : audio.currentTime),
        );
      } catch {}
      if (!accessToken()) return;
      void accountFetch(`/media/${track.sourceId}/progress`, {
        method: "PUT",
        body: JSON.stringify({
          positionSeconds: audio.currentTime,
          durationSeconds: Number.isFinite(audio.duration)
            ? audio.duration
            : track.durationSeconds,
          completed:
            audio.ended ||
            (Number.isFinite(audio.duration) &&
              audio.currentTime >= audio.duration * 0.95),
        }),
      }).catch(() => undefined);
    },
    [state.active],
  );

  const destroyHls = useCallback(() => {
    hlsRef.current?.destroy();
    hlsRef.current = null;
  }, []);

  const connectSource = useCallback(
    async (track: AudioTrack, run: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      destroyHls();
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (isHls(track)) {
        const { default: Hls } = await import("hls.js");
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          if (run !== serial.current) {
            hls.destroy();
            return;
          }
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (data.fatal)
              setState((prev) => ({
                ...prev,
                buffering: false,
                playing: false,
                error: "The audio stream is unavailable.",
              }));
          });
          hls.loadSource(track.src);
          hls.attachMedia(audio);
          hlsRef.current = hls;
        } else {
          audio.src = track.src;
        }
      } else {
        audio.src = track.src;
      }
      let position = track.positionSeconds ?? 0;
      try {
        if (!position && track.sourceId)
          position =
            Number(localStorage.getItem("cc.position." + track.sourceId)) || 0;
      } catch {}
      if (position > 0) audio.currentTime = position;
      audio.playbackRate = state.playbackRate;
      audio.volume = state.volume;
      audio.muted = state.muted;
    },
    [destroyHls, state.muted, state.playbackRate, state.volume],
  );

  const play = useCallback(
    async (track: AudioTrack) => {
      const audio = audioRef.current;
      if (!audio) return;
      const run = ++serial.current;
      try {
        if (
          ((track.expiresAt &&
            Date.parse(track.expiresAt) < Date.now() + 30000) ||
            state.error) &&
          track.sourceId
        ) {
          const { data } = await accountJson<{ data: PlaybackManifest }>(
            "/media/" + track.sourceId,
          );
          if (run !== serial.current) return;
          const fresh = data.sources.find((s) => s.id === track.sourceId);
          if (!fresh || !(fresh.streamUrl || fresh.url))
            throw Error("Access expired");
          track = {
            ...track,
            src: (fresh.streamUrl || fresh.url)!,
            expiresAt: fresh.expiresAt,
            positionSeconds:
              state.active?.sourceId === track.sourceId
                ? audio.currentTime
                : fresh.positionSeconds,
          };
        }
        if (
          state.active?.src !== track.src ||
          state.active?.sourceId !== track.sourceId ||
          state.error
        ) {
          if (state.active && audio.currentTime > 0) reportProgress(true);
          progressTimer.current = 0;
          setState((previous) => ({
            ...previous,
            active: track,
            currentTime: 0,
            duration: track.durationSeconds ?? 0,
            buffering: true,
            error: undefined,
          }));
          await connectSource(track, run);
          if (run !== serial.current) return;
        }
        await audio.play();
      } catch {
        setState((previous) => ({
          ...previous,
          playing: false,
          buffering: false,
          error: "This audio could not be played. Please try again.",
        }));
      }
    },
    [connectSource, state.active, state.error, reportProgress],
  );

  const pause = useCallback(() => {
    serial.current++;
    audioRef.current?.pause();
  }, []);
  const seek = useCallback((seconds: number) => {
    if (audioRef.current)
      audioRef.current.currentTime = Math.max(
        0,
        Math.min(
          seconds,
          Number.isFinite(audioRef.current.duration)
            ? audioRef.current.duration
            : seconds,
        ),
      );
  }, []);
  const skip = useCallback(
    (seconds: number) => seek((audioRef.current?.currentTime ?? 0) + seconds),
    [seek],
  );
  const setVolume = useCallback((volume: number) => {
    const next = Math.max(0, Math.min(1, volume));
    if (audioRef.current) audioRef.current.volume = next;
    setState((previous) => ({ ...previous, volume: next, muted: next === 0 }));
  }, []);
  const setMuted = useCallback((muted: boolean) => {
    if (audioRef.current) audioRef.current.muted = muted;
    setState((previous) => ({ ...previous, muted }));
  }, []);
  const setPlaybackRate = useCallback((playbackRate: number) => {
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
    setState((previous) => ({ ...previous, playbackRate }));
  }, []);
  const toggle = useCallback(
    (track?: AudioTrack) => {
      if (
        track &&
        (track.sourceId
          ? state.active?.sourceId !== track.sourceId
          : state.active?.src !== track.src)
      ) {
        void play(track);
        return;
      }
      if (audioRef.current?.paused) {
        if (state.active) void play(state.active);
      } else pause();
    },
    [pause, play, state.active],
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const update = () =>
      setState((previous) => ({
        ...previous,
        currentTime: audio.currentTime,
        duration: Number.isFinite(audio.duration)
          ? audio.duration
          : previous.duration,
      }));
    const onPlay = () =>
      setState((previous) => ({
        ...previous,
        playing: true,
        buffering: false,
      }));
    const onPause = () => {
      if (audio.currentTime > 0) reportProgress(true);
      setState((previous) => ({ ...previous, playing: false }));
    };
    const onWaiting = () =>
      setState((previous) => ({ ...previous, buffering: true }));
    const onCanPlay = () =>
      setState((previous) => ({ ...previous, buffering: false }));
    const onEnded = async () => {
      const current = state.active;
      const next = current?.queue?.[0];
      const run = serial.current;
      reportProgress(true);
      setState((prev) => ({ ...prev, playing: false, currentTime: 0 }));
      if (!next) {
        current?.onEnded?.();
        return;
      }
      try {
        const { data } = await accountJson<{ data: PlaybackManifest }>(
          "/media/" + next.sourceId,
        );
        if (run !== serial.current) return;
        const source = data.sources.find((s) => s.id === next.sourceId);
        const src = source?.streamUrl ?? source?.url;
        if (!source || !src) throw Error("Chapter unavailable");
        try {
          localStorage.setItem(
            "cc.chapter." + next.bookSlug,
            String(next.chapter),
          );
        } catch {}
        await play({
          sourceId: next.sourceId,
          title: next.title,
          artist: current?.artist,
          artwork: current?.artwork,
          src,
          sourceType: source.type,
          expiresAt: source.expiresAt,
          queue: current?.queue?.slice(1),
        });
      } catch {
        if (run === serial.current)
          setState((prev) => ({
            ...prev,
            error:
              "The next chapter is unavailable. Open the book to check your access.",
          }));
      }
    };
    const onError = () =>
      setState((previous) => ({
        ...previous,
        playing: false,
        buffering: false,
        error: "This audio source is unavailable.",
      }));
    audio.addEventListener("timeupdate", update);
    audio.addEventListener("loadedmetadata", update);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("timeupdate", update);
      audio.removeEventListener("loadedmetadata", update);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [play, reportProgress, state.active]);

  useEffect(() => {
    if (!("mediaSession" in navigator) || !state.active) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: state.active.title,
      artist: state.active.artist,
      artwork: state.active.artwork
        ? [{ src: state.active.artwork, sizes: "512x512" }]
        : [],
    });
    navigator.mediaSession.playbackState = state.playing ? "playing" : "paused";
    const handlers: Array<[MediaSessionAction, () => void]> = [
      [
        "play",
        () => {
          if (state.active) void play(state.active);
        },
      ],
      ["pause", pause],
      ["seekbackward", () => skip(-10)],
      ["seekforward", () => skip(10)],
    ];
    handlers.forEach(([action, handler]) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        /* Browser does not expose this action. */
      }
    });
    return () =>
      handlers.forEach(([action]) => {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch {
          /* no-op */
        }
      });
  }, [pause, play, skip, state.active, state.playing]);

  useEffect(() => {
    if (!state.buffering) return;
    const timer = window.setTimeout(
      () =>
        setState((old) => ({
          ...old,
          buffering: false,
          error: "Audio is taking too long to load. Try again.",
        })),
      20000,
    );
    return () => window.clearTimeout(timer);
  }, [state.buffering]);
  useEffect(() => () => destroyHls(), [destroyHls]);

  const value = useMemo<AudioContextValue>(
    () => ({
      ...state,
      play,
      pause,
      toggle,
      seek,
      skip,
      setVolume,
      setMuted,
      setPlaybackRate,
    }),
    [
      pause,
      play,
      seek,
      setMuted,
      setPlaybackRate,
      setVolume,
      skip,
      state,
      toggle,
    ],
  );
  const close = () => {
    serial.current++;
    audioRef.current?.pause();
    destroyHls();
    audioRef.current?.removeAttribute("src");
    setExpanded(false);
    setState((prev) => ({
      ...prev,
      active: undefined,
      playing: false,
      buffering: false,
      error: undefined,
    }));
  };
  return (
    <AudioPlaybackContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="metadata"
        className={styles.screenReaderMedia}
      />
      {state.active ? (
        <aside className={styles.miniPlayer} aria-label="Now playing">
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => toggle()}
            aria-label={state.playing ? "Pause audio" : "Play audio"}
          >
            {state.playing ? "Ⅱ" : "▶"}
          </button>
          <button
            type="button"
            className={styles.miniCopy}
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-label="Expand listening controls"
          >
            <strong>{state.active.title}</strong>
            <span>{state.active.artist ?? "Complete Clergyman"}</span>
          </button>
          <span className={styles.miniTime}>
            {durationLabel(state.currentTime)} / {durationLabel(state.duration)}
          </span>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => skip(-10)}
            aria-label="Back 10 seconds"
          >
            ↶10
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => skip(10)}
            aria-label="Forward 10 seconds"
          >
            10↷
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Close audio player"
            onClick={close}
          >
            ×
          </button>
          {expanded && (
            <div className={styles.expanded}>
              <strong>{state.active.title}</strong>
              <input
                type="range"
                aria-label="Listening position"
                min={0}
                max={state.duration || 1}
                value={state.currentTime}
                onChange={(e) => seek(Number(e.target.value))}
              />
              <span>
                {durationLabel(state.currentTime)} /{" "}
                {durationLabel(state.duration)}
              </span>
              <select
                aria-label="Listening speed"
                value={state.playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
              >
                {[0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
              {state.error && <span role="alert">{state.error}</span>}
            </div>
          )}
        </aside>
      ) : null}
    </AudioPlaybackContext.Provider>
  );
}
