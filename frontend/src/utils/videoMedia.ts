import { formatTrackDate } from "../formatDate";
import { globalMusicPause } from "../globalMusicPlayer";
import type { TrackYoutubeVideo } from "../types";
import { youtubeEmbedUrl, youtubeVideoId } from "./youtube";

export function localVideoOpenUrl(localPath: string): string {
  const trimmed = localPath.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/api/")) return trimmed;
  return `/api/media/file?path=${encodeURIComponent(trimmed)}`;
}

export function videoOpenUrl(video: TrackYoutubeVideo): string {
  const local = video.local_path?.trim();
  if (local) return localVideoOpenUrl(local);
  return video.url.trim();
}

export function hasPlayableVideo(video: TrackYoutubeVideo): boolean {
  return Boolean(videoOpenUrl(video));
}

/** Normalize dd/mm/yyyy, yyyy, or ISO to YYYY-MM-DD for storage. */
export function normalizeVideoDateInput(raw: string | null | undefined): string {
  const t = (raw ?? "").trim();
  if (!t) return "";
  const dmy = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  if (/^\d{4}$/.test(t)) return `${t}-01-01`;
  const iso = t.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (iso) {
    const [, y, m, d] = iso;
    return d ? `${y}-${m}-${d}` : `${y}-${m}-01`;
  }
  return t;
}

export function displayVideoDate(raw: string | null | undefined): string {
  if (!raw?.trim()) return "";
  const iso = normalizeVideoDateInput(raw);
  return formatTrackDate(iso) ?? raw.trim();
}

export function videoDateMeta(video: TrackYoutubeVideo): string {
  const raw = video.release_date ?? video.release_year;
  if (raw == null || !String(raw).trim()) return "";
  return normalizeVideoDateInput(String(raw));
}

/** Playlist date column: always YYYY-MM-DD when possible. */
export function formatVideoDateIso(raw: string | null | undefined): string {
  if (!raw?.trim()) return "";
  return normalizeVideoDateInput(raw);
}

export type LocalVideoPlaylistItem = {
  url: string;
  /** Media-root-relative path for OS-player fallback when browser decode fails. */
  mediaPath?: string | null;
  title?: string | null;
  /** Show / franchise / artist name. */
  artist?: string | null;
  /** Season, "Trailer", "Opening", album, etc. */
  album?: string | null;
  artworkUrl?: string | null;
  director?: string | null;
  releaseDate?: string | null;
};

export type LocalVideoRequest = LocalVideoPlaylistItem & {
  /** Full list for prev/next (row order of the list that opened the player). */
  playlist?: LocalVideoPlaylistItem[];
  playlistIndex?: number;
};

type LocalVideoOpener = ((req: LocalVideoRequest) => void) | null;

let localVideoOpener: LocalVideoOpener = null;

export function setLocalVideoOpener(handler: LocalVideoOpener): void {
  localVideoOpener = handler;
}

export function getLocalVideoOpener(): LocalVideoOpener {
  return localVideoOpener;
}

export function isYoutubePlayUrl(url: string): boolean {
  const trimmed = url.trim();
  return Boolean(
    youtubeVideoId(trimmed) ||
      trimmed.includes("youtube.com") ||
      trimmed.includes("youtu.be")
  );
}

/** Open the shared in-app overlay; pauses music. Returns false if host missing. */
export function openInAppVideo(
  req: LocalVideoRequest,
  onBeforeOpen?: () => void
): boolean {
  if (!localVideoOpener) return false;
  onBeforeOpen?.();
  globalMusicPause();
  localVideoOpener(req);
  return true;
}

export function openTrackVideo(
  url: string,
  onBeforeOpen?: () => void,
  meta?: Omit<LocalVideoRequest, "url"> | null
): void {
  const trimmed = url.trim();
  if (!trimmed) return;

  const req: LocalVideoRequest = {
    url: trimmed.startsWith("/") || /^https?:\/\//i.test(trimmed)
      ? trimmed
      : isYoutubePlayUrl(trimmed)
        ? trimmed
        : localVideoOpenUrl(trimmed),
    title: meta?.title,
    artist: meta?.artist,
    album: meta?.album,
    artworkUrl: meta?.artworkUrl,
    director: meta?.director,
    releaseDate: meta?.releaseDate,
    mediaPath: meta?.mediaPath,
    playlist: meta?.playlist,
    playlistIndex: meta?.playlistIndex,
  };

  if (openInAppVideo(req, onBeforeOpen)) return;

  onBeforeOpen?.();
  globalMusicPause();
  if (isYoutubePlayUrl(trimmed)) {
    const id = youtubeVideoId(trimmed);
    if (id) {
      window.open(
        `https://www.youtube.com/watch?v=${encodeURIComponent(id)}&autoplay=1`,
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }
  }
  window.open(
    req.url.startsWith("http") || req.url.startsWith("/")
      ? req.url
      : trimmed,
    "_blank",
    "noopener,noreferrer"
  );
}

export function trackYoutubeVideos(track: {
  youtube_url?: string | null;
  youtube_videos?: TrackYoutubeVideo[] | null;
} | null | undefined): TrackYoutubeVideo[] {
  if (!track) return [];
  const fromList = (track.youtube_videos ?? []).filter((video) =>
    hasPlayableVideo(video)
  );
  if (fromList.length > 0) {
    return [...fromList].sort((a, b) => {
      const aLocal = Boolean(a.local_path?.trim());
      const bLocal = Boolean(b.local_path?.trim());
      if (aLocal !== bLocal) return aLocal ? -1 : 1;
      if (a.primary && !b.primary) return -1;
      if (b.primary && !a.primary) return 1;
      return 0;
    });
  }
  if (
    track.youtube_url &&
    (youtubeVideoId(track.youtube_url) ||
      track.youtube_url.startsWith("/api/") ||
      /^https?:\/\//i.test(track.youtube_url))
  ) {
    return [{ url: track.youtube_url, label: "Official video", primary: true }];
  }
  return [];
}

/** Web-only URLs on a music-video playlist row (local file is separate). */
export function trackWebVideos(track: {
  youtube_url?: string | null;
  youtube_videos?: TrackYoutubeVideo[] | null;
  local_video_path?: string | null;
} | null | undefined): TrackYoutubeVideo[] {
  if (!track) return [];
  const fromList = (track.youtube_videos ?? []).filter(
    (v) => Boolean(v.url?.trim()) && !v.local_path?.trim()
  );
  if (fromList.length > 0) return fromList;
  const url = track.youtube_url?.trim();
  if (url && !track.local_video_path?.trim() && /^https?:\/\//i.test(url)) {
    return [{ url, label: "Web video", primary: true }];
  }
  if (url && track.local_video_path?.trim() && /^https?:\/\//i.test(url)) {
    return [{ url, label: "Web video", primary: true }];
  }
  return fromList;
}

export { youtubeEmbedUrl, youtubeVideoId };
