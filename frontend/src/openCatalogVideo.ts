import { openLocalMediaFile } from "./api";
import { globalMusicPause } from "./globalMusicPlayer";
import {
  franchiseNameFromMediaPath,
  moduleFromMediaPath,
  trackModuleActivity,
} from "./moduleActivity";
import {
  getLocalVideoOpener,
  isYoutubePlayUrl,
  openInAppVideo,
  type LocalVideoPlaylistItem,
} from "./utils/videoMedia";

export type CatalogVideoActivity = {
  title?: string | null;
  entityId?: string | null;
  franchiseId?: string | null;
  franchiseTitle?: string | null;
  coverUrl?: string | null;
  /** Series leaf / subseries folder id for Wrapped → leaf navigation. */
  groupId?: string | null;
  groupTitle?: string | null;
  vibeKey?: string | null;
  vibeLabel?: string | null;
};

/** Extract media-root-relative path from /api/media/file or open-local URLs. */
export function mediaPathFromOpenUrl(url: string): string | null {
  const trimmed = (url || "").trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed, window.location.origin);
    if (
      u.pathname.includes("/api/media/file") ||
      u.pathname.includes("/api/media/open-local")
    ) {
      const path = u.searchParams.get("path");
      return path?.trim() || null;
    }
  } catch {
    /* ignore */
  }
  const m = trimmed.match(/[?&]path=([^&]+)/);
  if (m) {
    try {
      return decodeURIComponent(m[1]).trim() || null;
    } catch {
      return m[1].trim() || null;
    }
  }
  return null;
}

function isExternalHttp(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const u = new URL(url, window.location.origin);
    return !u.pathname.includes("/api/media/");
  } catch {
    return true;
  }
}

export function fileUrlForPath(path: string): string {
  return `/api/media/file?path=${encodeURIComponent(path)}`;
}

function openInBrowserTab(url: string): void {
  window.open(url, "_blank", "noopener,noreferrer");
}

function seriesLeafFromPath(path: string): { id: string; title: string } | null {
  const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length < 4 || parts[0].toLowerCase() !== "series") return null;
  const raw = parts[3];
  if (!raw) return null;
  const title =
    raw.replace(/^\d{4}(?:\.\d{2}(?:\.\d{2})?)?\.\s*/, "").trim() || raw;
  return { id: raw, title };
}

function recordCatalogPlayback(
  path: string | null,
  activity?: CatalogVideoActivity | null
): void {
  if (!path) return;
  const mod = moduleFromMediaPath(path);
  if (mod !== "series" && mod !== "movies") return;
  const franchiseTitle =
    activity?.franchiseTitle || franchiseNameFromMediaPath(path);
  const leaf =
    mod === "series" && !activity?.groupId && !activity?.groupTitle
      ? seriesLeafFromPath(path)
      : null;
  trackModuleActivity({
    module: mod,
    entity_kind: mod === "series" ? "episode" : "film",
    entity_id: (activity?.entityId || path).trim(),
    title: activity?.title || undefined,
    path,
    franchise_id: activity?.franchiseId || franchiseTitle || undefined,
    franchise_title: franchiseTitle || undefined,
    cover_url: activity?.coverUrl || undefined,
    group_id: activity?.groupId || leaf?.id || undefined,
    group_title: activity?.groupTitle || leaf?.title || undefined,
    vibe_key: activity?.vibeKey || undefined,
    vibe_label: activity?.vibeLabel || undefined,
  });
}

function activityMeta(activity?: CatalogVideoActivity | null) {
  return {
    title: activity?.title || null,
    artist: activity?.groupTitle || activity?.franchiseTitle || null,
    artworkUrl: activity?.coverUrl || null,
  };
}

/**
 * Open a Movies/Series catalog video.
 * - playLocally: OS associated app via open-local (falls back to in-app / tab).
 * - otherwise: in-app overlay (YouTube embed or HTML video); unplayable → OS when path known.
 * Records Series/Movies Wrapped activity on local playback start.
 */
export async function openCatalogVideo(opts: {
  openUrl?: string | null;
  playPath?: string | null;
  playLocally: boolean;
  activity?: CatalogVideoActivity | null;
  playlist?: LocalVideoPlaylistItem[];
  playlistIndex?: number;
}): Promise<void> {
  const url = (opts.openUrl || "").trim();
  const playPath = (opts.playPath || "").trim() || null;
  if (!url && !playPath) return;

  const meta = activityMeta(opts.activity);
  const playlist = opts.playlist;
  const playlistIndex = opts.playlistIndex;

  if (url && isExternalHttp(url)) {
    globalMusicPause();
    if (!opts.playLocally) {
      const opened = openInAppVideo({
        url,
        ...meta,
        playlist,
        playlistIndex,
      });
      if (opened) return;
    }
    openInBrowserTab(url);
    return;
  }

  const path = playPath || (url ? mediaPathFromOpenUrl(url) : null);
  recordCatalogPlayback(path, opts.activity);

  if (opts.playLocally && path) {
    globalMusicPause();
    try {
      await openLocalMediaFile(path);
      return;
    } catch {
      /* fall through to in-app / tab */
    }
  }

  const streamUrl =
    path
      ? fileUrlForPath(path)
      : url && !url.includes("/api/media/open-local")
        ? url
        : path
          ? fileUrlForPath(path)
          : "";
  if (!streamUrl && !path) return;

  const playUrl = streamUrl || (path ? fileUrlForPath(path) : url);
  if (
    openInAppVideo({
      url: playUrl,
      mediaPath: path,
      ...meta,
      playlist,
      playlistIndex,
    })
  ) {
    return;
  }

  // Host missing — last resort browser tab.
  globalMusicPause();
  if (playUrl) openInBrowserTab(playUrl);
}

/** Build a prev/next playlist from catalog open URLs / play paths. */
export function catalogVideoPlaylistItem(opts: {
  openUrl?: string | null;
  playPath?: string | null;
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  artworkUrl?: string | null;
  releaseDate?: string | null;
}): LocalVideoPlaylistItem | null {
  const playPath = (opts.playPath || "").trim() || null;
  const openUrl = (opts.openUrl || "").trim();
  const path = playPath || (openUrl ? mediaPathFromOpenUrl(openUrl) : null);
  let url = "";
  if (path) url = fileUrlForPath(path);
  else if (openUrl) url = openUrl;
  if (!url) return null;
  return {
    url,
    mediaPath: path,
    title: opts.title || null,
    artist: opts.artist || null,
    album: opts.album || null,
    artworkUrl: opts.artworkUrl || null,
    releaseDate: opts.releaseDate || null,
  };
}

export { getLocalVideoOpener, isYoutubePlayUrl };
