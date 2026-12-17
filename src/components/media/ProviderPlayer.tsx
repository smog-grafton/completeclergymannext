"use client";

import { useEffect, useRef, useState } from "react";
import type { PlaybackSource } from "./types";
import { useAudioPlayback } from "./AudioPlaybackProvider";
import styles from "./media-player.module.css";

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
    YT: typeof YT;
  }
}

let youtube: Promise<typeof YT> | undefined;
function youtubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return (youtube ??= new Promise<typeof YT>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT);
    };
    script.onerror = () => {
      youtube = undefined;
      reject(new Error("YouTube could not load."));
    };
    document.head.appendChild(script);
  }));
}

export function ProviderPlayer({
  source,
  title,
}: {
  source: PlaybackSource;
  title: string;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("Loading video…");
  const { pause } = useAudioPlayback();
  const stopAudio = useRef(pause);
  useEffect(() => {
    stopAudio.current = pause;
  }, [pause]);
  const id = source.providerId;
  const isYoutube = source.provider === "youtube";
  useEffect(() => {
    const root = mount.current;
    if (!root || !id) return;
    let alive = true;
    let destroy: (() => void) | undefined;
    setError("");
    setStatus("Loading video…");
    const fail = (text: string) => {
      if (alive) {
        setStatus("");
        setError(text);
      }
    };
    const timeout = window.setTimeout(
      () => fail("The video service took too long to respond."),
      18000,
    );
    const ready = () => {
      clearTimeout(timeout);
      if (alive) {
        setStatus("Ready");
        setError("");
      }
    };
    const play = () => {
      if (alive) {
        stopAudio.current();
        setStatus("Playing");
      }
    };
    async function load() {
      if (!root || !id) return;
      if (isYoutube) {
        const api = await youtubeApi();
        if (!alive) return;
        const frame = document.createElement("iframe");
        frame.src =
          "https://www.youtube-nocookie.com/embed/" +
          encodeURIComponent(id) +
          "?" +
          new URLSearchParams({
            enablejsapi: "1",
            origin: location.origin,
            playsinline: "1",
            rel: "0",
          });
        frame.title = title;
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allow =
          "autoplay; encrypted-media; fullscreen; picture-in-picture";
        frame.allowFullscreen = true;
        root.replaceChildren(frame);
        const player = new api.Player(frame, {
          events: {
            onReady: ready,
            onStateChange: ({ data }) => {
              if (data === api.PlayerState.PLAYING) play();
              if (data === api.PlayerState.PAUSED) setStatus("Paused");
              if (data === api.PlayerState.ENDED) setStatus("Ended");
            },
            onError: ({ data }) => {
              clearTimeout(timeout);
              fail(
                [101, 150].includes(data)
                  ? "The publisher has disabled playback on other websites."
                  : data === 100
                    ? "This YouTube video is private or has been removed."
                    : "YouTube could not play this video here.",
              );
            },
          },
        });
        destroy = () => player.destroy();
      } else {
        const { default: Vimeo } = await import("@vimeo/player");
        if (!alive) return;
        const embed = document.createElement("iframe");
        embed.src =
          "https://player.vimeo.com/video/" +
          encodeURIComponent(id) +
          "?dnt=1&playsinline=1";
        embed.title = title;
        embed.allow =
          "autoplay; fullscreen; picture-in-picture; encrypted-media";
        embed.allowFullscreen = true;
        root.replaceChildren(embed);
        const player = new Vimeo(embed);
        destroy = () => {
          void player.destroy();
        };
        player.on("play", play);
        player.on("pause", () => setStatus("Paused"));
        player.on("ended", () => setStatus("Ended"));
        player.on("error", ({ name }) =>
          fail(
            name === "PrivacyError"
              ? "This Vimeo video is private or restricted to another website."
              : "Vimeo could not play this video here.",
          ),
        );
        await player.ready();
        ready();
        const frame = root.querySelector("iframe");
        if (frame) frame.title = title;
      }
    }
    void load().catch(() => {
      clearTimeout(timeout);
      fail(
        "The video service is unavailable. Check your connection and try again.",
      );
    });
    return () => {
      alive = false;
      clearTimeout(timeout);
      destroy?.();
      root.replaceChildren();
    };
  }, [attempt, id, isYoutube, title]);
  return (
    <>
      <div
        className={styles.providerShell}
        ref={mount}
        hidden={Boolean(error)}
      />
      <span role="status" className={styles.screenReaderMedia}>
        {status}
      </span>
      {error && (
        <div className={styles.problem} role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setAttempt((v) => v + 1)}>
            Try again
          </button>{" "}
          <a
            href={
              isYoutube
                ? "https://www.youtube.com/watch?v=" + id
                : "https://vimeo.com/" + id
            }
            target="_blank"
            rel="noreferrer"
          >
            Open on {isYoutube ? "YouTube" : "Vimeo"} ↗
          </a>
        </div>
      )}
    </>
  );
}
