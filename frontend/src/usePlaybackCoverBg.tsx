import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import MediaBeatFx from "./components/music/MediaBeatFx";
import {
  getDashPreviewBackdrop,
  subscribeDashPreviewBackdrop,
} from "./dashPreviewController";
import { getGlobalMusicAudioElement } from "./globalMusicPlayer";
import { useBeatPulse } from "./useBeatPulse";

const BG_FADE_MS = 360;

export type PlaybackCoverLayers = {
  current: string | undefined;
  outgoing: string | undefined;
  /** New current should run fade-in (hover in / cover change). */
  fadeIn: boolean;
};

/** Crossfade cover backdrop while audio/preview is active; fades out on clear. */
export function usePlaybackCoverBg(
  playing: boolean,
  coverUrl: string | null | undefined,
  previewBackdrop?: string | null
): {
  showBg: boolean;
  layers: PlaybackCoverLayers;
} {
  const playbackBgUrl = previewBackdrop
    ? previewBackdrop
    : playing && coverUrl
      ? coverUrl
      : undefined;
  const [layers, setLayers] = useState<PlaybackCoverLayers>(() => ({
    current: undefined,
    outgoing: undefined,
    fadeIn: false,
  }));
  const prevRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const next = playbackBgUrl || undefined;
    if (next === prevRef.current) return;

    if (!next) {
      // Fade out whatever is showing; keep stack mounted until animation ends.
      const outgoing = prevRef.current;
      prevRef.current = undefined;
      if (!outgoing) {
        setLayers({ current: undefined, outgoing: undefined, fadeIn: false });
        return;
      }
      setLayers({ current: undefined, outgoing, fadeIn: false });
      const t = window.setTimeout(() => {
        setLayers((s) =>
          s.outgoing === outgoing && !s.current
            ? { current: undefined, outgoing: undefined, fadeIn: false }
            : s
        );
      }, BG_FADE_MS);
      return () => window.clearTimeout(t);
    }

    const outgoing = prevRef.current;
    prevRef.current = next;
    setLayers({ current: next, outgoing, fadeIn: true });
    const t = window.setTimeout(() => {
      setLayers((s) =>
        s.current === next
          ? { current: s.current, outgoing: undefined, fadeIn: false }
          : s
      );
    }, BG_FADE_MS);
    return () => window.clearTimeout(t);
  }, [playbackBgUrl]);

  return {
    showBg: Boolean(layers.current || layers.outgoing),
    layers,
  };
}

function coverLayerClass(
  kind: "current" | "outgoing",
  fadeIn: boolean
): string {
  if (kind === "outgoing") {
    return "artist-page__bg artist-page__bg--visible artist-page__bg--out";
  }
  return `artist-page__bg artist-page__bg--visible${
    fadeIn ? " artist-page__bg--in" : ""
  }`;
}

/** Cover stack + beat FX matching Music Home playback atmosphere. */
export function PlaybackCoverAtmosphere({
  playing,
  hasSrc: _hasSrc,
  coverUrl,
}: {
  playing: boolean;
  hasSrc: boolean;
  coverUrl: string | null | undefined;
}) {
  const previewBackdrop = useSyncExternalStore(
    subscribeDashPreviewBackdrop,
    getDashPreviewBackdrop,
    () => null
  );
  const { showBg, layers } = usePlaybackCoverBg(
    playing,
    coverUrl,
    previewBackdrop
  );
  if (showBg) {
    return (
      <div className="artist-page__bg-stack" aria-hidden>
        {layers.outgoing ? (
          <div
            className={coverLayerClass("outgoing", false)}
            style={{ backgroundImage: `url("${layers.outgoing}")` }}
          />
        ) : null}
        {layers.current ? (
          <div
            className={coverLayerClass("current", layers.fadeIn)}
            style={{ backgroundImage: `url("${layers.current}")` }}
          />
        ) : null}
        <MediaBeatFx />
      </div>
    );
  }
  // Keep FX mounted so dash-card preview pulses can light the page even when
  // the main player is idle.
  void _hasSrc;
  return <MediaBeatFx />;
}

export function moduleHomePlaybackClassNames(opts: {
  backdrop?: boolean;
  showPlaybackBg?: boolean;
  hasSrc?: boolean;
  playing?: boolean;
}): string {
  const showBg = Boolean(opts.showPlaybackBg);
  return `${opts.backdrop || showBg ? " music-module--backdrop" : ""}${
    opts.hasSrc || opts.playing ? " music-module--beat-ready" : ""
  }${opts.playing ? " music-module--playing" : ""}`;
}

/** Drive page-wide beat CSS vars from the global player on module homes. */
export function useModuleHomeBeatPulse(opts: {
  enabled: boolean;
  playing: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  audioRef.current = getGlobalMusicAudioElement();
  useBeatPulse(audioRef, opts.enabled, opts.playing);
}
