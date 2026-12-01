import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { openLocalMediaFile } from "../api";
import {
  clearNowPlaying,
  setNowPlaying,
  type NowPlayingInfo,
} from "../mediaSession";
import { setLocalVideoOpen } from "../localVideoGate";
import {
  displayVideoDate,
  getLocalVideoOpener,
  setLocalVideoOpener,
  youtubeEmbedUrl,
  youtubeVideoId,
  type LocalVideoRequest,
} from "../utils/videoMedia";
import ModalPortal from "./ModalPortal";

function metaSecondLine(req: LocalVideoRequest): string {
  const artist = (req.artist || "").trim();
  const album = (req.album || "").trim();
  const director = (req.director || "").trim();
  const date =
    displayVideoDate(req.releaseDate) || (req.releaseDate || "").trim();
  const extras: string[] = [];
  if (album) extras.push(album);
  if (director) extras.push(director);
  if (date) extras.push(date);
  if (!artist && extras.length === 0) return "";
  if (!extras.length) return artist;
  if (!artist) return extras.join(" · ");
  return `${artist} · ${extras.join(" · ")}`;
}

async function fallbackOpen(req: LocalVideoRequest): Promise<void> {
  const path = (req.mediaPath || "").trim();
  if (path) {
    try {
      await openLocalMediaFile(path);
      return;
    } catch {
      /* fall through */
    }
  }
  const url = (req.url || "").trim();
  if (!url) return;
  const yt = youtubeVideoId(url);
  if (yt) {
    window.open(
      `https://www.youtube.com/watch?v=${encodeURIComponent(yt)}&autoplay=1`,
      "_blank",
      "noopener,noreferrer"
    );
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

function requestElementFullscreen(el: HTMLElement): Promise<void> {
  const anyEl = el as HTMLElement & {
    webkitRequestFullscreen?: () => void;
    msRequestFullscreen?: () => void;
  };
  try {
    if (typeof el.requestFullscreen === "function") {
      return el.requestFullscreen();
    }
    if (typeof anyEl.webkitRequestFullscreen === "function") {
      anyEl.webkitRequestFullscreen();
      return Promise.resolve();
    }
    if (typeof anyEl.msRequestFullscreen === "function") {
      anyEl.msRequestFullscreen();
      return Promise.resolve();
    }
  } catch {
    /* unsupported / blocked */
  }
  return Promise.resolve();
}

function exitDocumentFullscreen(): void {
  const doc = document as Document & {
    webkitExitFullscreen?: () => void;
    webkitFullscreenElement?: Element | null;
    msExitFullscreen?: () => void;
    msFullscreenElement?: Element | null;
  };
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      doc.webkitExitFullscreen();
      return;
    }
    if (doc.msFullscreenElement && doc.msExitFullscreen) {
      doc.msExitFullscreen();
    }
  } catch {
    /* ignore */
  }
}

/**
 * Shared fullscreen player for library files, remote http(s), and YouTube.
 * Media Session metadata for file playback; unplayable files fall back to OS.
 * Requests browser fullscreen on open when the browser allows it.
 */
export default function LocalVideoPlayerHost() {
  const [req, setReq] = useState<LocalVideoRequest | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const reqRef = useRef<LocalVideoRequest | null>(null);
  const wasOpenRef = useRef(false);
  const fullscreenTriedRef = useRef(false);
  const fallbackBusy = useRef(false);
  reqRef.current = req;

  useEffect(() => {
    const prev = getLocalVideoOpener();
    setLocalVideoOpener((next) => {
      fallbackBusy.current = false;
      setReq(next);
    });
    return () => setLocalVideoOpener(prev);
  }, []);

  useEffect(() => {
    setLocalVideoOpen(Boolean(req));
    return () => setLocalVideoOpen(false);
  }, [req]);

  useLayoutEffect(() => {
    if (!req) {
      if (wasOpenRef.current) exitDocumentFullscreen();
      wasOpenRef.current = false;
      fullscreenTriedRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (!justOpened) return;
    const el = rootRef.current;
    if (!el) return;
    fullscreenTriedRef.current = true;
    void requestElementFullscreen(el).catch(() => {});
  }, [req]);

  const tryFullscreenAgain = () => {
    const el = rootRef.current;
    if (!el || document.fullscreenElement) return;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (doc.webkitFullscreenElement) return;
    void requestElementFullscreen(el).catch(() => {});
  };

  useEffect(() => {
    if (!req) {
      clearNowPlaying();
      return;
    }
    if (youtubeVideoId(req.url)) {
      clearNowPlaying();
      return;
    }
    const publish = (el: HTMLVideoElement | null) => {
      if (!el) return;
      const info: NowPlayingInfo = {
        title: req.title || "Video",
        artist: req.artist || null,
        album: req.album || null,
        artworkUrl: req.artworkUrl || null,
      };
      setNowPlaying(info, {
        element: el,
        handlers: {
          play: () => void el.play().catch(() => {}),
          pause: () => el.pause(),
          seekTo: (seconds) => {
            el.currentTime = seconds;
          },
        },
      });
    };
    publish(videoRef.current);
    return () => {
      clearNowPlaying();
    };
  }, [req]);

  if (!req) return null;

  const playlist = req.playlist ?? [];
  const index = req.playlistIndex ?? -1;
  const hasPrev = index > 0;
  const hasNext = index >= 0 && index < playlist.length - 1;
  const secondLine = metaSecondLine(req);
  const embed = youtubeEmbedUrl(req.url);

  const goTo = (nextIndex: number) => {
    const item = playlist[nextIndex];
    if (!item?.url) return;
    fallbackBusy.current = false;
    setReq({
      ...item,
      playlist,
      playlistIndex: nextIndex,
    });
  };

  const close = () => {
    exitDocumentFullscreen();
    setReq(null);
  };

  const handleMediaError = () => {
    if (fallbackBusy.current || !reqRef.current) return;
    fallbackBusy.current = true;
    const current = reqRef.current;
    exitDocumentFullscreen();
    void fallbackOpen(current).finally(() => {
      setReq(null);
    });
  };

  return (
    <ModalPortal onClose={close}>
      <div
        ref={rootRef}
        className="local-video-player"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="local-video-player__close"
          aria-label="Close"
          onClick={close}
        >
          ×
        </button>
        {hasPrev ? (
          <button
            type="button"
            className="local-video-player__nav local-video-player__nav--prev"
            aria-label="Previous video"
            onClick={() => goTo(index - 1)}
          >
            ‹
          </button>
        ) : null}
        {hasNext ? (
          <button
            type="button"
            className="local-video-player__nav local-video-player__nav--next"
            aria-label="Next video"
            onClick={() => goTo(index + 1)}
          >
            ›
          </button>
        ) : null}
        {embed ? (
          <iframe
            key={embed}
            className="local-video-player__embed"
            src={embed}
            title={req.title || "YouTube video"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <video
            key={req.url}
            ref={(el) => {
              videoRef.current = el;
              if (!el || !reqRef.current) return;
              if (youtubeVideoId(reqRef.current.url)) return;
              const info: NowPlayingInfo = {
                title: reqRef.current.title || "Video",
                artist: reqRef.current.artist || null,
                album: reqRef.current.album || null,
                artworkUrl: reqRef.current.artworkUrl || null,
              };
              setNowPlaying(info, {
                element: el,
                handlers: {
                  play: () => void el.play().catch(() => {}),
                  pause: () => el.pause(),
                  seekTo: (seconds) => {
                    el.currentTime = seconds;
                  },
                },
              });
            }}
            className="local-video-player__video"
            src={req.url}
            controls
            autoPlay
            playsInline
            onPlaying={tryFullscreenAgain}
            onError={handleMediaError}
          />
        )}
        <div className="local-video-player__meta">
          <p className="local-video-player__title">{req.title || "Video"}</p>
          {secondLine ? (
            <p className="local-video-player__artist">
              {req.artist?.trim() ? (
                <>
                  <span className="local-video-player__artist-name">
                    {req.artist.trim()}
                  </span>
                  {(req.album?.trim() ||
                    req.director?.trim() ||
                    req.releaseDate?.trim()) && (
                    <span className="local-video-player__artist-extra">
                      {" · "}
                      {[
                        req.album?.trim(),
                        req.director?.trim(),
                        displayVideoDate(req.releaseDate) ||
                          req.releaseDate?.trim(),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </>
              ) : (
                secondLine
              )}
            </p>
          ) : null}
        </div>
      </div>
    </ModalPortal>
  );
}
