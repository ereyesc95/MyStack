import {
  authHeaders,
  forceProfileReauth,
  isProfileAuthFailure,
  type ProfileUser,
} from "./auth";
import type {
  AlbumCard,
  ArtistCard,
  Band,
  FilterOptions,
  FranchiseMediaEntry,
  Health,
  MbArtistMatch,
  MediaRelatedPayload,
  MusicDashboard,
  PlaylistTrack,
  PlaylistSnapshotMeta,
  SeriesCatalogPayload,
  SeriesDashboard,
  SeriesFilterOptions,
  SeriesFolderDetail,
  SeriesFranchiseDetail,
  SeriesGalleryPayload,
  SeriesOverview,
  SeriesCastMember,
  SeriesRelatedShow,
  UserPlaylist,
} from "./types";
import { EMPTY_DASHBOARD } from "./types";

const API = "/api";
const FETCH_TIMEOUT_MS = 30_000;
const LONG_RUNNING_TIMEOUT_MS = 180_000;

async function errorMessageFromResponse(res: Response): Promise<string> {
  const text = await res.text();
  let message = text || res.statusText;
  try {
    const parsed = JSON.parse(text) as { detail?: unknown };
    if (typeof parsed.detail === "string" && parsed.detail.trim()) {
      message = parsed.detail.trim();
    } else if (
      parsed.detail &&
      typeof parsed.detail === "object" &&
      typeof (parsed.detail as { message?: unknown }).message === "string"
    ) {
      message = String((parsed.detail as { message: string }).message).trim();
    }
  } catch {
    /* plain text body */
  }
  if (
    res.status === 502 ||
    res.status === 503 ||
    res.status === 504 ||
    /econnrefused/i.test(message) ||
    /proxy error/i.test(message)
  ) {
    return "Application not running. Check and try again";
  }
  if (/^internal server error$/i.test(message.trim())) {
    // Vite's /api proxy often surfaces ECONNREFUSED as a bare 500.
    return "Application not running. Check and try again";
  }
  return message;
}

async function request<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const externalSignal = init?.signal;
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  let res: Response;
  const headers = new Headers(init?.headers);
  for (const [k, v] of Object.entries(authHeaders())) {
    // Explicit Authorization (e.g. profile-mgmt token) wins over stored session.
    if (!headers.has(k)) headers.set(k, v);
  }
  try {
    res = await fetch(url, { ...init, headers, signal: controller.signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      // Caller cancelled (navigation) — let them ignore without a scary toast.
      if (!timedOut && externalSignal?.aborted) throw e;
      if (timedOut) {
        throw new Error("Request timed out. Check and try again");
      }
      // Browser/proxy aborted without our timeout — usually a dead backend.
      throw new Error("Application not running. Check and try again");
    }
    if (e instanceof TypeError) {
      throw new Error("Application not running. Check and try again");
    }
    throw e;
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromCaller);
  }
  if (!res.ok) {
    const message = await errorMessageFromResponse(res);
    if (isProfileAuthFailure(res.status, message)) {
      forceProfileReauth();
    }
    throw new Error(message);
  }
  return res.json();
}

/** Shared auth-aware failure for ad-hoc fetch() helpers outside request(). */
async function throwIfNotOk(res: Response): Promise<void> {
  if (res.ok) return;
  const message = await errorMessageFromResponse(res);
  if (isProfileAuthFailure(res.status, message)) {
    forceProfileReauth();
  }
  throw new Error(message);
}

export async function fetchHealth(): Promise<Health> {
  return request(`${API}/health`);
}

export async function fetchProfiles(): Promise<ProfileUser[]> {
  return request(`${API}/auth/profiles`);
}

export type WelcomeAmbientPhotocard = {
  id: string;
  orientation: "portrait" | "landscape";
  module?: string | null;
  front_url: string;
  back_url: string;
};

export type ScreensaverSlide = {
  id: string;
  url: string;
  kind: "image" | "video";
  label: string;
  icon_url?: string | null;
  logo_url?: string | null;
  module?: string;
  filename?: string;
};

export async function fetchScreensaverPlaylist(params: {
  module: string;
  scope?: string;
  orientation: "portrait" | "landscape";
  bandId?: number | null;
  franchise?: string | null;
  limit?: number;
}): Promise<{
  slides: ScreensaverSlide[];
  total: number;
  orientation: string;
}> {
  const q = new URLSearchParams({
    module: params.module,
    scope: params.scope || "home",
    orientation: params.orientation,
  });
  if (params.bandId != null) q.set("band_id", String(params.bandId));
  if (params.franchise) q.set("franchise", params.franchise);
  if (params.limit != null) q.set("limit", String(params.limit));
  return request(`${API}/screensaver/playlist?${q}`);
}

export async function fetchWelcomeAmbientPhotocards(
  orientation: "portrait" | "landscape",
  limit = 32
): Promise<{
  orientation: "portrait" | "landscape";
  total: number;
  items: WelcomeAmbientPhotocard[];
}> {
  return request(
    `${API}/welcome/ambient-photocards?orientation=${encodeURIComponent(
      orientation
    )}&limit=${limit}`
  );
}

export async function selectProfile(
  userId: number,
  password?: string
): Promise<ProfileUser> {
  return request(`${API}/auth/profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, password: password ?? null }),
  });
}

export type AdminGateResult = {
  mode: "manage" | "app";
  token: string;
  nsfw_unlocked: boolean;
  user?: ProfileUser | null;
};

export async function adminGate(password: string): Promise<AdminGateResult> {
  return request(`${API}/auth/admin-gate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
}

function mgmtHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

export async function fetchProfileMgmtProfiles(
  token: string
): Promise<ProfileUser[]> {
  return request(`${API}/auth/profile-mgmt/profiles`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updateProfileMgmtProfile(
  token: string,
  userId: number,
  body: { display_name?: string; avatar?: string | null }
): Promise<ProfileUser> {
  return request(`${API}/auth/profile-mgmt/profiles/${userId}`, {
    method: "PATCH",
    headers: mgmtHeaders(token),
    body: JSON.stringify(body),
  });
}

export async function uploadProfileMgmtAvatar(
  token: string,
  userId: number,
  file: File
): Promise<ProfileUser> {
  const form = new FormData();
  form.append("file", file);
  return request(`${API}/auth/profile-mgmt/profiles/${userId}/avatar`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
}

export async function wipeProfileMgmtProfile(
  token: string,
  userId: number
): Promise<ProfileUser> {
  return request(`${API}/auth/profile-mgmt/profiles/${userId}/wipe`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updateProfile(
  body: {
    display_name?: string;
    avatar?: string | null;
    /** Required when saving the Admin profile. */
    password?: string;
  },
  userId?: number
): Promise<ProfileUser> {
  const path =
    userId != null
      ? `${API}/auth/profiles/${userId}`
      : `${API}/auth/profile`;
  return request(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function uploadProfileAvatar(
  file: File,
  userId?: number
): Promise<ProfileUser> {
  const form = new FormData();
  form.append("file", file);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) {
    headers.set(k, v);
  }
  const path =
    userId != null
      ? `${API}/auth/profiles/${userId}/avatar`
      : `${API}/auth/profile/avatar`;
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers,
      body: form,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
  await throwIfNotOk(res);
  return res.json();
}

export async function fetchSession(): Promise<{
  user: ProfileUser | null;
  token: string | null;
  media_server_url: string;
}> {
  return request(`${API}/auth/session`);
}

export async function logoutProfile(): Promise<void> {
  await request(`${API}/auth/logout`, { method: "POST" });
}

export async function fetchMusicDashboard(): Promise<MusicDashboard> {
  try {
    return await request(`${API}/music/dashboard`);
  } catch {
    return EMPTY_DASHBOARD;
  }
}

export type MusicDashPreviewQuery = {
  kind: "track" | "artist" | "release" | "genre" | "country";
  path?: string | null;
  artist_id?: number | null;
  release_id?: string | null;
  folder_path?: string | null;
  genre_id?: number | null;
  country_id?: number | null;
  country_name?: string | null;
};

const _musicDashPreviewCache = new Map<
  string,
  { at: number; data: import("./types").MusicDashPreview }
>();
const MUSIC_DASH_PREVIEW_TTL_MS = 90_000;

export async function fetchMusicDashPreview(
  q: MusicDashPreviewQuery
): Promise<import("./types").MusicDashPreview | null> {
  const params = new URLSearchParams();
  params.set("kind", q.kind);
  if (q.path) params.set("path", q.path);
  if (q.artist_id != null) params.set("artist_id", String(q.artist_id));
  if (q.release_id) params.set("release_id", q.release_id);
  if (q.folder_path) params.set("folder_path", q.folder_path);
  if (q.genre_id != null) params.set("genre_id", String(q.genre_id));
  if (q.country_id != null) params.set("country_id", String(q.country_id));
  if (q.country_name) params.set("country_name", q.country_name);
  const key = `music|${params.toString()}`;
  const hit = _musicDashPreviewCache.get(key);
  if (hit && Date.now() - hit.at < MUSIC_DASH_PREVIEW_TTL_MS) {
    return hit.data.media_url || hit.data.path ? hit.data : null;
  }
  try {
    const data = await request<import("./types").MusicDashPreview>(
      `${API}/music/dash-preview?${params.toString()}`
    );
    _musicDashPreviewCache.set(key, { at: Date.now(), data });
    if (_musicDashPreviewCache.size > 80) {
      const oldest = [..._musicDashPreviewCache.entries()].sort(
        (a, b) => a[1].at - b[1].at
      );
      for (const [k] of oldest.slice(0, 20)) _musicDashPreviewCache.delete(k);
    }
    return data.media_url || data.path ? data : null;
  } catch {
    return null;
  }
}

export type CatalogDashPreviewQuery = {
  module: "series" | "movies" | "books" | "games";
  kind: string;
  franchise_id?: string | null;
  subseries_id?: string | null;
  film_id?: string | null;
  folder_path?: string | null;
  genre_id?: number | null;
  country_id?: number | null;
  country_name?: string | null;
  country_iso?: string | null;
  universe_id?: string | null;
};

export async function fetchCatalogDashPreview(
  q: CatalogDashPreviewQuery
): Promise<import("./types").MusicDashPreview | null> {
  const params = new URLSearchParams();
  params.set("kind", q.kind);
  if (q.franchise_id) params.set("franchise_id", q.franchise_id);
  if (q.subseries_id) params.set("subseries_id", q.subseries_id);
  if (q.film_id) params.set("film_id", q.film_id);
  if (q.folder_path) params.set("folder_path", q.folder_path);
  if (q.genre_id != null) params.set("genre_id", String(q.genre_id));
  if (q.country_id != null) params.set("country_id", String(q.country_id));
  if (q.country_name) params.set("country_name", q.country_name);
  if (q.country_iso) params.set("country_iso", q.country_iso);
  if (q.universe_id) params.set("universe_id", q.universe_id);
  const key = `${q.module}|${params.toString()}`;
  const hit = _musicDashPreviewCache.get(key);
  if (hit && Date.now() - hit.at < MUSIC_DASH_PREVIEW_TTL_MS) {
    return hit.data.media_url || hit.data.path ? hit.data : null;
  }
  try {
    const data = await request<import("./types").MusicDashPreview>(
      `${API}/${q.module}/dash-preview?${params.toString()}`
    );
    // Only cache hits — empty misses used to stick for 90s after enrich fixes.
    if (data.media_url || data.path) {
      _musicDashPreviewCache.set(key, { at: Date.now(), data });
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchListeningStreaks() {
  return request<import("./types").ListeningStreaks>(
    `${API}/music/listening/streaks`
  );
}

export async function fetchListeningWrapped(year?: number) {
  const q =
    year != null ? `?year=${encodeURIComponent(String(year))}` : "";
  return request<import("./types").ListeningWrapped>(
    `${API}/music/listening/wrapped${q}`
  );
}

export type ModuleActivityRecordIn = {
  module: string;
  entity_kind: string;
  entity_id: string;
  title?: string | null;
  path?: string | null;
  franchise_id?: string | null;
  franchise_title?: string | null;
  cover_url?: string | null;
  group_id?: string | null;
  group_title?: string | null;
  vibe_key?: string | null;
  vibe_label?: string | null;
};

export type WrappedPlaylistModule =
  | "music"
  | "series"
  | "movies"
  | "books"
  | "games";

export async function recordModuleActivity(body: ModuleActivityRecordIn) {
  return request<{ ok: boolean; count: number }>(`${API}/activity/record`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchModuleWrapped(module: string, year?: number) {
  const params = new URLSearchParams();
  params.set("module", module);
  if (year != null) params.set("year", String(year));
  return request<import("./types").ModuleWrapped>(
    `${API}/activity/wrapped?${params}`
  );
}

export async function fetchArtistCards(
  params: URLSearchParams
): Promise<{ items: ArtistCard[]; total: number; page: number }> {
  return request(`${API}/music/artist-cards?${params}`);
}

export async function fetchAlbumCards(
  params: URLSearchParams
): Promise<{
  items: AlbumCard[];
  total: number;
  page: number;
  letters?: string[];
  categories?: string[];
}> {
  return request(`${API}/music/album-cards?${params}`);
}

export async function fetchFilterOptions(): Promise<FilterOptions> {
  return request(`${API}/music/filters/options`);
}

export async function fetchInstrumentOptions(): Promise<{
  groups: { type: string; items: { id: number; name: string }[] }[];
}> {
  return request(`${API}/music/filters/instruments`);
}

export async function searchRosterArtists(
  q: string,
  limit = 25
): Promise<{ items: { id: number; name: string }[] }> {
  return request(
    `${API}/music/filters/roster-artists?q=${encodeURIComponent(q)}&limit=${limit}`
  );
}

export async function searchRosterBands(
  q: string,
  limit = 25
): Promise<{ items: { id: number; name: string }[] }> {
  return request(
    `${API}/music/filters/roster-bands?q=${encodeURIComponent(q)}&limit=${limit}`
  );
}

export async function searchMusicBrainz(
  q: string,
  signal?: AbortSignal
): Promise<{ items: MbArtistMatch[] }> {
  return request(
    `${API}/music/musicbrainz/search?q=${encodeURIComponent(q)}`,
    { signal }
  );
}

export type MbArtistFormFields = {
  mbid: string;
  name: string;
  sort_name?: string;
  legal_name?: string;
  aliases: string[];
  birth_date?: string;
  death_date?: string;
  birth_place?: string;
  country?: string;
  type?: string;
  disambiguation?: string;
};

/** Full MusicBrainz artist payload for member / support-personnel autofill. */
export async function fetchMusicBrainzArtist(
  mbid: string,
  signal?: AbortSignal
): Promise<MbArtistFormFields> {
  return request(
    `${API}/music/musicbrainz/artist/${encodeURIComponent(mbid)}`,
    { signal }
  );
}

export type ArtistImportEstimate = {
  name: string;
  release_group_count: number;
  member_count: number;
  estimated_seconds: number;
  estimated_label: string;
  local_folder_exists: boolean;
  catalog_exists: boolean;
};

export type ArtistImportResult = {
  id: number;
  code: string;
  name: string;
  existing: boolean;
  local_status: "created" | "existing" | "updated";
  releases_created: number;
  warnings?: string[];
  message: string;
};

export async function estimateBandImport(
  mbid: string,
  signal?: AbortSignal,
  updateExisting = false
) {
  return request<ArtistImportEstimate>(
    `${API}/music/bands/import-estimate/${encodeURIComponent(mbid)}${
      updateExisting ? "?update_existing=true" : ""
    }`,
    { signal },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function importBandFromMb(
  mbid: string,
  writeUserGuide = false,
  importId?: string,
  signal?: AbortSignal,
  updateExisting = false
) {
  return request<ArtistImportResult>(
    `${API}/music/bands/import`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mbid,
        import_id: importId,
        write_user_guide: writeUserGuide,
        update_existing: updateExisting,
      }),
      signal,
    },
    15 * 60_000
  );
}

export async function importUnregisteredBand(
  name: string,
  writeUserGuide = false,
  importId?: string,
  signal?: AbortSignal
) {
  return request<ArtistImportResult>(
    `${API}/music/bands/import`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        import_id: importId,
        unregistered: true,
        write_user_guide: writeUserGuide,
      }),
      signal,
    },
    15 * 60_000
  );
}

export async function cancelBandImport(importId: string) {
  return request<{ cancelled: boolean }>(
    `${API}/music/bands/import/${encodeURIComponent(importId)}/cancel`,
    { method: "POST" }
  );
}

export async function fetchBand(id: number): Promise<Band> {
  return request(`${API}/music/bands/${id}`);
}

export async function fetchBandOverview(
  id: number,
  orientation: import("./types").CardOrientation = "landscape"
) {
  return request<import("./types").BandOverview>(
    `${API}/music/bands/${id}/overview?orientation=${orientation}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function importBandLineup(
  bandId: number
): Promise<{
  ok: boolean;
  skipped?: boolean;
  imported?: number;
  imported_at?: string;
  error?: string;
}> {
  return request(
    `${API}/music/bands/${bandId}/import-lineup`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function refreshBandMetadata(
  id: number,
  includeBio: boolean
): Promise<{ ok: boolean; refreshed_at?: string; error?: string }> {
  return request(
    `${API}/music/bands/${id}/refresh-metadata`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ include_bio: includeBio }),
    },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function rescanBandLibrary(
  id: number
): Promise<{ ok: boolean; scanned_at?: string; error?: string }> {
  return request(`${API}/music/bands/${id}/rescan-library`, { method: "POST" });
}

/** Create missing release folders from MusicBrainz (additive). */
export async function updateBandFoldersFromMb(bandId: number) {
  return request<ArtistImportResult>(
    `${API}/music/bands/${bandId}/update-folders`,
    { method: "POST" },
    15 * 60_000
  );
}

export type FolderIconStats = {
  ok: boolean;
  written?: number;
  skipped_exists?: number;
  skipped_no_source?: number;
  failed?: number;
  ini_written?: number;
  existing_icos?: number;
  folders?: number;
  path?: string;
  error?: string;
};

export async function fetchArtistFolderIconStatus(
  bandId: number
): Promise<FolderIconStats> {
  return request(`${API}/folder-icons/artist/${bandId}/status`);
}

export async function ensureArtistDesktopIni(
  bandId: number
): Promise<FolderIconStats> {
  return request(`${API}/folder-icons/artist/${bandId}/ensure-ini`, {
    method: "POST",
  }, LONG_RUNNING_TIMEOUT_MS);
}

export async function generateArtistFolderIcons(
  bandId: number,
  overwrite = false
): Promise<FolderIconStats> {
  const q = overwrite ? "?overwrite=true" : "";
  return request(
    `${API}/folder-icons/artist/${bandId}/generate${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchFranchiseFolderIconStatus(body: {
  module: string;
  franchise_id: string;
  folder_path?: string | null;
}): Promise<FolderIconStats> {
  return request(`${API}/folder-icons/franchise/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function ensureFranchiseDesktopIni(body: {
  module: string;
  franchise_id: string;
  folder_path?: string | null;
}): Promise<FolderIconStats> {
  return request(
    `${API}/folder-icons/franchise/ensure-ini`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function generateFranchiseFolderIcons(body: {
  module: string;
  franchise_id: string;
  folder_path?: string | null;
  overwrite?: boolean;
}): Promise<FolderIconStats> {
  return request(
    `${API}/folder-icons/franchise/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export type MediaModuleIconStats = {
  ok: boolean;
  error?: string;
  modules?: {
    name: string;
    ini_written?: boolean;
    ico?: string;
    has_source?: boolean;
    error?: string;
  }[];
};

export async function regenerateMediaModuleIcons(
  overwrite = true
): Promise<MediaModuleIconStats> {
  const q = overwrite ? "?overwrite=true" : "?overwrite=false";
  return request(
    `${API}/folder-icons/modules/regenerate${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export type GamesPlatformIconStats = {
  ok: boolean;
  error?: string;
  ini_written?: number;
  ico_written?: number;
  skipped_exists?: number;
  skipped_no_source?: number;
  failed?: number;
  platforms?: {
    name: string;
    ini_written?: boolean;
    ico?: string;
    has_source?: boolean;
  }[];
};

export async function regenerateGamesPlatformIcons(
  overwrite = false
): Promise<GamesPlatformIconStats> {
  const q = overwrite ? "?overwrite=true" : "?overwrite=false";
  return request(
    `${API}/folder-icons/games/platforms${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export type PhotosYearBucket = {
  year: string;
  items: {
    id: string;
    url: string;
    thumb_url?: string | null;
    title?: string;
    kind?: string;
    subfolder?: string;
  }[];
  item_count?: number;
  cover_url?: string | null;
  subfolders?: string[];
  has_images?: boolean;
  has_videos?: boolean;
  is_exclusive?: boolean;
};

export async function fetchPhotoYears(): Promise<{
  years: PhotosYearBucket[];
  exclusive_available?: boolean;
}> {
  return request(`${API}/photos/years`);
}

export async function fetchPhotoYear(year: string): Promise<PhotosYearBucket> {
  return request(`${API}/photos/years/${encodeURIComponent(year)}`);
}

export type ExclusiveHubLink = {
  type: "photos_person" | "artist" | "movie" | "series" | "book" | "game";
  name?: string;
  path?: string;
  title?: string;
  franchise?: string;
  platform?: string;
};

export type ExclusiveHubItem = {
  id: string;
  url: string;
  thumb_url?: string | null;
  title: string;
  kind: string;
  module: string;
  source_id: string;
  source_title: string;
  franchise_title?: string | null;
  folder_path: string;
  link: ExclusiveHubLink;
};

export type ExclusiveHubSource = {
  id: string;
  module: string;
  title: string;
  franchise_title?: string | null;
  folder_path: string;
  link: ExclusiveHubLink;
  has_images?: boolean;
  has_videos?: boolean;
  has_links?: boolean;
  items: ExclusiveHubItem[];
};

export async function fetchExclusiveHub(): Promise<{
  modules: string[];
  sources: ExclusiveHubSource[];
  available: boolean;
}> {
  return request(`${API}/photos/exclusive-hub`);
}

export async function fetchExclusiveHubPeople(
  module: string,
  path: string
): Promise<{
  people: { key: string; label: string }[];
  exclusive: import("./types").SeriesGallerySection | null;
}> {
  const q = new URLSearchParams({
    module,
    path,
  });
  return request(`${API}/photos/exclusive-hub/people?${q}`);
}

export type ExclusiveLinkRecord = {
  id: number;
  media_type: string;
  content_type: "photo" | "video" | string;
  title: string;
  url: string;
  entity_key: string;
  entity_name: string;
  entity_id?: string | null;
  franchise_key?: string | null;
  franchise_name?: string | null;
};

export type ExclusiveLinkEntityOption = {
  name: string;
  id?: string | null;
  key: string;
  franchise?: string | null;
};

export async function fetchExclusiveLinks(params?: {
  media_type?: string;
  entity_key?: string;
  entity_name?: string;
}): Promise<{ items: ExclusiveLinkRecord[] }> {
  const q = new URLSearchParams();
  if (params?.media_type) q.set("media_type", params.media_type);
  if (params?.entity_key) q.set("entity_key", params.entity_key);
  if (params?.entity_name) q.set("entity_name", params.entity_name);
  const qs = q.toString();
  return request(`${API}/photos/exclusive-links${qs ? `?${qs}` : ""}`);
}

export async function suggestExclusiveLinkTitle(
  mediaType: string,
  contentType: string
): Promise<{ title: string }> {
  const q = new URLSearchParams({
    media_type: mediaType,
    content_type: contentType,
  });
  return request(`${API}/photos/exclusive-links/suggest-title?${q}`);
}

export async function fetchExclusiveLinkEntities(
  mediaType: string
): Promise<{ items: ExclusiveLinkEntityOption[] }> {
  const q = new URLSearchParams({ media_type: mediaType });
  return request(`${API}/photos/exclusive-links/entities?${q}`);
}

export async function createExclusiveLink(body: {
  media_type: string;
  content_type: string;
  title?: string;
  url: string;
  entity_name: string;
  entity_id?: string | null;
  franchise_name?: string | null;
}): Promise<ExclusiveLinkRecord> {
  return request(`${API}/photos/exclusive-links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchExclusiveLink(
  id: number,
  body: Partial<{
    media_type: string;
    content_type: string;
    title: string;
    url: string;
    entity_name: string;
    entity_id: string | null;
    franchise_name: string | null;
  }>
): Promise<ExclusiveLinkRecord> {
  return request(`${API}/photos/exclusive-links/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteExclusiveLink(id: number): Promise<{ ok: boolean }> {
  return request(`${API}/photos/exclusive-links/${id}`, { method: "DELETE" });
}

export async function fetchBandGalleryIndex(
  id: number
): Promise<import("./types").GalleryIndexPayload> {
  return request(`${API}/music/bands/${id}/media/gallery`);
}

export async function fetchBandAudioIndex(
  id: number,
  force = false
): Promise<import("./types").AudioIndexPayload> {
  const q = force ? "?force=true" : "";
  return request(
    `${API}/music/bands/${id}/media/audio${q}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

/** Admin: native multi-folder picker → .lnk under artist's current Audio category. */
export async function addExternalRelease(
  bandId: number,
  category: string
): Promise<{
  created: number;
  skipped: number;
  cancelled: boolean;
}> {
  return request(
    `${API}/music/bands/${bandId}/media/audio/add-external`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category }),
    },
    300_000
  );
}

export async function fetchReleaseOverview(
  bandId: number,
  releaseId: string,
  orientation: import("./types").CardOrientation = "landscape",
  neighborBandId?: number | null
): Promise<import("./types").ReleaseOverview> {
  const params = new URLSearchParams({ orientation });
  if (neighborBandId && neighborBandId !== bandId) {
    params.set("neighbor_band_id", String(neighborBandId));
  }
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/overview?${params}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchReleaseTracklist(
  bandId: number,
  releaseId: string
): Promise<import("./types").ReleaseTracklist> {
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/tracklist`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export type BonusDirection = "add-bonus" | "attach-to-release";

export type BonusReleaseSummary = {
  title: string | null;
  category: string | null;
  date_iso?: string | null;
  display_date?: string | null;
  cover_url: string | null;
  navigate_band_id?: number;
  navigate_release_id?: string;
};

export type ReleaseBonusLink = {
  id: number;
  host_band_id: number;
  host_release_id: string;
  bonus_band_id: number;
  bonus_release_id: string;
  created_at: string | null;
  host?: BonusReleaseSummary;
  bonus?: BonusReleaseSummary;
};

export type BonusCandidate = {
  band_id: number;
  release_id: string;
  navigate_band_id: number;
  navigate_release_id: string;
  title: string | null;
  category: string;
  date_iso: string | null;
  display_date?: string | null;
  cover_url: string | null;
  /** Already linked to the release you opened the picker from. */
  linked_to_this: boolean;
  /** (add-bonus only) already attached as bonus to a different host. */
  linked_elsewhere: boolean;
  linked_host:
    | (BonusReleaseSummary & { band_id: number; release_id: string })
    | null;
};

export type BonusCandidateGroup = {
  category: string;
  label: string;
  releases: BonusCandidate[];
};

export type BonusCandidatesPayload = {
  direction: BonusDirection;
  release_id: string;
  category: string | null;
  groups: BonusCandidateGroup[];
  /** attach-to-release: the host this release is already attached to, if any. */
  current_host: ReleaseBonusLink | null;
};

export type ReleaseBonusLinksPayload = {
  release_id: string;
  category: string | null;
  can_host: boolean;
  can_be_bonus: boolean;
  as_host: ReleaseBonusLink[];
  as_bonus: ReleaseBonusLink | null;
};

/** Admin: releases that can be linked (grouped by category). */
export async function fetchReleaseBonusCandidates(
  bandId: number,
  releaseId: string,
  direction: BonusDirection
): Promise<BonusCandidatesPayload> {
  const params = new URLSearchParams({ direction });
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/bonus-candidates?${params}`
  );
}

/** Admin: bonus links where this release is host (`as_host`) or bonus (`as_bonus`). */
export async function fetchReleaseBonusLinks(
  bandId: number,
  releaseId: string
): Promise<ReleaseBonusLinksPayload> {
  return request(`${API}/music/bands/${bandId}/releases/${releaseId}/bonus-links`);
}

/**
 * Admin: create a link from the release page you are on.
 * - `add-bonus`: this release hosts; `otherReleaseId` is the bonus source.
 * - `attach-to-release`: this release is the bonus source; `otherReleaseId` is the host.
 */
export async function createReleaseBonusLink(
  bandId: number,
  releaseId: string,
  body: {
    direction: BonusDirection;
    otherReleaseId: string;
    otherBandId?: number | null;
  }
): Promise<{ created: boolean; link: ReleaseBonusLink }> {
  return request(`${API}/music/bands/${bandId}/releases/${releaseId}/bonus-links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      direction: body.direction,
      other_release_id: body.otherReleaseId,
      other_band_id: body.otherBandId ?? null,
    }),
  });
}

/** Admin: remove a bonus link (works from either the host or bonus release). */
export async function deleteReleaseBonusLink(
  bandId: number,
  releaseId: string,
  linkId: number
): Promise<{ deleted: boolean }> {
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/bonus-links/${linkId}`,
    { method: "DELETE" }
  );
}

export async function fetchReleaseGallery(
  bandId: number,
  releaseId: string
): Promise<import("./types").ReleaseGalleryPayload> {
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/gallery`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function searchArtistReleases(bandId: number, q: string) {
  return request<{
    releases: {
      id: string;
      title: string;
      cover_url: string | null;
      display_date: string | null;
      category: string;
    }[];
    tracks: {
      title: string;
      play_path: string;
      album_title: string | null;
    }[];
  }>(
    `${API}/music/bands/${bandId}/releases/search?q=${encodeURIComponent(q)}`
  );
}

export async function fetchTrackCredits(
  bandId: number,
  releaseId: string,
  title: string
): Promise<import("./types").TrackCredits> {
  const q = new URLSearchParams({ title });
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/tracks/credits?${q}`
  );
}

export async function resolveArtistName(name: string): Promise<{
  name: string;
  in_library: boolean;
  band_id: number | null;
  urls: Record<string, string>;
}> {
  const q = new URLSearchParams({ name });
  return request(`${API}/music/resolve-artist-name?${q}`);
}

export async function addTrackToPlaylist(
  playlistId: number,
  body: {
    title: string;
    artist: string;
    release: string;
    path: string;
    allow_duplicate?: boolean;
    /** Populate a listening Wrapped playlist at creation time. */
    allow_wrapped_fill?: boolean;
    /** Module bucket on `{year} Wrapped` playlists. */
    module?: WrappedPlaylistModule | string | null;
  }
) {
  return request<{ ok: boolean; id?: number; duplicate?: boolean }>(
    `${API}/music/playlists/${playlistId}/tracks`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export type LibraryTrackSearchHit = {
  path: string;
  title: string;
  artist_name: string;
  album_title?: string | null;
  year?: string | null;
  cover_url?: string | null;
  navigate_band_id?: number | null;
  navigate_release_id?: string | null;
};

export async function searchLibraryTracks(
  q: string
): Promise<{ items: LibraryTrackSearchHit[] }> {
  const params = new URLSearchParams({ q });
  return request(`${API}/music/playlists/search-tracks?${params}`);
}

export async function updateUserPlaylist(
  playlistId: number,
  body: { name?: string; description?: string | null }
): Promise<{ ok: boolean; name?: string; description?: string | null; cover_url?: string | null }> {
  return request(`${API}/music/playlists/${playlistId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteUserPlaylist(
  playlistId: number
): Promise<{ ok: boolean; id?: number }> {
  return request(`${API}/music/playlists/${playlistId}`, {
    method: "DELETE",
  });
}

export async function removePlaylistTrack(
  playlistId: number,
  entryId: number
): Promise<{ ok: boolean }> {
  return request(`${API}/music/playlists/${playlistId}/tracks/${entryId}`, {
    method: "DELETE",
  });
}

export async function reorderPlaylistTracks(
  playlistId: number,
  entryIds: number[]
): Promise<{ ok: boolean }> {
  return request(`${API}/music/playlists/${playlistId}/tracks/order`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entry_ids: entryIds }),
  });
}

export async function fetchBandMediaRelated(bandId: number) {
  return request<import("./types").BandMediaRelatedPayload>(
    `${API}/music/bands/${bandId}/media/related`
  );
}

export async function addBandSubjectMediaLink(
  bandId: number,
  body: { path: string; reason?: string | null; module?: string | null }
) {
  return request<{ ok: boolean; link: import("./types").SubjectMediaLink }>(
    `${API}/music/bands/${bandId}/media/related/subject`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function removeBandSubjectMediaLink(
  bandId: number,
  linkId: number
) {
  return request<{ ok: boolean }>(
    `${API}/music/bands/${bandId}/media/related/subject/${linkId}`,
    { method: "DELETE" }
  );
}

export async function fetchBandVideoIndex(
  bandId: number
): Promise<import("./types").MediaTabIndexPayload> {
  return request(`${API}/music/bands/${bandId}/media/video`);
}

export async function fetchBandLibraryIndex(
  bandId: number
): Promise<import("./types").MediaTabIndexPayload> {
  return request(`${API}/music/bands/${bandId}/media/library`);
}

export async function fetchBandSeriesIndex(
  bandId: number
): Promise<import("./types").MediaTabIndexPayload> {
  return request(`${API}/music/bands/${bandId}/media/series`);
}

export async function fetchMusicEvents(
  params: {
    act?: "all" | "main" | "openers";
    artist?: string;
    origin?: string;
    country?: string;
    venue?: string;
    genre?: string;
    year?: number | null;
    decade?: number | null;
    promoter?: string;
    ticketer?: string;
    refresh?: boolean;
  } = {}
): Promise<{
  events: import("./types").EventCard[];
  act: string;
  facets: {
    artists: string[];
    origins: string[];
    countries: string[];
    venues: string[];
    genres: string[];
    genre_groups?: { genre: string; items: string[] }[];
    years?: number[];
    decades: number[];
    promoters: string[];
    ticketers: string[];
  };
  total: number;
  total_unfiltered: number;
}> {
  const q = new URLSearchParams();
  if (params.act) q.set("act", params.act);
  if (params.artist) q.set("artist", params.artist);
  if (params.origin) q.set("origin", params.origin);
  if (params.country) q.set("country", params.country);
  if (params.venue) q.set("venue", params.venue);
  if (params.genre) q.set("genre", params.genre);
  if (params.year != null) q.set("year", String(params.year));
  if (params.decade != null) q.set("decade", String(params.decade));
  if (params.promoter) q.set("promoter", params.promoter);
  if (params.ticketer) q.set("ticketer", params.ticketer);
  if (params.refresh) q.set("refresh", "true");
  const qs = q.toString();
  return request(`${API}/music/events${qs ? `?${qs}` : ""}`);
}

export async function fetchBandTours(
  bandId: number,
  sync = true
): Promise<{ tours: import("./types").TourCard[]; band_id: number }> {
  const q = sync ? "" : "?sync=false";
  return request(`${API}/music/bands/${bandId}/media/tours${q}`);
}

export async function fetchBandTourDetail(
  bandId: number,
  tourKey: string,
  sync = false
): Promise<import("./types").TourDetail> {
  const q = sync ? "?sync=true" : "";
  return request(
    `${API}/music/bands/${bandId}/media/tours/${encodeURIComponent(tourKey)}${q}`
  );
}

export async function fetchBandTourShowDetail(
  bandId: number,
  tourKey: string,
  showKey: string,
  sync = false
): Promise<import("./types").TourShowDetail> {
  const q = sync ? "?sync=true" : "";
  return request(
    `${API}/music/bands/${bandId}/media/tours/${encodeURIComponent(tourKey)}/shows/${encodeURIComponent(showKey)}${q}`,
    // Gallery/Souvenirs are disk-live; avoid stale browser caches after adding files
    { cache: "no-store" }
  );
}

export async function syncBandTours(
  bandId: number
): Promise<{ ok: boolean; tours: number; shows: number; error?: string }> {
  return request(`${API}/music/bands/${bandId}/media/tours/sync`, {
    method: "POST",
  });
}

export async function syncTourShow(
  bandId: number,
  tourKey: string,
  showKey: string
): Promise<{ ok: boolean; sync?: unknown; show?: import("./types").TourShowCard | null }> {
  return request(
    `${API}/music/bands/${bandId}/media/tours/${encodeURIComponent(tourKey)}/shows/${encodeURIComponent(showKey)}/sync`,
    { method: "POST" }
  );
}

export async function syncTourShowArtists(
  bandId: number,
  tourKey: string,
  showKey: string
): Promise<{ ok: boolean; bill?: import("./types").TourShowBill[]; error?: string }> {
  return request(
    `${API}/music/bands/${bandId}/media/tours/${encodeURIComponent(tourKey)}/shows/${encodeURIComponent(showKey)}/sync-artists`,
    { method: "POST" }
  );
}

export async function fetchTourShowSetlist(
  bandId: number,
  tourKey: string,
  showKey: string,
  force = false
): Promise<import("./types").TourShowSetlistPayload> {
  const q = force ? "?force=true" : "";
  return request(
    `${API}/music/bands/${bandId}/media/tours/${encodeURIComponent(tourKey)}/shows/${encodeURIComponent(showKey)}/setlist${q}`
  );
}

export async function refreshTourShowSetlist(
  bandId: number,
  tourKey: string,
  showKey: string
): Promise<import("./types").TourShowSetlistPayload> {
  return request(
    `${API}/music/bands/${bandId}/media/tours/${encodeURIComponent(tourKey)}/shows/${encodeURIComponent(showKey)}/setlist/refresh`,
    { method: "POST" }
  );
}

export async function fetchQuizDiscography(bandId: number) {
  return request<{
    releases: {
      id: string;
      title: string;
      cover_url?: string | null;
      display_date?: string | null;
      date_iso?: string | null;
      tracks: { title: string; number: number }[];
    }[];
    other_tracks: { title: string; number: number }[];
    is_solo: boolean;
  }>(`${API}/music/bands/${bandId}/quiz/discography`);
}

export async function fetchQuizAvailability(bandId: number) {
  return request<Record<"discography" | "songs" | "lineup", boolean>>(
    `${API}/music/bands/${bandId}/quiz/availability`
  );
}

export async function fetchQuizLineup(bandId: number) {
  return request<{
    members: {
      id: number;
      name: string;
      photo_url?: string | null;
      signature_url?: string | null;
      years?: string | null;
      roles?: string[];
      is_deceased?: boolean;
    }[];
    disabled?: boolean;
  }>(`${API}/music/bands/${bandId}/quiz/lineup`);
}

export async function fetchQuizSongs(bandId: number, rounds = 10) {
  return request<{
    questions: {
      play_path: string;
      correct_title: string;
      choices: {
        id: string;
        play_path?: string;
        title: string;
        cover_url?: string | null;
        release_date?: string | null;
      }[];
    }[];
    rounds: number;
  }>(`${API}/music/bands/${bandId}/quiz/songs?rounds=${rounds}`);
}

export async function fetchQuizScores(bandId: number) {
  return request<import("./types").QuizScores>(
    `${API}/music/bands/${bandId}/quiz/scores`
  );
}

export async function fetchWordCloud(bandId: number) {
  return request<import("./types").WordCloudPayload>(
    `${API}/music/bands/${bandId}/word-cloud`
  );
}

export async function prefetchWordCloud(bandId: number, maxTracks = 24) {
  return request<import("./types").WordCloudPayload & { cached_tracks: number }>(
    `${API}/music/bands/${bandId}/word-cloud/prefetch?max_tracks=${maxTracks}`,
    { method: "POST" }
  );
}

export async function fetchMediaItemOverview(
  bandId: number,
  kind: "video" | "library",
  itemId: string
) {
  return request<import("./types").MediaItemOverview>(
    `${API}/music/bands/${bandId}/media/${kind}/${itemId}`
  );
}

export async function fetchMediaItemGallery(
  bandId: number,
  kind: "video" | "library",
  itemId: string
): Promise<import("./types").ReleaseGalleryPayload> {
  return request(
    `${API}/music/bands/${bandId}/media/${kind}/${itemId}/gallery`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchMediaGenres(kind: "video" | "library") {
  return request<{
    kind: string;
    genres: { id: number; name: string }[];
    content_categories?: string[];
  }>(`${API}/music/media-genres?kind=${encodeURIComponent(kind)}`);
}

export async function fetchMediaPublishers(kind: "video" | "library") {
  return request<{ kind: string; publishers: string[] }>(
    `${API}/music/media-publishers?kind=${encodeURIComponent(kind)}`
  );
}

export async function fetchMediaDirectors(kind: "video" | "library") {
  return request<{ kind: string; directors: string[] }>(
    `${API}/music/media-directors?kind=${encodeURIComponent(kind)}`
  );
}

export async function fetchMediaAuthors(kind: "video" | "library") {
  return request<{ kind: string; authors: string[] }>(
    `${API}/music/media-authors?kind=${encodeURIComponent(kind)}`
  );
}

export async function patchMediaItemOverview(
  bandId: number,
  kind: "video" | "library",
  itemId: string,
  body: {
    description?: string | null;
    director?: string | null;
    author?: string | null;
    publisher?: string | null;
    genres?: string[] | null;
    content_category?: string | null;
    country_iso?: string | null;
    languages?: string[] | null;
  }
) {
  return request<import("./types").MediaItemOverview>(
    `${API}/music/bands/${bandId}/media/${kind}/${itemId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function fetchStaffRoles() {
  return request<{
    roles: { id: number; name: string; type: string }[];
  }>(`${API}/series/staff-roles`);
}

export async function saveQuizScore(
  bandId: number,
  body: {
    quiz_type: string;
    score: number;
    total: number;
    time_ms?: number;
  }
) {
  return request<import("./types").QuizScoreEntry>(
    `${API}/music/bands/${bandId}/quiz/scores`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function fetchTrackVersions(
  bandId: number,
  releaseId: string,
  title: string,
  playPath: string
): Promise<{ title: string; versions: import("./types").TrackVersionItem[] }> {
  const q = new URLSearchParams({ title, play_path: playPath });
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/tracks/versions?${q}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export type TrackVisualizerExtras = {
  subject_artist?: string | null;
  era_icon_url?: string | null;
  era_logo_url?: string | null;
  era_photos_landscape?: string[];
  era_photos_portrait?: string[];
  /** Exact Cover+Photo still ladder (max 2) for landscape screens. */
  stills_landscape?: string[];
  /** Exact Cover+Photo still ladder (max 2) for portrait screens. */
  stills_portrait?: string[];
};

export async function fetchTrackSourceArt(
  bandId: number,
  releaseId: string,
  playPath: string
): Promise<{
  play_path: string;
  playback: import("./types").ReleasePlaybackArt;
  artwork: import("./types").ReleaseGalleryItem[];
  photocards?: import("./types").ReleaseOverview["photocards"] | null;
  visualizer?: TrackVisualizerExtras | null;
}> {
  const q = new URLSearchParams({ play_path: playPath });
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/tracks/source-art?${q}`
  );
}

export async function fetchReleaseLyrics(
  bandId: number,
  releaseId: string,
  force = false
): Promise<{
  ok: boolean;
  error?: string;
  fetched?: number;
  skipped?: number;
  failed?: number;
  not_found?: number;
  items?: {
    title: string;
    status: string;
    path?: string;
    matched_title?: string;
  }[];
}> {
  const q = force ? "?force=true" : "";
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/lyrics/fetch${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function refreshReleaseMetadata(
  bandId: number,
  releaseId: string,
  includeWikipedia: boolean
): Promise<{
  ok: boolean;
  refreshed_at?: string;
  error?: string;
  overview?: import("./types").ReleaseOverview;
}> {
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/refresh-metadata`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ include_wikipedia: includeWikipedia }),
    },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export type FileTagValues = {
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  albumartist?: string | null;
  date?: string | null;
  tracknumber?: string | null;
  discnumber?: string | null;
  genre?: string | null;
};

export type WriteFileTagsTrackIn = {
  play_path: string;
  selected: boolean;
  include_lyrics: boolean;
  tags: FileTagValues;
  writers?: string | null;
};

export type FileTagEditionCover = {
  edition_id: string;
  cover_path?: string | null;
};

export async function pickReleaseCoverForFileTags(
  bandId: number,
  releaseId: string,
  editionId?: string
): Promise<{
  ok: boolean;
  cancelled?: boolean;
  edition_id?: string;
  cover_path?: string;
  preview_url?: string;
  error?: string;
}> {
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/write-file-tags/pick-cover`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editionId ? { edition_id: editionId } : {}
      ),
    }
  );
}

/** Load cover preview with Bearer auth (img src cannot send Authorization). */
export async function fetchFileTagsCoverPreviewUrl(
  previewUrl: string
): Promise<string> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) {
    headers.set(k, v);
  }
  const res = await fetch(previewUrl, { headers });
  await throwIfNotOk(res);
  return URL.createObjectURL(await res.blob());
}

export async function syncReleaseFileTags(
  bandId: number,
  releaseId: string,
  dryRun: boolean,
  options?: {
    includeCover?: boolean;
    coverPath?: string | null;
    editionCovers?: FileTagEditionCover[];
    tracks?: WriteFileTagsTrackIn[];
  }
): Promise<{
  ok: boolean;
  dry_run?: boolean;
  include_cover?: boolean;
  cover_url?: string | null;
  editions?: {
    id: string;
    label: string;
    cover_path?: string | null;
    artwork_dir?: string | null;
    preview_url?: string | null;
  }[];
  release_title?: string;
  error?: string;
  tracks?: {
    play_path: string;
    edition_id?: string | null;
    file_name: string | null;
    tags: FileTagValues;
    writers?: string | null;
    has_lyrics?: boolean;
    status: string;
    message?: string | null;
  }[];
  summary?: {
    total: number;
    ready: number;
    written: number;
    skipped: number;
    errors: number;
  };
  errors?: { play_path: string; error: string }[];
}> {
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/write-file-tags`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dry_run: dryRun,
        include_cover: options?.includeCover ?? false,
        cover_path: options?.coverPath ?? null,
        edition_covers: options?.editionCovers,
        tracks: options?.tracks,
      }),
    },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function patchReleaseOverview(
  bandId: number,
  releaseId: string,
  body: {
    description?: string | null;
    producer?: string | null;
    label?: string | null;
    subgenres?: string[] | null;
  }
) {
  return request<import("./types").ReleaseOverview>(
    `${API}/music/bands/${bandId}/releases/${releaseId}/overview`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function addReleaseStaffMember(
  bandId: number,
  releaseId: string,
  body: { name: string; photo_url?: string | null; roles?: string[] }
) {
  return request<{
    id: string;
    name: string;
    photo_url?: string | null;
    roles?: string[];
  }>(`${API}/music/bands/${bandId}/releases/${releaseId}/staff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchReleaseStaffMember(
  bandId: number,
  releaseId: string,
  memberId: string,
  body: {
    name?: string;
    photo_url?: string | null;
    roles?: string[];
  }
) {
  return request<{
    id: string;
    name: string;
    photo_url?: string | null;
    roles?: string[];
  }>(
    `${API}/music/bands/${bandId}/releases/${releaseId}/staff/${encodeURIComponent(memberId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function removeReleaseStaffMember(
  bandId: number,
  releaseId: string,
  memberId: string
) {
  return request<{ ok: boolean }>(
    `${API}/music/bands/${bandId}/releases/${releaseId}/staff/${encodeURIComponent(memberId)}`,
    { method: "DELETE" }
  );
}

export async function fetchTrackLyrics(
  artist: string,
  title: string,
  playPath?: string,
  options?: { bandId?: number; releaseId?: string }
) {
  const q = new URLSearchParams({ artist, title });
  if (playPath) q.set("play_path", playPath);
  if (options?.bandId != null) q.set("band_id", String(options.bandId));
  if (options?.releaseId) q.set("release_id", options.releaseId);
  return request<{
    artist: string;
    title: string;
    lyrics: string | null;
    synced_lyrics?: string | null;
    source: string;
  }>(`${API}/music/lyrics?${q}`, undefined, 25_000);
}

export async function saveTrackLyrics(body: {
  artist: string;
  title: string;
  play_path?: string;
  lyrics: string;
  synced_lyrics?: string | null;
  band_id?: number;
}) {
  return request<{
    artist: string;
    title: string;
    lyrics: string | null;
    synced_lyrics?: string | null;
    source: string;
  }>(`${API}/music/lyrics`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchTrackYoutube(
  artist: string,
  title: string,
  playPath?: string,
  bandId?: number
) {
  const q = new URLSearchParams({ artist, title });
  if (playPath) q.set("play_path", playPath);
  if (bandId) q.set("band_id", String(bandId));
  return request<{
    artist: string;
    title: string;
    youtube_url: string | null;
    youtube_videos?: import("./types").TrackYoutubeVideo[];
    source: string;
  }>(`${API}/music/youtube?${q}`);
}

export async function saveTrackYoutube(body: {
  artist: string;
  title: string;
  play_path?: string;
  youtube_url?: string | null;
  youtube_videos?: import("./types").TrackYoutubeVideo[];
  band_id?: number;
}) {
  return request<{
    artist: string;
    title: string;
    youtube_url: string | null;
    youtube_videos?: import("./types").TrackYoutubeVideo[];
    source: string;
  }>(`${API}/music/youtube`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchReleaseYoutubeCandidates(
  bandId: number,
  releaseId: string,
  singlesOnly = false
): Promise<{
  ok: boolean;
  error?: string;
  artist?: string;
  found?: number;
  skipped?: number;
  not_found?: number;
  items?: {
    title: string;
    play_path: string;
    edition_kind?: string;
    group_kind?: string;
    existing_url?: string | null;
    status: string;
    candidates: { url: string; label: string; source: string }[];
  }[];
}> {
  const q = singlesOnly ? "?singles_only=true" : "";
  return request(
    `${API}/music/bands/${bandId}/releases/${releaseId}/youtube/fetch${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchBandPlaylistIndex(
  id: number,
  force = false
): Promise<import("./types").PlaylistIndexPayload> {
  const q = force ? "?force=true" : "";
  return request(
    `${API}/music/bands/${id}/media/playlists${q}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchBandPlaylistDetail(
  bandId: number,
  slug: string
): Promise<import("./types").ArtistPlaylistDetail> {
  return request(
    `${API}/music/bands/${bandId}/media/playlists/${slug}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchGlobalLiveShowsCard(): Promise<{
  slug: string;
  name: string;
  track_count: number | null;
  show_count: number;
  cover_url: string;
}> {
  return request(`${API}/music/playlists/global/live-shows/card`);
}

export async function fetchGlobalLiveShowsDetail(): Promise<
  import("./types").ArtistPlaylistDetail
> {
  return request(
    `${API}/music/playlists/global/live-shows`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchSetlistShows(
  bandId: number,
  year: string
): Promise<{ year: string; shows: import("./types").SetlistShowSummary[] }> {
  return request(
    `${API}/music/bands/${bandId}/media/playlists/setlists/shows?year=${encodeURIComponent(year)}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchSetlistTracks(
  bandId: number,
  setlistId: string
): Promise<import("./types").SetlistTracklistPayload> {
  return request(
    `${API}/music/bands/${bandId}/media/playlists/setlists/${encodeURIComponent(setlistId)}`,
    undefined,
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function patchBandBio(id: number, bio: string) {
  return request(`${API}/music/bands/${id}/bio`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bio }),
  });
}

export async function fetchArtistDetails(id: number, bandId?: number) {
  const q = bandId ? `?band_id=${bandId}` : "";
  return request<import("./types").ArtistDetails>(
    `${API}/music/artists/${id}${q}`
  );
}

export async function uploadArtistPhoto(
  artistId: number,
  file: File
): Promise<{ ok: boolean; photo_url: string }> {
  const form = new FormData();
  form.append("file", file);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) {
    headers.set(k, v);
  }
  const res = await fetch(`${API}/music/artists/${artistId}/photo`, {
    method: "POST",
    headers,
    body: form,
  });
  await throwIfNotOk(res);
  return res.json();
}

export async function patchArtist(
  id: number,
  body: {
    name?: string;
    stage_name?: string;
    aliases?: string;
    birth_date?: string;
    birth_place?: string;
    birth_country_id?: number | null;
    death_date?: string;
    mbid?: string;
    /** Member Links: wikipedia / musicbrainz / wikidata (empty string clears). */
    urls?: Record<string, string>;
  }
) {
  return request(`${API}/music/artists/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchBandAbout(
  bandId: number,
  body: {
    bio?: string;
    aliases?: string;
    origin_city?: string;
    country_id?: number | null;
    activity_start?: string;
    activity_end?: string;
  }
) {
  return request(`${API}/music/bands/${bandId}/about`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function createParticipation(
  bandId: number,
  body: {
    artist_id?: number;
    name?: string;
    mbid?: string;
    start?: string;
    end?: string;
    roles_text?: string;
    is_official?: boolean;
    is_founding?: boolean;
    is_former?: boolean;
    is_touring?: boolean;
  }
) {
  return request<{ ok: boolean; participation_id: number; artist_id: number }>(
    `${API}/music/bands/${bandId}/participations`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchParticipation(
  bandId: number,
  arpId: number,
  body: {
    start?: string;
    end?: string;
    roles_text?: string;
    is_official?: boolean;
    is_founding?: boolean;
    is_former?: boolean;
    is_touring?: boolean;
  }
) {
  return request(`${API}/music/bands/${bandId}/participations/${arpId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteParticipation(bandId: number, arpId: number) {
  return request(`${API}/music/bands/${bandId}/participations/${arpId}`, {
    method: "DELETE",
  });
}

export async function refreshBandLineup(
  id: number
): Promise<{ ok: boolean; imported?: number; error?: string }> {
  return request(
    `${API}/music/bands/${id}/refresh-lineup`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function refreshBandPhotos(
  id: number,
  force = false
): Promise<{ ok: boolean; resolved?: number }> {
  const q = force ? "?force=true" : "";
  return request(
    `${API}/music/bands/${id}/refresh-photos${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function refreshBandLinks(
  id: number
): Promise<{ ok: boolean; added?: number; error?: string }> {
  return request(
    `${API}/music/bands/${id}/refresh-links`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function resolveVaContributorPhotos(
  id: number,
  orientation: import("./types").CardOrientation = "landscape"
) {
  return request<{ ok: boolean; resolved?: number }>(
    `${API}/music/bands/${id}/resolve-va-contributor-photos?orientation=${orientation}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function resolveBandRelatedPhotos(id: number) {
  return request<{ ok: boolean; resolved?: number }>(
    `${API}/music/bands/${id}/resolve-related-photos`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchBandRelated(id: number) {
  return request<{ ok: boolean }>(
    `${API}/music/bands/${id}/fetch-related`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function refreshBandRelatedSimilar(id: number) {
  return request<{ ok: boolean; added?: number; fetched_at?: string }>(
    `${API}/music/bands/${id}/refresh-related-similar`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function refreshBandRelatedParticipations(id: number) {
  return request<{ ok: boolean; count?: number; fetched_at?: string }>(
    `${API}/music/bands/${id}/refresh-related-participations`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function addBandSimilar(
  bandId: number,
  body: { name: string; mbid?: string | null }
) {
  return request<{ ok: boolean; id: number }>(
    `${API}/music/bands/${bandId}/related/similar`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function deleteBandRelated(bandId: number, erlId: number) {
  return request(`${API}/music/bands/${bandId}/related/${erlId}`, {
    method: "DELETE",
  });
}

export async function deleteBand(bandId: number): Promise<{ ok: boolean; id: number }> {
  return request(
    `${API}/music/bands/${bandId}`,
    { method: "DELETE" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function fetchLinkCatalog(): Promise<{
  items: import("./types").LinkCatalogEntry[];
}> {
  return request(`${API}/music/filters/link-catalog`);
}

export async function createEntityLink(
  entityType: "band" | "artist",
  entityId: number,
  body: {
    category: string;
    label: string;
    url: string;
    logo_key?: string | null;
  }
): Promise<{ ok: boolean; id: number }> {
  const base =
    entityType === "band"
      ? `${API}/music/bands/${entityId}/links`
      : `${API}/music/artists/${entityId}/links`;
  return request(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchEntityLink(
  entityType: "band" | "artist",
  entityId: number,
  linkId: number,
  body: {
    category?: string;
    label?: string;
    url?: string;
    logo_key?: string | null;
    clear_logo_upload?: boolean;
  }
): Promise<{ ok: boolean }> {
  const base =
    entityType === "band"
      ? `${API}/music/bands/${entityId}/links/${linkId}`
      : `${API}/music/artists/${entityId}/links/${linkId}`;
  return request(base, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteEntityLink(
  entityType: "band" | "artist",
  entityId: number,
  linkId: number
): Promise<{ ok: boolean }> {
  const base =
    entityType === "band"
      ? `${API}/music/bands/${entityId}/links/${linkId}`
      : `${API}/music/artists/${entityId}/links/${linkId}`;
  return request(base, { method: "DELETE" });
}

export async function uploadEntityLinkLogo(
  entityType: "band" | "artist",
  entityId: number,
  linkId: number,
  file: File
): Promise<{ ok: boolean; logo_path: string }> {
  const form = new FormData();
  form.append("file", file);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) {
    headers.set(k, v);
  }
  const base =
    entityType === "band"
      ? `${API}/music/bands/${entityId}/links/${linkId}/logo`
      : `${API}/music/artists/${entityId}/links/${linkId}/logo`;
  const res = await fetch(base, { method: "POST", headers, body: form });
  await throwIfNotOk(res);
  return res.json();
}

export async function fetchUserPlaylistDetail(
  playlistId: number
): Promise<import("./types").ArtistPlaylistDetail> {
  return request(`${API}/music/playlists/${playlistId}`);
}

export async function uploadUserPlaylistCover(
  playlistId: number,
  file: File
): Promise<{ ok: boolean; cover_url: string }> {
  const form = new FormData();
  form.append("cover", file);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) {
    headers.set(k, v);
  }
  let res: Response;
  try {
    res = await fetch(`${API}/music/playlists/${playlistId}/cover`, {
      method: "POST",
      headers,
      body: form,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
  await throwIfNotOk(res);
  return res.json();
}

export async function fetchUserPlaylists(): Promise<{ items: UserPlaylist[] }> {
  return request(`${API}/music/playlists`);
}

export async function createUserPlaylist(body: {
  name: string;
  description?: string;
  cover?: File | null;
}): Promise<{
  ok: boolean;
  id: number;
  name?: string;
  description?: string | null;
  cover_url?: string | null;
  duplicate?: boolean;
  error?: string;
}> {
  const form = new FormData();
  form.append("name", body.name);
  form.append("description", body.description ?? "");
  if (body.cover) form.append("cover", body.cover);
  return request(`${API}/music/playlists`, {
    method: "POST",
    body: form,
  });
}

export type SpotifyPlaylistItem = {
  id: string;
  name: string;
  track_count: number;
  collaborative?: boolean;
  owner?: string;
  cover_url?: string | null;
};

export type SpotifyUser = {
  id?: string;
  display_name: string;
  image_url?: string | null;
};

export async function fetchSpotifyStatus(): Promise<{
  connected: boolean;
  session_expired?: boolean;
  user?: SpotifyUser;
}> {
  return request(`${API}/spotify/status`);
}

export async function disconnectSpotify(): Promise<{ ok: boolean }> {
  return request(`${API}/spotify/disconnect`, { method: "POST" });
}

export async function fetchSpotifySetup(): Promise<{
  configured: boolean;
  client_id_hint: string | null;
  redirect_uri: string;
}> {
  return request(`${API}/spotify/setup`);
}

export async function saveSpotifyCredentials(body: {
  client_id: string;
  client_secret: string;
}): Promise<{ ok: boolean }> {
  return request(`${API}/spotify/credentials`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function startSpotifyAuth(
  returnPath = "/music/playlists",
  options?: { forceAccount?: boolean }
): Promise<{ url: string; redirect_uri: string; return_path: string }> {
  const q = new URLSearchParams({
    return_path: returnPath,
    frontend_origin: window.location.origin,
  });
  if (options?.forceAccount) {
    q.set("force_account", "true");
  }
  return request(`${API}/spotify/auth/start?${q}`);
}

export async function fetchSpotifyPlaylists(): Promise<{ items: SpotifyPlaylistItem[] }> {
  return request(`${API}/spotify/playlists`);
}

export async function importSpotifyPlaylist(body: {
  spotify_playlist_id: string;
  name?: string;
  description?: string;
}): Promise<{
  ok: boolean;
  playlist_id: number;
  name?: string;
  cover_url?: string | null;
  matched?: number;
  unavailable?: number;
  total?: number;
}> {
  return request(`${API}/spotify/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function importPlaylistCsv(body: {
  file: File;
  name?: string;
  description?: string;
  cover?: File | null;
}): Promise<{
  ok: boolean;
  playlist_id: number;
  name?: string;
  cover_url?: string | null;
  matched?: number;
  unavailable?: number;
  total?: number;
}> {
  const form = new FormData();
  form.append("file", body.file);
  if (body.name?.trim()) form.append("name", body.name.trim());
  if (body.description?.trim()) form.append("description", body.description.trim());
  if (body.cover) form.append("cover", body.cover);
  return request(`${API}/music/playlists/import-csv`, {
    method: "POST",
    body: form,
  });
}

export async function reimportPlaylistCsv(
  playlistId: number,
  body: {
    file: File;
    mode: "overwrite" | "append";
  }
): Promise<{
  ok: boolean;
  playlist_id?: number;
  name?: string;
  mode?: string;
  matched?: number;
  unavailable?: number;
  total?: number;
  skipped?: number;
  added?: number;
}> {
  const form = new FormData();
  form.append("file", body.file);
  form.append("mode", body.mode);
  return request(`${API}/music/playlists/${playlistId}/reimport-csv`, {
    method: "POST",
    body: form,
  });
}

export async function fetchPlaylistSubgenres(): Promise<{ items: string[] }> {
  return request(`${API}/music/playlists/subgenres`);
}

export async function updatePlaylistSnapshotMetadata(
  playlistId: number,
  entryId: number,
  body: { genres?: string | null; record_label?: string | null }
): Promise<{ ok: boolean; snapshot?: PlaylistSnapshotMeta }> {
  return request(`${API}/music/playlists/${playlistId}/tracks/${entryId}/snapshot`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function linkPlaylistTrackEntry(
  playlistId: number,
  entryId: number,
  path: string
): Promise<{ ok: boolean }> {
  return request(`${API}/music/playlists/${playlistId}/tracks/link`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entry_id: entryId, path }),
  });
}

export async function findPlaylistTrackInDisk(
  playlistId: number,
  entryId: number
): Promise<{
  ok: boolean;
  found?: boolean;
  path?: string;
  title?: string;
  artist_name?: string;
  album_title?: string;
  year?: string;
  cover_url?: string | null;
  candidates?: {
    path: string;
    title: string;
    artist_name: string;
    album_title?: string | null;
    year?: string | null;
    cover_url?: string | null;
  }[];
  error?: string;
}> {
  return request(`${API}/music/playlists/${playlistId}/tracks/find-in-disk`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entry_id: entryId }),
  });
}

export async function fetchPlaylistTracks(
  id: number
): Promise<{ items: PlaylistTrack[] }> {
  return request(`${API}/music/playlists/${id}/tracks`);
}

export async function playTrack(body: {
  path: string;
  artist_id?: number;
  title?: string;
  release?: string;
  record?: boolean;
}) {
  return request<{ stream_url: string; title?: string; cover_url?: string | null }>(`${API}/music/play`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, media_type: 200 }),
  });
}

export async function importSql(replace = false) {
  return request<{ tables: Record<string, number>; errors: string[] }>(
    `${API}/import/sql?replace=${replace}`,
    { method: "POST" }
  );
}

export async function syncFolders(module = "all", mediaRoot?: string) {
  return request<{ status: string; results: unknown[] }>(`${API}/sync/folders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ module, media_root: mediaRoot ?? null }),
  });
}

/** Rebuild franchise index so new Movies/Books/Games folders appear in Related. */
export async function rescanSeriesLocalData(force = true) {
  return request<{
    status: string;
    franchise_count: number;
    scanned_at?: string | null;
    path?: string;
  }>(`${API}/sync/franchise-index?force=${force ? "true" : "false"}`, {
    method: "POST",
  });
}

/** Cached franchise-index status (admin). */
export async function fetchFranchiseIndexStatus() {
  return request<{
    status: string;
    franchise_count: number;
    scanned_at?: string | null;
    path?: string;
    index_version?: number;
  }>(`${API}/sync/franchise-index`);
}

export type FranchiseOverrideEdge = {
  type: "link" | "exclude" | string;
  from: string;
  to: string;
  reason?: string;
};

export async function fetchFranchiseAliases() {
  return request<{
    aliases: Record<string, string>;
    storage?: string;
    setting_key?: string;
    count: number;
  }>(`${API}/sync/franchise-aliases`);
}

export async function saveFranchiseAliases(
  aliases: Record<string, string>,
  rebuild = true
) {
  return request<{
    ok: boolean;
    aliases: Record<string, string>;
    count: number;
    storage?: string;
    setting_key?: string;
    rebuilt?: { franchise_count: number; scanned_at?: string | null } | null;
  }>(`${API}/sync/franchise-aliases?rebuild=${rebuild ? "true" : "false"}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ aliases }),
  });
}

export async function fetchFranchiseOverrides() {
  return request<{
    overrides: FranchiseOverrideEdge[];
    storage?: string;
    setting_key?: string;
    count: number;
  }>(`${API}/sync/franchise-overrides`);
}

export async function saveFranchiseOverrides(
  overrides: FranchiseOverrideEdge[],
  rebuild = true
) {
  return request<{
    ok: boolean;
    overrides: FranchiseOverrideEdge[];
    count: number;
    storage?: string;
    setting_key?: string;
    rebuilt?: { franchise_count: number; scanned_at?: string | null } | null;
  }>(`${API}/sync/franchise-overrides?rebuild=${rebuild ? "true" : "false"}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ overrides }),
  });
}

export async function fetchMediaRelated(
  path: string,
  opts?: { subseries?: string | null }
) {
  const q = new URLSearchParams({ path });
  if (opts?.subseries?.trim()) q.set("subseries", opts.subseries.trim());
  return request<MediaRelatedPayload>(`${API}/media/related?${q.toString()}`);
}

export type AppSettings = {
  media_root: string;
  media_root_configured: boolean;
  media_root_chosen: boolean;
  media_server_url: string;
  public_url?: string;
  suggested_library_parent?: string;
  database_url: string;
  admin_password_custom?: boolean;
  admin_nsfw_password_custom?: boolean;
  /** Global Movies/Series: open with OS player (default true). */
  play_videos_locally?: boolean;
};

export async function fetchAppSettings(): Promise<AppSettings> {
  return request(`${API}/settings`);
}

export async function savePlayVideosLocally(
  enabled: boolean
): Promise<{ play_videos_locally: boolean }> {
  return request(`${API}/settings/play-videos-locally`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
}

export async function openLocalMediaFile(
  path: string
): Promise<{ ok: boolean; path: string }> {
  return request(
    `${API}/media/open-local?path=${encodeURIComponent(path)}`,
    { method: "POST" }
  );
}

export async function pickMediaRoot(): Promise<{
  media_root: string;
  media_root_configured: boolean;
}> {
  return request(
    `${API}/settings/pick-media-root`,
    { method: "POST" },
    300_000
  );
}

export async function pickCreateLibrary(): Promise<{
  media_root: string;
  media_root_configured: boolean;
}> {
  return request(
    `${API}/settings/pick-create-library`,
    { method: "POST" },
    300_000
  );
}

export async function createMediaLibrary(parentPath: string): Promise<{
  media_root: string;
  media_root_configured: boolean;
}> {
  return request(`${API}/settings/create-library`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parent_path: parentPath }),
  });
}

export type ApiCredentialService = {
  id: string;
  name: string;
  description: string;
  doc_url: string;
  fields: Array<"key" | "secret" | "user_agent">;
  configured: boolean;
  source: string;
  hints: Record<string, string | null | undefined>;
};

export async function fetchApiCredentials(): Promise<{
  services: ApiCredentialService[];
}> {
  return request(`${API}/settings/api-credentials`);
}

export async function exportApiCredentials(): Promise<{
  filename: string;
  text: string;
}> {
  return request(`${API}/settings/api-credentials/export`);
}

export async function saveApiCredential(
  serviceId: string,
  body: { key?: string; secret?: string; user_agent?: string }
): Promise<{ service: ApiCredentialService }> {
  return request(`${API}/settings/api-credentials/${encodeURIComponent(serviceId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function clearApiCredential(
  serviceId: string
): Promise<{ service: ApiCredentialService }> {
  return request(
    `${API}/settings/api-credentials/${encodeURIComponent(serviceId)}`,
    { method: "DELETE" }
  );
}

export type AdminSecurityPayload = {
  profiles: Array<{
    user_id: number;
    username: string;
    is_admin: boolean;
    avatar?: string | null;
  }>;
  admin_password_custom: boolean;
  admin_nsfw_password_custom: boolean;
  can_edit_admin_password?: boolean;
  can_grant_admin?: boolean;
  public_url: string;
  media_server_url: string;
};

export async function fetchAdminSecurity(): Promise<AdminSecurityPayload> {
  return request(`${API}/settings/admin-security`);
}

export async function saveAdminPasswords(body: {
  admin_password?: string | null;
}): Promise<{
  admin_password_set: boolean;
  admin_nsfw_password_set: boolean;
}> {
  return request(`${API}/settings/admin-passwords`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function setGuestAdminAccess(
  userId: number,
  enabled: boolean
): Promise<{ user_id: number; username: string; is_admin: boolean }> {
  return request(`${API}/settings/profiles/${userId}/admin-access`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
}

export async function saveAppUrls(body: {
  public_url?: string | null;
  media_server_url?: string | null;
}): Promise<{
  public_url: string;
  public_url_saved: boolean;
  media_server_url: string;
  media_server_url_saved: boolean;
}> {
  return request(`${API}/settings/app-urls`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function renameGuestProfile(
  userId: number,
  displayName: string
): Promise<{ user_id: number; username: string; is_admin: boolean }> {
  return request(`${API}/settings/profiles/${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ display_name: displayName }),
  });
}

/** Admin: native multi-folder picker → create leaf Audio/*.lnk to Music releases. */
export async function addLeafAudio(folderPath: string): Promise<{
  created: number;
  skipped: number;
  cancelled: boolean;
}> {
  return request(
    `${API}/media/leaf-audio/add`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_path: folderPath }),
    },
    300_000
  );
}

export type LeafOwnershipModule = "books" | "movies" | "series" | "games";

export type LeafOwnershipStatus = {
  owned: boolean;
  signed: boolean;
  folder_path?: string;
};

export type LeafOwnershipItem = LeafOwnershipStatus & {
  id?: number;
  module: LeafOwnershipModule | string;
  leaf_id?: string | null;
  folder_path?: string;
};

export async function fetchLeafOwnershipSummary(): Promise<{
  modules: Record<string, { owned: number; signed: number }>;
}> {
  return request(`${API}/media/ownership/summary`);
}

export type PhysicalArtworkEntry = {
  label: string;
  canonical?: string | null;
  source?: string | null;
  url?: string | null;
  folder_path?: string | null;
  subsection?: string | null;
};

export type PhysicalOwnershipItem = LeafOwnershipItem & {
  title?: string | null;
  year?: string | null;
  date_iso?: string | null;
  franchise?: string | null;
  franchise_id?: string | null;
  platform?: string | null;
  edition?: string | null;
  format?: string | null;
  notes?: string | null;
  subtitle?: string | null;
  cover_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  genres?: string[];
  autographs?: string[];
  autograph_images?: PhysicalArtworkEntry[];
  local?: boolean;
};

export type PhysicalOwnershipDetail = PhysicalOwnershipItem & {
  artwork?: Record<string, PhysicalArtworkEntry[]>;
  local_autographs?: string[];
  local_title?: string | null;
  local_franchise?: string | null;
  local_year?: string | null;
  local_genres?: string[];
  local_platform?: string | null;
  total_images?: number;
};

export type PhysicalOwnershipSyncResult = {
  module: string;
  folder_path: string;
  local: boolean;
  title?: string | null;
  franchise?: string | null;
  year?: string | null;
  date_iso?: string | null;
  platform?: string | null;
  genres?: string[];
  autographs?: string[];
  autograph_images?: PhysicalArtworkEntry[];
  artwork?: Record<string, PhysicalArtworkEntry[]>;
  cover_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  total_images?: number;
};

export async function fetchLeafOwnership(
  module: LeafOwnershipModule,
  opts?: { enriched?: boolean }
): Promise<{
  module: string;
  items: PhysicalOwnershipItem[];
  counts: { owned: number; signed: number };
}> {
  const q = new URLSearchParams({ module });
  if (opts?.enriched) q.set("enriched", "true");
  return request(`${API}/media/ownership?${q}`);
}

export async function exportOwnershipXlsx(
  module: LeafOwnershipModule
): Promise<Blob> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(
    `${API}/media/ownership/export.xlsx?module=${encodeURIComponent(module)}`,
    { headers }
  );
  await throwIfNotOk(res);
  return res.blob();
}

export async function previewOwnershipImport(
  module: LeafOwnershipModule,
  file: File
) {
  const form = new FormData();
  form.append("file", file);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(
    `${API}/media/ownership/import/preview?module=${encodeURIComponent(module)}`,
    { method: "POST", headers, body: form }
  );
  await throwIfNotOk(res);
  return res.json() as Promise<{
    ok: boolean;
    counts: Record<string, number>;
    rows: Record<string, unknown>[];
    total: number;
  }>;
}

export async function commitOwnershipImport(
  module: LeafOwnershipModule,
  rows: Record<string, unknown>[]
) {
  return request<{
    ok: boolean;
    added: number;
    updated: number;
    total: number;
  }>(`${API}/media/ownership/import/commit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ module, rows }),
  });
}

export async function exportMerchXlsx(): Promise<Blob> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(`${API}/music/merch/export.xlsx`, { headers });
  await throwIfNotOk(res);
  return res.blob();
}

export async function fetchLeafOwnershipStatus(
  module: LeafOwnershipModule,
  folderPath: string
): Promise<LeafOwnershipStatus> {
  const q = new URLSearchParams({
    module,
    folder_path: folderPath,
  });
  return request(`${API}/media/ownership/status?${q}`);
}

export async function fetchPhysicalOwnershipDetail(
  module: LeafOwnershipModule,
  folderPath: string
): Promise<PhysicalOwnershipDetail> {
  const q = new URLSearchParams({
    module,
    folder_path: folderPath,
  });
  return request(`${API}/media/ownership/item?${q}`);
}

export async function syncPhysicalOwnershipLocal(
  module: LeafOwnershipModule,
  folderPath: string,
  leafId?: string | null
): Promise<PhysicalOwnershipSyncResult> {
  const q = new URLSearchParams({
    module,
    folder_path: folderPath,
  });
  if (leafId) q.set("leaf_id", leafId);
  return request(`${API}/media/ownership/sync?${q}`);
}

export async function setLeafOwnership(body: {
  module: LeafOwnershipModule;
  folder_path: string;
  leaf_id?: string | null;
  owned?: boolean;
  signed?: boolean;
  title?: string | null;
  franchise?: string | null;
  year?: string | null;
  edition?: string | null;
  format?: string | null;
  genres?: string[] | null;
  autographs?: string[] | null;
  notes?: string | null;
}): Promise<LeafOwnershipStatus> {
  return request(`${API}/media/ownership`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function setMediaRoot(path: string): Promise<{
  media_root: string;
  media_root_configured: boolean;
}> {
  return request(`${API}/settings/media-root`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
  });
}

export async function fetchMoviesCatalog(params?: {
  letter?: string;
  search?: string;
  page?: number;
  page_size?: number;
}) {
  const q = new URLSearchParams();
  if (params?.letter) q.set("letter", params.letter);
  if (params?.search) q.set("search", params.search);
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const qs = q.toString();
  return request<{
    franchises: import("./types").SeriesFranchiseCard[];
    films: import("./types").MoviesFilmCard[];
    scanned_at: string | null;
    letters?: string[];
    /** A–Z from film titles (Films catalog scope). */
    films_letters?: string[];
    total?: number;
  }>(`${API}/movies/catalog${qs ? `?${qs}` : ""}`);
}

export async function fetchMoviesDashboard() {
  return request<
    import("./types").SeriesDashboard & {
      franchise_count?: number;
      film_count?: number;
      top_franchises?: import("./types").SeriesFranchiseCard[];
      top_films?: import("./types").MoviesFilmCard[];
      scanned_at?: string | null;
    }
  >(`${API}/movies/dashboard`);
}

export async function fetchBooksCatalog(params?: {
  letter?: string;
  search?: string;
  page?: number;
  page_size?: number;
}) {
  const q = new URLSearchParams();
  if (params?.letter) q.set("letter", params.letter);
  if (params?.search) q.set("search", params.search);
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const qs = q.toString();
  return request<{
    franchises: import("./types").SeriesFranchiseCard[];
    books?: import("./types").MoviesFilmCard[];
    films?: import("./types").MoviesFilmCard[];
    scanned_at: string | null;
    letters?: string[];
    total?: number;
  }>(`${API}/books/catalog${qs ? `?${qs}` : ""}`);
}

export async function fetchBooksDashboard(recentIds: string[] = []) {
  const q = recentIds.length
    ? `?recent=${encodeURIComponent(recentIds.join(","))}`
    : "";
  return request<
    import("./types").SeriesDashboard & {
      franchise_count?: number;
      book_count?: number;
      top_franchises?: import("./types").SeriesFranchiseCard[];
      top_books?: import("./types").MoviesFilmCard[];
      top_films?: import("./types").MoviesFilmCard[];
      scanned_at?: string | null;
    }
  >(`${API}/books/dashboard${q}`);
}

export async function fetchBooksFilterOptions() {
  return request<SeriesFilterOptions>(`${API}/books/filters/options`);
}

export async function resolveBooksPath(path: string) {
  return request<{
    work_id: string;
    book_id: string | null;
    letter: string;
    name: string;
    book_title?: string;
  }>(`${API}/books/resolve?path=${encodeURIComponent(path)}`);
}

export async function fetchBooksFranchiseOverview(
  workId: string,
  orientation: "portrait" | "landscape" = "portrait"
) {
  return request<import("./types").SeriesOverview>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function fetchBooksFranchise(workId: string) {
  return request<import("./types").MoviesWorkDetail>(
    `${API}/books/franchises/${encodeURIComponent(workId)}`
  );
}

export async function fetchBooksFranchiseSeries(workId: string) {
  return request<{ items: Array<Record<string, unknown>> }>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/media/series`
  );
}

export async function fetchBooksFranchiseAudio(workId: string) {
  return request<{ releases: Array<Record<string, unknown>> }>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/media/audio`
  );
}

export async function fetchBooksFranchiseLibrary(workId: string) {
  return request<{ items: Array<Record<string, unknown>> }>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/media/library`
  );
}

export async function fetchBooksFranchiseGames(workId: string) {
  return request<{ items: Array<Record<string, unknown>> }>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/media/games`
  );
}

export async function fetchBooksBook(bookId: string) {
  return request<import("./types").MoviesFilmDetail>(
    `${API}/books/books/${encodeURIComponent(bookId)}`
  );
}

export async function fetchBooksBookOverview(
  bookId: string,
  orientation: "portrait" | "landscape" = "portrait"
) {
  return request<
    import("./types").SeriesOverview & {
      versions?: import("./types").MoviesFilmDetail["versions"];
      volumes?: import("./types").MoviesFilmDetail["versions"];
      work?: import("./types").MoviesFilmDetail["work"];
      open_url?: string | null;
      open_label?: string | null;
    }
  >(
    `${API}/books/books/${encodeURIComponent(bookId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function fetchBooksBookAudio(bookId: string) {
  return request<{ releases: Array<Record<string, unknown>> }>(
    `${API}/books/books/${encodeURIComponent(bookId)}/media/audio`
  );
}

export async function fetchBooksBookPlayerTracks(bookId: string) {
  return request<{
    tracks: Array<{
      id: string;
      title: string;
      play_url: string;
      play_path?: string | null;
      cover_url?: string | null;
      artist?: string | null;
    }>;
    count: number;
  }>(`${API}/books/books/${encodeURIComponent(bookId)}/player-tracks`);
}

export async function fetchMoviesFilterOptions() {
  return request<SeriesFilterOptions>(`${API}/movies/filters/options`);
}

export async function fetchMoviesPublishers() {
  return request<{ publishers: string[] }>(`${API}/movies/publishers`);
}

export async function fetchMoviesFranchise(workId: string) {
  return request<import("./types").MoviesWorkDetail>(
    `${API}/movies/franchises/${encodeURIComponent(workId)}`
  );
}

export async function fetchMoviesFranchiseOverview(
  workId: string,
  orientation: "portrait" | "landscape" = "portrait"
) {
  return request<import("./types").SeriesOverview>(
    `${API}/movies/franchises/${encodeURIComponent(workId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function refreshMoviesWorkMetadata(
  workId: string,
  includeBio = true
) {
  return request(
    `${API}/movies/franchises/${encodeURIComponent(workId)}/refresh-metadata?include_bio=${includeBio ? "true" : "false"}`,
    { method: "POST" }
  );
}

export async function fetchMoviesFilm(filmId: string) {
  return request<import("./types").MoviesFilmDetail>(
    `${API}/movies/films/${encodeURIComponent(filmId)}`
  );
}

export async function fetchMoviesFilmOverview(
  filmId: string,
  orientation: "portrait" | "landscape" = "portrait"
) {
  return request<
    import("./types").SeriesOverview & {
      versions?: import("./types").MoviesFilmDetail["versions"];
      work?: import("./types").MoviesFilmDetail["work"];
      directors?: string[];
      display_date?: string | null;
      date_iso?: string | null;
      trailer_url?: string | null;
      has_video?: boolean;
      photocards?: import("./types").MoviesFilmDetail["photocards"];
    }
  >(
    `${API}/movies/films/${encodeURIComponent(filmId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function refreshMoviesFilmMetadata(
  filmId: string,
  includeBio = true
) {
  return request(
    `${API}/movies/films/${encodeURIComponent(filmId)}/refresh-metadata?include_bio=${includeBio ? "true" : "false"}`,
    { method: "POST" }
  );
}

export async function fetchMoviesFilmAudio(filmId: string) {
  return request<{
    releases: Array<{
      id: string;
      title: string;
      category?: string;
      cover_url?: string | null;
      folder_path?: string | null;
      navigate_band_id?: number | null;
      navigate_release_id?: string | null;
      date_iso?: string | null;
      display_date?: string | null;
      source_artist_name?: string | null;
    }>;
    categories: string[];
  }>(`${API}/movies/films/${encodeURIComponent(filmId)}/media/audio`);
}

export async function fetchMoviesFilmLibrary(filmId: string) {
  return request<{
    items: Array<{
      id?: string;
      title?: string;
      name?: string;
      cover_url?: string | null;
      banner_url?: string | null;
      logo_url?: string | null;
      path?: string;
      folder_path?: string;
      date_iso?: string | null;
      display_date?: string | null;
      open_url?: string | null;
      open_mode?: "tab" | "local" | null;
      open_label?: string | null;
    }>;
    count: number;
  }>(`${API}/movies/films/${encodeURIComponent(filmId)}/media/library`);
}

export async function fetchMoviesFilmTrailer(filmId: string) {
  return request<{ trailer_url: string | null }>(
    `${API}/movies/films/${encodeURIComponent(filmId)}/trailer`
  );
}

export async function saveMoviesFilmTrailer(
  filmId: string,
  trailer_url: string | null
) {
  return request<{ trailer_url: string | null }>(
    `${API}/movies/films/${encodeURIComponent(filmId)}/trailer`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trailer_url }),
    }
  );
}

export async function patchMoviesFilmAbout(
  filmId: string,
  body: {
    bio?: string;
    writers?: string;
    directors?: string[] | string;
    country_id?: number | null;
    activity_start?: string;
    activity_end?: string;
    publishers?: string;
    languages?: string[];
    genres?: { id?: number | string | null; name: string }[];
  }
) {
  return request<{ ok: boolean; film_id?: string }>(
    `${API}/movies/films/${encodeURIComponent(filmId)}/about`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchMoviesWorkAbout(
  workId: string,
  body: { bio?: string; writers?: string }
) {
  return request<{ ok: boolean; work_id?: string }>(
    `${API}/movies/franchises/${encodeURIComponent(workId)}/about`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchBooksWorkAbout(
  workId: string,
  body: { bio?: string; writers?: string }
) {
  return request<{ ok: boolean; work_id?: string }>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/about`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchBooksBookAbout(
  bookId: string,
  body: {
    bio?: string;
    writers?: string;
    country_id?: number | null;
    activity_start?: string;
    activity_end?: string;
    publishers?: string;
    languages?: string[];
    genres?: { id?: number | string | null; name: string }[];
    content_category?: string | null;
  }
) {
  return request<{ ok: boolean; book_id?: string }>(
    `${API}/books/books/${encodeURIComponent(bookId)}/about`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchGamesGameAbout(
  gameId: string,
  body: {
    bio?: string;
    developers?: string;
    publishers?: string;
    platform?: string | null;
    activity_start?: string;
    languages?: string[];
    genres?: { id?: number | string | null; name: string }[];
    web_url?: string | null;
  }
) {
  return request<{
    ok: boolean;
    game_id?: string;
    platform?: string | null;
    folder_path?: string;
    moved?: boolean;
  }>(`${API}/games/games/${encodeURIComponent(gameId)}/about`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function addBooksBookCastMember(
  bookId: string,
  body: {
    kind?: string;
    bucket?: string;
    name: string;
    character?: string;
    photo_url?: string;
    character_photo_url?: string;
    roles?: string[];
    language?: string;
  }
) {
  return request<{ id?: string }>(
    `${API}/books/books/${encodeURIComponent(bookId)}/cast`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchBooksBookCastMember(
  bookId: string,
  memberId: string | number,
  body: Record<string, unknown>
) {
  return request(
    `${API}/books/books/${encodeURIComponent(bookId)}/cast/${encodeURIComponent(String(memberId))}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function refreshBooksWorkMetadata(workId: string) {
  return request<{ ok: boolean; work_id?: string }>(
    `${API}/books/franchises/${encodeURIComponent(workId)}/refresh-metadata`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function addMoviesFilmCastMember(
  filmId: string,
  body: {
    kind?: string;
    bucket?: string;
    name: string;
    character?: string;
    photo_url?: string;
    character_photo_url?: string;
    roles?: string[];
    language?: string;
  }
) {
  return request<SeriesCastMember>(
    `${API}/movies/films/${encodeURIComponent(filmId)}/cast`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchMoviesFilmCastMember(
  filmId: string,
  memberId: string | number,
  body: {
    kind?: string;
    bucket?: string;
    name?: string;
    character?: string;
    photo_url?: string | null;
    actor_photo_url?: string | null;
    actors?: (string | { name: string; photo_url?: string | null })[];
    roles?: string[];
    language?: string;
    delete?: boolean;
  }
) {
  return request<SeriesCastMember | { ok: boolean; deleted?: boolean }>(
    `${API}/movies/films/${encodeURIComponent(filmId)}/cast/${encodeURIComponent(String(memberId))}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function resolveMoviesPath(path: string) {
  return request<{
    work_id: string;
    film_id: string | null;
    letter?: string;
    name?: string;
    film_title?: string;
  }>(`${API}/movies/resolve?path=${encodeURIComponent(path)}`);
}

export async function fetchMoviesFranchiseSeries(workId: string) {
  return request<{
    items: {
      id: string;
      title: string;
      date_iso?: string | null;
      path?: string;
      cover_url?: string | null;
      navigate_franchise_id?: string;
      open_mode?: string;
    }[];
    count: number;
  }>(`${API}/movies/franchises/${encodeURIComponent(workId)}/media/series`);
}

export async function fetchMoviesFranchiseAudio(workId: string) {
  return request<{
    releases: Array<{
      id: string;
      title: string;
      category?: string;
      cover_url?: string | null;
      folder_path?: string | null;
    }>;
    categories: string[];
  }>(`${API}/movies/franchises/${encodeURIComponent(workId)}/media/audio`);
}

export async function fetchMoviesFranchiseLibrary(workId: string) {
  return request<{ items: Array<Record<string, unknown>> }>(
    `${API}/movies/franchises/${encodeURIComponent(workId)}/media/library`
  );
}

export async function fetchMoviesFranchiseGames(workId: string) {
  return request<{ items: Array<Record<string, unknown>> }>(
    `${API}/movies/franchises/${encodeURIComponent(workId)}/media/games`
  );
}

export async function fetchMoviesGallery(path: string) {
  return request<{
    folder_path: string;
    items: import("./types").SeriesGalleryItem[];
    sections: import("./types").SeriesGallerySection[];
  }>(`${API}/movies/gallery?path=${encodeURIComponent(path)}`);
}

export async function fetchUniverses(
  module?: "movies" | "series" | "books" | "games"
) {
  const q = module ? `?module=${encodeURIComponent(module)}` : "";
  return request<{ universes: import("./types").Universe[] }>(
    `${API}/universes${q}`
  );
}

export async function fetchUniverse(universeId: number) {
  return request<import("./types").Universe>(
    `${API}/universes/${universeId}`
  );
}

export async function lookupUniverse(
  module: "movies" | "series" | "books" | "games",
  slug: string,
  leafId?: string | null
) {
  const q = new URLSearchParams({
    module,
    slug,
  });
  if (leafId) q.set("leaf_id", leafId);
  return request<{
    universe: import("./types").Universe | null;
    universes: import("./types").Universe[];
    leaf_id?: string | null;
    sync_universe_ids?: number[];
    scope?: "leaf" | "franchise";
  }>(`${API}/universes/lookup?${q.toString()}`);
}

export async function createUniverse(body: {
  name: string;
  overview?: string | null;
  portrait_path?: string | null;
  landscape_path?: string | null;
  banner_path?: string | null;
  logo_path?: string | null;
}) {
  return request<import("./types").Universe>(`${API}/universes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteUniverse(universeId: number) {
  return request<{ ok: boolean }>(`${API}/universes/${universeId}`, {
    method: "DELETE",
  });
}

export async function patchUniverseOverview(
  universeId: number,
  overview: string | null
) {
  return patchUniverse(universeId, { overview });
}

export async function patchUniverse(
  universeId: number,
  body: {
    name?: string;
    overview?: string | null;
    portrait_path?: string | null;
    landscape_path?: string | null;
    banner_path?: string | null;
    logo_path?: string | null;
  }
) {
  return request<import("./types").Universe>(`${API}/universes/${universeId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchUniverseCards(universeId: number) {
  return request<{ items: import("./types").UniverseCard[] }>(
    `${API}/universes/${universeId}/cards`
  );
}

export async function fetchUniverseHub(universeId: number) {
  return request<import("./types").UniverseHub>(
    `${API}/universes/${universeId}/hub`
  );
}

export async function fetchUniverseLanding(
  universeId: number,
  preferModule: "movies" | "series" = "movies"
) {
  return request<import("./types").UniverseLanding>(
    `${API}/universes/${universeId}/landing?prefer_module=${encodeURIComponent(preferModule)}`
  );
}

export async function linkUniverseMember(
  universeId: number,
  module: "movies" | "series" | "books" | "games",
  slug: string,
  leafId?: string | null
) {
  return request(`${API}/universes/${universeId}/members`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      module,
      slug,
      ...(leafId ? { leaf_id: leafId } : {}),
    }),
  });
}

export async function unlinkUniverseMember(
  universeId: number,
  module: "movies" | "series" | "books" | "games",
  slug: string,
  leafId?: string | null
) {
  const q = new URLSearchParams({ module, slug });
  if (leafId) q.set("leaf_id", leafId);
  return request(
    `${API}/universes/${universeId}/members?${q.toString()}`,
    { method: "DELETE" }
  );
}

export async function pickUniverseMediaImage(
  kind?: "Portrait" | "Landscape" | "Banner" | "Logo"
) {
  const q = kind ? `?kind=${encodeURIComponent(kind)}` : "";
  return request<{
    cancelled: boolean;
    path: string | null;
    url: string | null;
  }>(`${API}/universes/pick-media-image${q}`, { method: "POST" }, 300_000);
}

export async function setUniverseArtPath(
  universeId: number,
  kind: "Portrait" | "Landscape" | "Banner" | "Logo",
  path: string | null
) {
  return request<
    import("./types").Universe & { uploaded?: string; path?: string | null }
  >(`${API}/universes/${universeId}/art`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, path }),
  });
}

/** @deprecated Prefer setUniverseArtPath / pickUniverseMediaImage */
export async function uploadUniverseArt(
  universeId: number,
  kind: "Portrait" | "Landscape" | "Banner" | "Logo",
  file: File
) {
  void file;
  const picked = await pickUniverseMediaImage(kind);
  if (picked.cancelled || !picked.path) {
    throw new Error("No image selected");
  }
  return setUniverseArtPath(universeId, kind, picked.path);
}

export async function pullUniverseTmdbPortrait(universeId: number) {
  return request<import("./types").Universe>(
    `${API}/universes/${universeId}/tmdb-portrait`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

/** @deprecated Use fetchUniverses */
export async function fetchMoviesUniverses() {
  return fetchUniverses();
}

/** @deprecated Use linkUniverseMember */
export async function linkMoviesUniverseMember(
  universeId: number,
  workSlug: string
) {
  return linkUniverseMember(universeId, "movies", workSlug);
}

/** @deprecated Use unlinkUniverseMember */
export async function unlinkMoviesUniverseMember(
  universeId: number,
  workSlug: string
) {
  return unlinkUniverseMember(universeId, "movies", workSlug);
}

export async function fetchSeriesCatalog(params?: {
  letter?: string;
  search?: string;
  page?: number;
  page_size?: number;
}) {
  const q = new URLSearchParams();
  if (params?.letter) q.set("letter", params.letter);
  if (params?.search) q.set("search", params.search);
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const qs = q.toString();
  return request<SeriesCatalogPayload>(
    `${API}/series/catalog${qs ? `?${qs}` : ""}`
  );
}

export async function fetchSeriesDashboard() {
  return request<SeriesDashboard>(`${API}/series/dashboard`);
}

export async function fetchSeriesFilterOptions() {
  return request<SeriesFilterOptions>(`${API}/series/filters/options`);
}

export async function fetchSeriesFranchise(franchiseId: string) {
  return request<SeriesFranchiseDetail>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}`
  );
}

export async function fetchSeriesOverview(
  franchiseId: string,
  orientation = "portrait"
) {
  return request<SeriesOverview>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function refreshSeriesMetadata(
  franchiseId: string,
  includeBio = true
) {
  return request<{ ok: boolean; refreshed_at?: string; tmdb_id?: string }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/refresh-metadata?include_bio=${includeBio ? "true" : "false"}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

/** Create missing Season N / Specials folders from TMDb (additive). */
export async function updateSeriesFoldersFromTmdb(
  franchiseId: string,
  subseriesId?: string
) {
  const q = subseriesId
    ? `?subseries_id=${encodeURIComponent(subseriesId)}`
    : "";
  return request<{
    ok: boolean;
    franchise?: string;
    created?: string[];
    skipped?: string[];
    errors?: string[];
    created_count?: number;
    skipped_count?: number;
  }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/update-folders${q}`,
    { method: "POST" },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function patchSeriesAbout(
  franchiseId: string,
  body: {
    bio?: string;
    writers?: string;
    country_id?: number | null;
    activity_start?: string;
    activity_end?: string;
    publishers?: string;
    languages?: string[];
    genres?: { id?: number | string | null; name: string }[];
    /** When set, saves about fields for this subseries only. */
    subseries_id?: string;
  }
) {
  return request<{ ok: boolean }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/about`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function addSeriesCastMember(
  franchiseId: string,
  body: {
    bucket: string;
    name: string;
    character?: string;
    photo_url?: string;
    character_photo_url?: string;
    roles?: string[];
    language?: string;
    subseries_ids?: string[];
  }
) {
  return request<SeriesCastMember>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/cast`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function removeSeriesCastMember(
  franchiseId: string,
  memberId: string | number,
  bucket?: string,
  memberName?: string,
  opts?: {
    subseriesId?: string;
    fromFranchise?: boolean;
    retainSubseriesIds?: string[];
  }
) {
  const params = new URLSearchParams();
  if (bucket) params.set("bucket", bucket);
  if (memberName) params.set("name", memberName);
  if (opts?.subseriesId) params.set("subseries_id", opts.subseriesId);
  if (opts?.fromFranchise) params.set("from_franchise", "true");
  if (opts?.retainSubseriesIds?.length) {
    params.set("retain_subseries_ids", opts.retainSubseriesIds.join(","));
  }
  const q = params.toString() ? `?${params.toString()}` : "";
  return request<{ ok: boolean }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/cast/${encodeURIComponent(String(memberId))}${q}`,
    { method: "DELETE" }
  );
}

export async function patchSeriesCastMember(
  franchiseId: string,
  memberId: string | number,
  body: {
    bucket?: string;
    name?: string;
    character?: string;
    photo_url?: string | null;
    actor_photo_url?: string | null;
    actors?: (string | { name: string; photo_url?: string | null })[];
    roles?: string[];
    language?: string;
    performances?: {
      language: string;
      actor_name?: string | null;
      actor_names?: string[];
      photo_url?: string | null;
      actors?: { name: string; photo_url?: string | null }[];
      subseries_ids?: string[];
    }[];
    subseries_ids?: string[];
    /** Scope VA edit to these subseries (empty/omit = franchise-wide default). */
    actor_subseries_ids?: string[];
  }
) {
  return request<SeriesCastMember>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/cast/${encodeURIComponent(String(memberId))}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function addSeriesRelated(
  franchiseId: string,
  body: {
    bucket: "creator" | "similar";
    title: string;
    tmdb_id?: number | string | null;
    date_iso?: string | null;
    poster_url?: string | null;
    overview?: string | null;
    via_members?: string[] | null;
  }
) {
  return request<{ ok: boolean; item: SeriesRelatedShow }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/related`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function removeSeriesRelated(
  franchiseId: string,
  itemId: string | number,
  bucket: "creator" | "similar" = "similar"
) {
  return request<{ ok: boolean }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/related/${encodeURIComponent(String(itemId))}?bucket=${encodeURIComponent(bucket)}`,
    { method: "DELETE" }
  );
}

export type RelatedMediaApi = "series" | "movies" | "books" | "games";

function relatedBase(
  api: RelatedMediaApi,
  franchiseId: string,
  leafId?: string | null
) {
  if (api === "movies") {
    return leafId
      ? `${API}/movies/films/${encodeURIComponent(leafId)}`
      : `${API}/movies/franchises/${encodeURIComponent(franchiseId)}`;
  }
  if (api === "books") {
    return leafId
      ? `${API}/books/books/${encodeURIComponent(leafId)}`
      : `${API}/books/franchises/${encodeURIComponent(franchiseId)}`;
  }
  if (api === "games") {
    return leafId
      ? `${API}/games/games/${encodeURIComponent(leafId)}`
      : `${API}/games/franchises/${encodeURIComponent(franchiseId)}`;
  }
  return `${API}/series/franchises/${encodeURIComponent(franchiseId)}`;
}

export async function addMediaRelated(
  api: RelatedMediaApi,
  franchiseId: string,
  body: {
    bucket: "creator" | "similar";
    title: string;
    tmdb_id?: number | string | null;
    date_iso?: string | null;
    poster_url?: string | null;
    overview?: string | null;
    via_members?: string[] | null;
  },
  leafId?: string | null
) {
  return request<{ ok: boolean; item: SeriesRelatedShow }>(
    `${relatedBase(api, franchiseId, leafId)}/related`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function removeMediaRelated(
  api: RelatedMediaApi,
  franchiseId: string,
  itemId: string | number,
  bucket: "creator" | "similar" = "similar",
  leafId?: string | null
) {
  return request<{ ok: boolean }>(
    `${relatedBase(api, franchiseId, leafId)}/related/${encodeURIComponent(String(itemId))}?bucket=${encodeURIComponent(bucket)}`,
    { method: "DELETE" }
  );
}

export async function createMediaLink(
  api: RelatedMediaApi,
  franchiseId: string,
  body: {
    category: string;
    label: string;
    url: string;
    logo_key?: string | null;
    logo_url?: string | null;
  },
  leafId?: string | null
) {
  if (api === "series") return createSeriesLink(franchiseId, body);
  const base = relatedBase(api, franchiseId, leafId);
  return request<{ ok: boolean; id: string }>(`${base}/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function patchMediaLink(
  api: RelatedMediaApi,
  franchiseId: string,
  linkId: string,
  body: {
    category?: string;
    label?: string;
    url?: string;
    logo_key?: string | null;
    logo_url?: string | null;
    clear_logo_upload?: boolean;
  },
  leafId?: string | null
) {
  if (api === "series") return patchSeriesLink(franchiseId, linkId, body);
  const base = relatedBase(api, franchiseId, leafId);
  return request<{ ok: boolean }>(
    `${base}/links/${encodeURIComponent(linkId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function deleteMediaLink(
  api: RelatedMediaApi,
  franchiseId: string,
  linkId: string,
  leafId?: string | null
) {
  if (api === "series") return deleteSeriesLink(franchiseId, linkId);
  const base = relatedBase(api, franchiseId, leafId);
  return request<{ ok: boolean }>(
    `${base}/links/${encodeURIComponent(linkId)}`,
    { method: "DELETE" }
  );
}

export async function addBandProject(
  bandId: number,
  body: {
    name: string;
    mbid?: string | null;
    member_artist_ids: number[];
  }
) {
  return request<{
    ok: boolean;
    project_band_id: number;
    project_name: string;
    created: number;
  }>(`${API}/music/bands/${bandId}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function createSeriesLink(
  franchiseId: string,
  body: {
    category: string;
    label: string;
    url: string;
    logo_key?: string | null;
    logo_url?: string | null;
  }
) {
  return request<{ ok: boolean; id: string }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/links`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchSeriesLink(
  franchiseId: string,
  linkId: string,
  body: {
    category?: string;
    label?: string;
    url?: string;
    logo_key?: string | null;
    logo_url?: string | null;
    clear_logo_upload?: boolean;
  }
) {
  return request<{ ok: boolean }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/links/${encodeURIComponent(linkId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function deleteSeriesLink(franchiseId: string, linkId: string) {
  return request<{ ok: boolean }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/links/${encodeURIComponent(linkId)}`,
    { method: "DELETE" }
  );
}

export async function fetchSeriesFranchiseMovies(franchiseId: string) {
  return request<{ items: FranchiseMediaEntry[] }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/media/movies`
  );
}

export async function fetchSeriesFolderCounterparts(path: string) {
  return request<{
    movies: Array<Record<string, unknown>>;
    books: Array<Record<string, unknown>>;
    movie_count: number;
    book_count: number;
  }>(
    `${API}/series/folder/media/counterparts?path=${encodeURIComponent(path)}`
  );
}

export async function fetchSeriesFranchiseAudio(franchiseId: string) {
  return request<{
    band_id: number | null;
    releases?: unknown[];
    categories?: unknown[];
    [key: string]: unknown;
  }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/media/audio`
  );
}

export async function fetchSeriesFranchiseShows(franchiseId: string) {
  return request<{
    items: {
      id: string;
      title: string;
      date_iso?: string | null;
      display_date?: string | null;
      cover_url?: string | null;
      folder_path?: string;
      season_count?: number;
      episode_count?: number;
      open_url?: string | null;
      open_mode?: "tab" | "local" | null;
      open_label?: string | null;
      official?: boolean;
    }[];
  }>(`${API}/series/franchises/${encodeURIComponent(franchiseId)}/media/series`);
}

export async function fetchSeriesFranchiseLibrary(franchiseId: string) {
  return request<{ items: FranchiseMediaEntry[] }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/media/library`
  );
}

export async function fetchSeriesFranchiseGames(franchiseId: string) {
  return request<{ items: FranchiseMediaEntry[] }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/media/games`
  );
}

export async function fetchSeriesFolder(path: string) {
  return request<SeriesFolderDetail>(
    `${API}/series/folder?path=${encodeURIComponent(path)}`
  );
}

export type SeriesEpisodeTagInfo = { label: string; count: number };

export type SeriesEpisodeTagsPayload = {
  path: string;
  tags: SeriesEpisodeTagInfo[];
  by_episode: Record<string, string[]>;
};

export async function fetchSeriesEpisodeTags(path: string) {
  return request<SeriesEpisodeTagsPayload>(
    `${API}/series/episode-tags?path=${encodeURIComponent(path)}`
  );
}

export async function putSeriesEpisodeTags(body: {
  path: string;
  episode_id: string;
  tags: string[];
}) {
  return request<SeriesEpisodeTagsPayload>(`${API}/series/episode-tags`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchSeriesGallery(path: string) {
  return request<SeriesGalleryPayload>(
    `${API}/series/gallery?path=${encodeURIComponent(path)}`
  );
}

export async function fetchSeriesOpeningsEndings(franchiseId: string) {
  return request<{
    openings: import("./types").SeriesEpisodeItem[];
    endings: import("./types").SeriesEpisodeItem[];
    extras: import("./types").SeriesEpisodeItem[];
    items: import("./types").SeriesEpisodeItem[];
    title?: string;
    opening_count?: number;
    ending_count?: number;
  }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/playlist/openings-endings`
  );
}

export type ModuleHomeAudioTrack = {
  id: string;
  title: string;
  play_url?: string;
  play_path?: string | null;
  cover_url?: string | null;
  artist?: string | null;
  navigate_band_id?: number | null;
  navigate_release_id?: string | null;
  release_title?: string | null;
};

export async function fetchSeriesHomeAudioPool() {
  return request<{ tracks: ModuleHomeAudioTrack[]; count: number }>(
    `${API}/series/home-audio-pool`
  );
}

export async function fetchMoviesHomeAudioPool() {
  return request<{ tracks: ModuleHomeAudioTrack[]; count: number }>(
    `${API}/movies/home-audio-pool`
  );
}

export async function fetchBooksHomeAudioPool() {
  return request<{ tracks: ModuleHomeAudioTrack[]; count: number }>(
    `${API}/books/home-audio-pool`
  );
}

export async function fetchGamesHomeAudioPool() {
  return request<{ tracks: ModuleHomeAudioTrack[]; count: number }>(
    `${API}/games/home-audio-pool`
  );
}

export async function fetchHobbyFranchiseAudioPool(franchise: string) {
  const q = new URLSearchParams({ franchise: franchise.trim() });
  return request<{ tracks: ModuleHomeAudioTrack[]; count: number }>(
    `${API}/hobbies/franchise-audio-pool?${q}`
  );
}

export async function fetchSeriesPlayerTracks(
  franchiseId: string,
  subseriesId?: string | null
) {
  const q =
    subseriesId && subseriesId.trim()
      ? `?subseries_id=${encodeURIComponent(subseriesId.trim())}`
      : "";
  return request<{
    tracks: {
      id: string;
      title: string;
      play_url: string;
      play_path?: string | null;
      cover_url?: string | null;
      artist?: string | null;
      release_title?: string | null;
      navigate_band_id?: number | null;
      navigate_release_id?: string | null;
    }[];
    count: number;
  }>(
    `${API}/series/franchises/${encodeURIComponent(franchiseId)}/player-tracks${q}`
  );
}

export async function fetchMoviesFilmPlayerTracks(filmId: string) {
  return request<{
    tracks: {
      id: string;
      title: string;
      play_url: string;
      cover_url?: string | null;
      artist?: string | null;
      release_title?: string | null;
    }[];
    count: number;
  }>(`${API}/movies/films/${encodeURIComponent(filmId)}/player-tracks`);
}

export async function fetchSeriesFolderExtras(path: string) {
  return request<{
    items: import("./types").SeriesEpisodeItem[];
    openings: import("./types").SeriesEpisodeItem[];
    endings: import("./types").SeriesEpisodeItem[];
    extras: import("./types").SeriesEpisodeItem[];
  }>(`${API}/series/extras?path=${encodeURIComponent(path)}`);
}

export type RemoteSeriesSeasonPayload = {
  title: string;
  date_iso?: string | null;
  is_specials?: boolean;
  sort_order?: number;
  episodes?: {
    number?: number | null;
    title: string;
    date_iso?: string | null;
    url: string;
  }[];
};

export type RemoteMovieLinkPayload = {
  role: "movie" | "trailer" | "extra";
  title: string;
  url: string;
  sort_order?: number;
  number?: number | null;
  date_iso?: string | null;
};

export type RemoteBookVolumePayload = {
  number?: number | null;
  title: string;
  date_iso?: string | null;
  url: string;
  sort_order?: number;
};

export async function fetchSeriesRemote(path: string) {
  return request<{ folder_path: string; seasons: RemoteSeriesSeasonPayload[] }>(
    `${API}/series/remote?path=${encodeURIComponent(path)}`
  );
}

export async function saveSeriesRemote(
  folder_path: string,
  seasons: RemoteSeriesSeasonPayload[]
) {
  return request<{ folder_path: string; seasons: RemoteSeriesSeasonPayload[] }>(
    `${API}/series/remote`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_path, seasons }),
    }
  );
}

export async function fetchMoviesRemote(path: string) {
  return request<{ folder_path: string; links: RemoteMovieLinkPayload[] }>(
    `${API}/movies/remote?path=${encodeURIComponent(path)}`
  );
}

export async function saveMoviesRemote(
  folder_path: string,
  links: RemoteMovieLinkPayload[]
) {
  return request<{ folder_path: string; links: RemoteMovieLinkPayload[] }>(
    `${API}/movies/remote`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_path, links }),
    }
  );
}

export async function fetchBooksRemote(path: string) {
  return request<{ folder_path: string; volumes: RemoteBookVolumePayload[] }>(
    `${API}/books/remote?path=${encodeURIComponent(path)}`
  );
}

export async function saveBooksRemote(
  folder_path: string,
  volumes: RemoteBookVolumePayload[]
) {
  return request<{ folder_path: string; volumes: RemoteBookVolumePayload[] }>(
    `${API}/books/remote`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_path, volumes }),
    }
  );
}

export type CatalogImportModule = "movies" | "series" | "books" | "games";

export type CatalogImportSearchItem = {
  source: "local" | "tmdb" | "google_books" | "igdb";
  kind:
    | "franchise"
    | "music_artist"
    | "movie"
    | "collection"
    | "tv"
    | "book"
    | "game";
  provider_id: string;
  title: string;
  date?: string | null;
  subtitle?: string | null;
  cover_url?: string | null;
  platforms?: string[];
  platform?: string | null;
};

export type CatalogImportItem = {
  provider_id: string;
  title: string;
  date?: string | null;
  poster_url?: string | null;
  backdrop_url?: string | null;
  seasons?: { number: number; name?: string | null; date?: string | null }[];
  /** Games: platforms this title should be created under. */
  platforms?: string[];
  /** Games Browser platform: URL opened in the browser instead of a local ROM. */
  web_url?: string | null;
  /** Cross-module movie nested under a series leaf. */
  subseries_title?: string | null;
  subseries_date?: string | null;
};

export type CatalogCrossRelatedItem = {
  provider_id: string;
  title: string;
  date?: string | null;
  poster_url?: string | null;
  backdrop_url?: string | null;
  subseries_title?: string | null;
  subseries_date?: string | null;
};

export type CatalogCrossRelatedPayload = {
  other_module: "movies" | "series" | null;
  local_exists: boolean;
  items: CatalogCrossRelatedItem[];
};

export type FranchiseOccupancy = {
  display_name: string;
  modules: string[];
  module_labels: string[];
};

/** Exact franchise/artist name occupancy across Music/Series/Movies/Books/Games. */
export async function fetchFranchiseOccupancy(
  name: string,
  signal?: AbortSignal
) {
  return request<FranchiseOccupancy>(
    `${API}/catalog-import/franchise-occupancy?q=${encodeURIComponent(name.trim())}`,
    { signal }
  );
}

export async function searchCatalogImport(
  module: CatalogImportModule,
  query: string,
  signal?: AbortSignal
) {
  return request<{
    local_franchises: CatalogImportSearchItem[];
    items: CatalogImportSearchItem[];
  }>(
    `${API}/catalog-import/${module}/search?q=${encodeURIComponent(query)}`,
    { signal }
  );
}

export async function previewCatalogImport(
  module: CatalogImportModule,
  item: CatalogImportSearchItem,
  signal?: AbortSignal
) {
  return request<{
    franchise_name: string;
    scope: "single" | "collection" | "series";
    items: CatalogImportItem[];
    platforms?: string[];
  }>(`${API}/catalog-import/${module}/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item),
    signal,
  });
}

export async function fetchCatalogCrossRelated(
  module: CatalogImportModule,
  payload: {
    franchise_name: string;
    nested_series: boolean;
    items: CatalogImportItem[];
  },
  signal?: AbortSignal
): Promise<CatalogCrossRelatedPayload> {
  return request(`${API}/catalog-import/${module}/cross-related`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function createCatalogImport(
  module: CatalogImportModule,
  payload: {
    franchise_name: string;
    belongs_to_franchise?: boolean;
    franchise_home: boolean;
    franchise_home_module?: "series" | "movies" | null;
    include_guide: boolean;
    nested_series: boolean;
    /** @deprecated Prefer `platforms` for Games multi-create. */
    platform?: string;
    platforms?: string[];
    items: CatalogImportItem[];
    include_related?: {
      module: "movies" | "series";
      items: CatalogCrossRelatedItem[];
    } | null;
  }
) {
  return request<{
    ok: boolean;
    franchise_name: string;
    franchise_path: string;
    franchise_paths?: string[];
    platforms?: string[];
    created: string[];
    skipped: string[];
    metadata_errors: string[];
  }>(
    `${API}/catalog-import/${module}/create`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    LONG_RUNNING_TIMEOUT_MS
  );
}

export async function updateCatalogFolders(
  module: CatalogImportModule,
  franchiseName: string
) {
  return request<{
    ok: boolean;
    franchise_name: string;
    folders_created: number;
  }>(`${API}/catalog-import/${module}/update-folders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ franchise_name: franchiseName }),
  });
}

export type CatalogRegistration = {
  id: string;
  name: string;
  has_local_folder: boolean;
};

export async function searchCatalogRegistrations(
  module: CatalogImportModule,
  query: string
) {
  return request<{ items: CatalogRegistration[] }>(
    `${API}/catalog-import/${module}/registrations?q=${encodeURIComponent(
      query
    )}`
  );
}

export async function removeCatalogRegistration(
  module: CatalogImportModule,
  registrationId: string
) {
  return request<{ ok: boolean }>(
    `${API}/catalog-import/${module}/registrations/${encodeURIComponent(
      registrationId
    )}`,
    { method: "DELETE" }
  );
}

export type FranchiseQuizMode = "catalog" | "encyclopedia" | "soundtrack";
export type FranchiseQuizTopic = {
  key: string;
  label: string;
  count: number;
};
export type FranchiseQuizAvailability = {
  catalog: boolean;
  encyclopedia: boolean;
  soundtrack: boolean;
  encyclopedia_topics: FranchiseQuizTopic[];
  soundtrack_topics: FranchiseQuizTopic[];
};
export type FranchiseQuizCatalogItem = {
  id: string;
  module: "series" | "movie" | "book" | "game";
  navigate_id: string;
  title: string;
  date_iso?: string | null;
  cover_url?: string | null;
  path: string;
};
export type FranchiseQuizEncyclopediaItem = {
  id: string;
  title: string;
  number?: number | null;
  variants: {
    id: string;
    url: string;
    title: string;
    source_title: string;
    module: string;
  }[];
};
export type FranchiseQuizSoundChoice = {
  id: string;
  title: string;
  subtitle?: string | null;
  cover_url?: string | null;
  cover_aspect?: "square" | "portrait";
};
export type FranchiseQuizSoundQuestion = {
  id: string;
  play_path: string;
  correct_id: string;
  choices: FranchiseQuizSoundChoice[];
};

function franchiseQuizPath(
  slug: string,
  endpoint: string,
  params?: Record<string, string | number | null | undefined>
) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value != null && String(value)) search.set(key, String(value));
  }
  const suffix = search.size ? `?${search}` : "";
  return `${API}/franchise-quiz/${encodeURIComponent(slug)}/${endpoint}${suffix}`;
}

export function fetchFranchiseQuizAvailability(
  slug: string,
  path?: string | null
) {
  return request<FranchiseQuizAvailability>(
    franchiseQuizPath(slug, "availability", { path })
  );
}

export function fetchFranchiseQuizCatalog(slug: string) {
  return request<{
    columns: {
      key: string;
      label: string;
      items: FranchiseQuizCatalogItem[];
    }[];
    total: number;
  }>(franchiseQuizPath(slug, "catalog"));
}

export function fetchFranchiseQuizEncyclopedia(
  slug: string,
  topic: string,
  path?: string | null
) {
  return request<{ topic: string; items: FranchiseQuizEncyclopediaItem[] }>(
    franchiseQuizPath(slug, "encyclopedia", { topic, path })
  );
}

export function fetchFranchiseQuizSoundtrack(
  slug: string,
  topic: string,
  path?: string | null,
  rounds = 10
) {
  return request<{
    topic: string;
    questions: FranchiseQuizSoundQuestion[];
    available_count: number;
  }>(franchiseQuizPath(slug, "soundtrack", { topic, path, rounds }));
}

export function fetchFranchiseQuizScores(slug: string) {
  return request<Record<string, import("./types").QuizScoreEntry>>(
    franchiseQuizPath(slug, "scores")
  );
}

export function saveFranchiseQuizScore(
  slug: string,
  body: {
    quiz_type: string;
    score: number;
    total: number;
    time_ms: number;
  }
) {
  return request<import("./types").QuizScoreEntry>(
    franchiseQuizPath(slug, "scores"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

/* --- Physical music collection --- */

export type CollectionListParams = {
  q?: string;
  subfilter?: string;
  media?: string;
  animation?: string;
  canvas?: string;
  genre?: string;
  country?: string;
  continent?: string;
  letter?: string;
  sort?: string;
  order?: string;
  view?: "table" | "cards";
  page?: number;
  page_size?: number;
};

export async function pickCollectionFolder(): Promise<{
  ok?: boolean;
  cancelled?: boolean;
  error?: string;
  folder_path?: string;
  artist_name?: string;
  title?: string;
  band_id?: number | null;
  preview?: import("./types").CollectionPreview | null;
}> {
  return request(`${API}/music/collection/pick-folder`, { method: "POST" });
}

export async function fetchCollectionFacets(): Promise<{
  media: string[];
  animation: string[];
  canvas: string[];
  genres: string[];
  subgenre_groups: {
    genre: string;
    items: { id: number | string; name: string }[];
  }[];
  country_groups: {
    continent: string;
    items: { id: number; name: string; iso?: string | null }[];
  }[];
  continents: { id: number; name: string }[];
  total: number;
  counts: {
    pending: number;
    orphan: number;
    autographs: number;
    matched: number;
    media: number;
    animation: number;
    canvas: number;
    genre: number;
    country: number;
  };
}> {
  return request(`${API}/music/collection/facets`);
}

export async function fetchCollection(
  params: CollectionListParams = {}
): Promise<{
  items: import("./types").CollectionLeaf[];
  total: number;
  page: number;
  page_size: number;
  view: string;
}> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== "") q.set(k, String(v));
  }
  const qs = q.toString();
  return request(`${API}/music/collection${qs ? `?${qs}` : ""}`);
}

export async function fetchCollectionItem(id: number) {
  return request<import("./types").CollectionLeaf>(
    `${API}/music/collection/${id}`
  );
}

export async function fetchCollectionPreviewFromFolder(
  bandId: number,
  folderPath: string
) {
  const q = new URLSearchParams({
    band_id: String(bandId),
    folder_path: folderPath,
  });
  return request<import("./types").CollectionPreview>(
    `${API}/music/collection/preview/from-folder?${q}`
  );
}

export async function fetchCollectionStatus(params: {
  folder_path?: string;
  artist?: string;
  title?: string;
  edition?: string;
  media_type?: string;
  original_date?: string;
  release_type?: string;
}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) q.set(k, v);
  }
  return request<{ in_collection: boolean; collection_id: number | null }>(
    `${API}/music/collection/status?${q}`
  );
}

export async function upsertCollectionItem(body: Record<string, unknown>) {
  return request<{ ok: boolean; item: import("./types").CollectionLeaf }>(
    `${API}/music/collection`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function updateCollectionItem(
  id: number,
  body: Record<string, unknown>
) {
  return request<{ ok: boolean; item: import("./types").CollectionLeaf }>(
    `${API}/music/collection/${id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function deleteCollectionItem(id: number) {
  return request<{ ok: boolean }>(`${API}/music/collection/${id}`, {
    method: "DELETE",
  });
}

export async function deleteCollectionItems(ids: number[]) {
  return request<{ ok: boolean; removed: number }>(
    `${API}/music/collection/delete-batch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }
  );
}

export async function previewCollectionImport(file: File) {
  const form = new FormData();
  form.append("file", file);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(`${API}/music/collection/import/preview`, {
    method: "POST",
    headers,
    body: form,
  });
  await throwIfNotOk(res);
  return res.json() as Promise<{
    ok: boolean;
    counts: Record<string, number>;
    rows: Record<string, unknown>[];
    total: number;
  }>;
}

export async function commitCollectionImport(rows: Record<string, unknown>[]) {
  return request<{ ok: boolean; added: number; updated: number; total: number }>(
    `${API}/music/collection/import/commit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    }
  );
}

export async function exportCollectionXlsx(): Promise<Blob> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(`${API}/music/collection/export.xlsx`, { headers });
  await throwIfNotOk(res);
  return res.blob();
}

export async function fetchCollectionMatches(artist: string, title = "") {
  const q = new URLSearchParams({ artist, title });
  return request<{
    items: {
      band_id: number;
      artist?: string | null;
      title?: string | null;
      folder_path?: string | null;
      release_id?: string | null;
    }[];
  }>(`${API}/music/collection/matches?${q}`);
}

/* ---- MERCH ---- */

export type MerchOrientation = "landscape" | "portrait" | "square";

export type MerchCategory = {
  id: number;
  prefix: string;
  label: string;
  orientation: MerchOrientation | string;
  sort: number;
  count?: number;
};

export type MerchItem = {
  id: string;
  label: string;
  url: string;
  back_url?: string | null;
  has_back: boolean;
  category_id: number;
  category_prefix: string;
  category_label: string;
  orientation?: MerchOrientation | string;
  band_id: number;
  band_name: string;
  logo_url?: string | null;
  tour_id: number;
  tour_slug: string;
  tour_title?: string | null;
  show_id: number;
  show_slug: string;
  date_iso?: string | null;
  venue?: string | null;
  city?: string | null;
  event_label: string;
};

export async function fetchMerch() {
  return request<{ categories: MerchCategory[]; items: MerchItem[] }>(
    `${API}/music/merch`
  );
}

export async function fetchMerchCategories() {
  return request<{ categories: MerchCategory[] }>(
    `${API}/music/merch/categories`
  );
}

export async function createMerchCategory(body: {
  label: string;
  orientation?: MerchOrientation | string;
  sort?: number;
}) {
  return request<MerchCategory>(`${API}/music/merch/categories`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function updateMerchCategory(
  id: number,
  body: {
    label?: string;
    orientation?: MerchOrientation | string;
    sort?: number;
  }
) {
  return request<MerchCategory>(`${API}/music/merch/categories/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteMerchCategory(id: number) {
  return request<{ ok: boolean }>(`${API}/music/merch/categories/${id}`, {
    method: "DELETE",
  });
}

/* ---- Hobbies ---- */

export type HobbyPreset = {
  id: string;
  label: string;
  fields: string[];
  cover_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
};

export type HobbyCustomFieldDef = { key: string; label: string };

export type HobbyFieldCatalogEntry = {
  key: string;
  label: string;
  default_on: boolean;
  computed: boolean;
};

export type HobbyCollectionMeta = {
  year?: number | null;
  brand?: string | null;
  theme?: string | null;
  /** Catalog / set checklist (reference). Seeded into Missing on create. */
  items_list?: string[] | string | null;
  missing?: string[] | string | null;
  duplicates?: string[] | string | null;
  shop_url?: string | null;
  tutorial_url?: string | null;
};

export type HobbyCollection = {
  id: number;
  name: string;
  preset: string;
  preset_label: string;
  fields: string[];
  field_labels?: Record<string, string>;
  custom_fields?: HobbyCustomFieldDef[];
  is_custom?: boolean;
  /** @deprecated Prefer media collections for inventories. */
  linked?: boolean;
  link_module?: string | null;
  link_tab?: string | null;
  /** Inventory collection surfaced inside a media module. */
  media?: boolean;
  media_module?: string | null;
  view_kind?: "catalog" | "gallery" | string | null;
  pin_order?: number | null;
  media_backend?: "records" | "merch" | "ownership" | "native" | string | null;
  /** Primary display art (cover preferred). Null when nothing on disk. */
  icon_url?: string | null;
  cover_url?: string | null;
  logo_url?: string | null;
  /** `{Name} - icon` mark URL when present. */
  mark_icon_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  portrait_url?: string | null;
  visualizer_url?: string | null;
  canvas_url?: string | null;
  /** Gallery view: leaf folder name scanned under module trees (e.g. Souvenirs). */
  source_folder?: string | null;
  /** Relative asset path when a cover was uploaded; null/absent = none. */
  icon_path?: string | null;
  item_count: number;
  /** Finite / limited set (vs evergrowing). */
  limited?: boolean;
  /** Expected size when limited (Total). */
  collection_total?: number | null;
  year?: number | null;
  brand?: string | null;
  theme?: string | null;
  items_list?: string[];
  missing?: string[];
  duplicates?: string[];
  shop_url?: string | null;
  tutorial_url?: string | null;
  items_collected?: number | null;
  missing_count?: number | null;
  completion_pct?: number | null;
  pdf_url?: string | null;
  pdf_enabled?: boolean;
  /** True when limited and Missing is empty. */
  is_complete?: boolean;
  /** Whole collection hidden unless NSFW is unlocked. */
  private?: boolean;
};

export type HobbyLinkTargetTab = { id: string; label: string };
export type HobbyLinkTargetModule = {
  module: string;
  label: string;
  tabs: HobbyLinkTargetTab[];
};

export type HobbyFolderArt = {
  name: string;
  cover_url?: string | null;
  logo_url?: string | null;
  mark_icon_url?: string | null;
  icon_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  portrait_url?: string | null;
  visualizer_url?: string | null;
  canvas_url?: string | null;
};

export type HobbyArtKind =
  | "cover"
  | "icon"
  | "logo"
  | "landscape"
  | "banner"
  | "portrait"
  | "visualizer"
  | "canvas";

export type HobbyItem = {
  id: number;
  collection_id: number;
  title?: string | null;
  brand?: string | null;
  theme?: string | null;
  type?: string | null;
  category?: string | null;
  size?: string | null;
  style?: string | null;
  quantity: number;
  total_slots?: number | null;
  year?: number | null;
  items_collected?: number | null;
  missing_count?: number | null;
  completion_pct?: number | null;
  box_size?: string | null;
  missing: string[];
  duplicates: string[];
  image?: string | null;
  image_path?: string | null;
  image_url?: string | null;
  shop_url?: string | null;
  tutorial_url?: string | null;
  notes?: string | null;
  /** Values for custom_* columns. */
  extra?: Record<string, string>;
  /** Resolved Books PDF media URL when year+title match a disk book. */
  pdf_url?: string | null;
  /** Present on Franchises-tab rows (cross-collection). */
  collection_name?: string | null;
  collection_preset?: string | null;
  preset?: string;
  /** Hidden unless session NSFW is unlocked (admin-set). */
  private?: boolean;
  deleted?: boolean;
};

export async function fetchHobbyPresets() {
  return request<{ presets: HobbyPreset[] }>(`${API}/hobbies/presets`);
}

export async function fetchHobbyFieldCatalog() {
  return request<{
    fields: HobbyFieldCatalogEntry[];
    default_fields: string[];
    limited_meta_keys?: string[];
  }>(`${API}/hobbies/field-catalog`);
}

export async function createHobbyCustomCollection(body: {
  name: string;
  fields?: string[];
  custom_fields?: HobbyCustomFieldDef[];
  limited?: boolean;
  collection_total?: number | null;
  meta?: HobbyCollectionMeta | null;
  pdf_enabled?: boolean;
  allow_missing_item_conflicts?: boolean;
  /** @deprecated prefer cover */
  icon?: File | null;
  cover?: File | null;
  markIcon?: File | null;
  logo?: File | null;
  landscape?: File | null;
  banner?: File | null;
  portrait?: File | null;
  visualizer?: File | null;
  canvas?: File | null;
  linked?: boolean;
  link_module?: string | null;
  link_tab?: string | null;
  is_media?: boolean;
  media_module?: string | null;
  view_kind?: string | null;
  pin_order?: number | null;
  media_backend?: string | null;
  source_folder?: string | null;
  private?: boolean;
}) {
  const cover = body.cover || body.icon || null;
  const isMedia = Boolean(body.is_media || body.media_module);
  const linked = Boolean(body.linked) && !isMedia;
  const payload = isMedia
    ? {
        name: body.name,
        preset: "media",
        is_media: true,
        media_module: body.media_module || null,
        view_kind: body.view_kind || "catalog",
        pin_order: body.pin_order ?? null,
        media_backend: body.media_backend || null,
        fields: body.fields || [],
        source_folder: body.source_folder || null,
        private: Boolean(body.private),
      }
    : linked
      ? {
          name: body.name,
          preset: "linked",
          linked: true,
          link_module: body.link_module || null,
          link_tab: body.link_tab || null,
          private: Boolean(body.private),
        }
      : {
          name: body.name,
          preset: "custom",
          fields: body.fields || [],
          custom_fields: body.custom_fields,
          limited: Boolean(body.limited),
          collection_total: body.limited ? body.collection_total ?? null : null,
          meta: body.limited ? body.meta ?? null : null,
          pdf_enabled: Boolean(body.limited && body.pdf_enabled),
          allow_missing_item_conflicts: Boolean(
            body.allow_missing_item_conflicts
          ),
          private: Boolean(body.private),
        };
  let saved = await request<HobbyCollection>(`${API}/hobbies/collections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (cover) {
    saved = await uploadHobbyCollectionArt(saved.id, cover, "cover");
  }
  if (body.markIcon) {
    saved = await uploadHobbyCollectionArt(saved.id, body.markIcon, "icon");
  }
  if (body.logo) {
    saved = await uploadHobbyCollectionArt(saved.id, body.logo, "logo");
  }
  if (body.landscape) {
    saved = await uploadHobbyCollectionArt(
      saved.id,
      body.landscape,
      "landscape"
    );
  }
  if (body.banner) {
    saved = await uploadHobbyCollectionArt(saved.id, body.banner, "banner");
  }
  if (body.portrait) {
    saved = await uploadHobbyCollectionArt(saved.id, body.portrait, "portrait");
  }
  if (body.visualizer) {
    saved = await uploadHobbyCollectionArt(
      saved.id,
      body.visualizer,
      "visualizer"
    );
  }
  if (body.canvas) {
    saved = await uploadHobbyCollectionArt(saved.id, body.canvas, "canvas");
  }
  return saved;
}

export async function fetchHobbyLinkTargets() {
  return request<{ modules: HobbyLinkTargetModule[] }>(
    `${API}/hobbies/link-targets`
  );
}

export async function fetchHobbyFolderArt(name: string) {
  const qs = new URLSearchParams({ name });
  return request<HobbyFolderArt>(`${API}/hobbies/folder-art?${qs}`);
}

export async function uploadHobbyFolderArt(
  name: string,
  file: File,
  kind: HobbyArtKind = "cover"
) {
  const fd = new FormData();
  fd.append("file", file);
  const q = new URLSearchParams({ name, kind });
  return request<HobbyFolderArt>(`${API}/hobbies/folder-art?${q}`, {
    method: "POST",
    body: fd,
  });
}

export async function fetchHobbyFranchiseOptions() {
  return request<{ options: string[] }>(`${API}/hobbies/franchise-options`);
}

export async function fetchHobbyThemes() {
  return request<{ themes: { theme: string; item_count: number }[] }>(
    `${API}/hobbies/themes`
  );
}

export async function fetchHobbyThemeItems(theme: string) {
  const qs = new URLSearchParams({ theme });
  return request<{ theme: string; items: HobbyItem[] }>(
    `${API}/hobbies/themes/items?${qs}`
  );
}

export async function fetchHobbyCollections() {
  return request<{
    collections: HobbyCollection[];
    hidden_private_presets?: string[];
  }>(`${API}/hobbies/collections`);
}

export async function fetchMediaCollections(opts?: {
  module?: string;
  onlyWithItems?: boolean;
}) {
  const q = new URLSearchParams();
  if (opts?.module) q.set("module", opts.module);
  if (opts?.onlyWithItems) q.set("only_with_items", "true");
  const suffix = q.toString() ? `?${q}` : "";
  return request<{ collections: HobbyCollection[] }>(
    `${API}/hobbies/media-collections${suffix}`
  );
}

export async function fetchMediaFranchiseSubjects(module: string) {
  const q = new URLSearchParams({ module });
  return request<{
    module: string;
    subjects: Array<{
      id: string;
      label: string;
      item_count: number;
      collections: string[];
    }>;
  }>(`${API}/hobbies/media-franchise-subjects?${q}`);
}

export async function fetchMediaFranchiseItems(
  module: string,
  franchise: string
) {
  const q = new URLSearchParams({ module, franchise });
  return request<{
    module: string;
    franchise: string;
    items: Array<{
      id: string;
      title?: string | null;
      subtitle?: string | null;
      year?: string | null;
      signed?: boolean;
      collection_id?: number;
      collection_name?: string;
      view_kind?: string;
      media_backend?: string;
      artist?: string;
      band_id?: number | null;
      release_id?: string | null;
      cover_url?: string | null;
    }>;
  }>(`${API}/hobbies/media-franchise-items?${q}`);
}

export async function createHobbyCollection(body: {
  name: string;
  preset: string;
}) {
  return request<HobbyCollection>(`${API}/hobbies/collections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Open-or-create the one collection for a preset (name = preset label). */
export async function ensureHobbyCollection(preset: string) {
  return request<HobbyCollection>(`${API}/hobbies/collections/ensure`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preset }),
  });
}

export async function updateHobbyCollection(
  id: number,
  body: {
    name?: string;
    clear_icon?: boolean;
    private?: boolean;
    fields?: string[];
    custom_fields?: HobbyCustomFieldDef[];
    set_fields?: boolean;
    limited?: boolean;
    collection_total?: number | null;
    set_collection_total?: boolean;
    meta?: HobbyCollectionMeta | null;
    set_meta?: boolean;
    pdf_enabled?: boolean;
    allow_missing_item_conflicts?: boolean;
  }
) {
  return request<HobbyCollection>(`${API}/hobbies/collections/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteHobbyCollection(id: number) {
  return request<{ ok: boolean }>(`${API}/hobbies/collections/${id}`, {
    method: "DELETE",
  });
}

export async function uploadHobbyCollectionIcon(id: number, file: File) {
  return uploadHobbyCollectionArt(id, file, "cover");
}

export async function uploadHobbyCollectionArt(
  id: number,
  file: File,
  kind: HobbyArtKind = "cover"
) {
  const fd = new FormData();
  fd.append("file", file);
  const q = new URLSearchParams({ kind });
  return request<HobbyCollection>(
    `${API}/hobbies/collections/${id}/art?${q}`,
    {
      method: "POST",
      body: fd,
    }
  );
}

export async function fetchHobbyItems(
  collectionId: number,
  params: Record<string, string | undefined> = {}
) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) q.set(k, v);
  }
  const qs = q.toString();
  return request<{ items: HobbyItem[] }>(
    `${API}/hobbies/collections/${collectionId}/items${qs ? `?${qs}` : ""}`
  );
}

export async function createHobbyItem(
  collectionId: number,
  body: Record<string, unknown>
) {
  return request<HobbyItem>(
    `${API}/hobbies/collections/${collectionId}/items`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function updateHobbyItem(
  collectionId: number,
  itemId: number,
  body: Record<string, unknown>
) {
  return request<HobbyItem>(
    `${API}/hobbies/collections/${collectionId}/items/${itemId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function adjustHobbyItemQuantity(
  collectionId: number,
  itemId: number,
  body: { delta?: number; quantity?: number }
) {
  return request<HobbyItem>(
    `${API}/hobbies/collections/${collectionId}/items/${itemId}/quantity`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function deleteHobbyItem(
  collectionId: number,
  itemId: number,
  opts?: { restore_missing?: boolean }
) {
  const qs = opts?.restore_missing ? "?restore_missing=true" : "";
  return request<{
    ok: boolean;
    id?: number;
    title?: string | null;
    limited?: boolean;
    restored_missing?: boolean;
  }>(`${API}/hobbies/collections/${collectionId}/items/${itemId}${qs}`, {
    method: "DELETE",
  });
}

export async function deleteHobbyItemsBatch(
  collectionId: number,
  ids: number[],
  opts?: { restore_missing?: boolean }
) {
  const qs = opts?.restore_missing ? "?restore_missing=true" : "";
  return request<{ ok: boolean; deleted: number }>(
    `${API}/hobbies/collections/${collectionId}/items/delete-batch${qs}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }
  );
}

export async function uploadHobbyItemImage(
  collectionId: number,
  itemId: number,
  file: File
) {
  const fd = new FormData();
  fd.append("file", file);
  return request<HobbyItem>(
    `${API}/hobbies/collections/${collectionId}/items/${itemId}/image`,
    { method: "POST", body: fd }
  );
}

export async function fetchHobbyFieldOptions(
  collectionId: number,
  field: string
) {
  return request<{ options: string[] }>(
    `${API}/hobbies/collections/${collectionId}/options/${field}`
  );
}

export async function addHobbyFieldOption(
  collectionId: number,
  field: string,
  value: string
) {
  return request<{ options: string[] }>(
    `${API}/hobbies/collections/${collectionId}/options/${field}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value }),
    }
  );
}

export async function exportHobbyXlsx(collectionId: number): Promise<Blob> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(
    `${API}/hobbies/collections/${collectionId}/export.xlsx`,
    { headers }
  );
  await throwIfNotOk(res);
  return res.blob();
}

export async function downloadHobbyTemplateXlsx(): Promise<Blob> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(`${API}/hobbies/template.xlsx`, { headers });
  await throwIfNotOk(res);
  return res.blob();
}

export async function previewHobbyImport(collectionId: number, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(
    `${API}/hobbies/collections/${collectionId}/import/preview`,
    { method: "POST", headers, body: fd }
  );
  await throwIfNotOk(res);
  return res.json() as Promise<{
    ok: boolean;
    rows: Record<string, unknown>[];
    count?: number;
    error?: string;
  }>;
}

export async function commitHobbyImport(
  collectionId: number,
  rows: Record<string, unknown>[]
) {
  return request<{ ok: boolean; created: number; updated: number; total: number }>(
    `${API}/hobbies/collections/${collectionId}/import/commit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    }
  );
}

/* ---- Games ---- */

export async function fetchGamesCatalog(params?: {
  letter?: string;
  search?: string;
  page?: number;
  page_size?: number;
}) {
  const q = new URLSearchParams();
  if (params?.letter) q.set("letter", params.letter);
  if (params?.search) q.set("search", params.search);
  if (params?.page) q.set("page", String(params.page));
  if (params?.page_size) q.set("page_size", String(params.page_size));
  const qs = q.toString();
  return request<{
    franchises: import("./types").SeriesFranchiseCard[];
    games?: import("./types").MoviesFilmCard[];
    films?: import("./types").MoviesFilmCard[];
    platforms?: import("./types").SeriesFranchiseCard[];
    scanned_at: string | null;
    letters?: string[];
    total?: number;
  }>(`${API}/games/catalog${qs ? `?${qs}` : ""}`);
}

export async function fetchGamesDashboard(recentIds: string[] = []) {
  const q = recentIds.length
    ? `?recent=${encodeURIComponent(recentIds.join(","))}`
    : "";
  return request<
    import("./types").SeriesDashboard & {
      platforms?: import("./types").SeriesFranchiseCard[];
      recent_games?: import("./types").MoviesFilmCard[];
      top_games?: import("./types").MoviesFilmCard[];
      top_franchises?: import("./types").SeriesFranchiseCard[];
      franchise_count?: number;
      game_count?: number;
      platform_count?: number;
    }
  >(`${API}/games/dashboard${q}`);
}

export async function fetchGamesFilterOptions() {
  return request<SeriesFilterOptions>(`${API}/games/filters/options`);
}

export async function resolveGamesPath(path: string) {
  return request<{
    franchise_id: string;
    game_id: string | null;
    platform?: string;
    letter?: string;
    path?: string;
    name?: string;
    game_title?: string | null;
  }>(`${API}/games/resolve?path=${encodeURIComponent(path)}`);
}

export async function fetchGamesFranchiseOverview(
  workId: string,
  orientation: "portrait" | "landscape" = "portrait"
) {
  return request<import("./types").SeriesOverview>(
    `${API}/games/franchises/${encodeURIComponent(workId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function fetchGamesFranchise(workId: string) {
  return request<import("./types").MoviesWorkDetail>(
    `${API}/games/franchises/${encodeURIComponent(workId)}`
  );
}

export async function fetchGamesFranchiseMedia(workId: string, kind: string) {
  return request<{ items: Array<Record<string, unknown>> }>(
    `${API}/games/franchises/${encodeURIComponent(workId)}/media/${encodeURIComponent(kind)}`
  );
}

export async function fetchGamesGame(gameId: string) {
  return request<import("./types").MoviesFilmCard & Record<string, unknown>>(
    `${API}/games/games/${encodeURIComponent(gameId)}`
  );
}

export async function fetchGamesGameOverview(
  gameId: string,
  orientation: "portrait" | "landscape" = "portrait"
) {
  return request<import("./types").SeriesOverview & Record<string, unknown>>(
    `${API}/games/games/${encodeURIComponent(gameId)}/overview?orientation=${encodeURIComponent(orientation)}`
  );
}

export async function launchGame(gameId: string) {
  return request<{
    ok: boolean;
    path?: string;
    open_mode?: string;
    url?: string;
    platform?: string;
    rom_bytes?: number | null;
    rom_filename?: string | null;
  }>(`${API}/games/games/${encodeURIComponent(gameId)}/launch`, {
    method: "POST",
  });
}

/** Auth'd ROM download for mobile RetroArch / Files handoff. */
export async function downloadGameRom(
  gameId: string
): Promise<{ blob: Blob; filename: string }> {
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  const res = await fetch(
    `${API}/games/games/${encodeURIComponent(gameId)}/rom`,
    { headers }
  );
  await throwIfNotOk(res);
  const blob = await res.blob();
  let filename = "game.rom";
  const cd = res.headers.get("Content-Disposition") || "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  if (star?.[1]) {
    try {
      filename = decodeURIComponent(star[1]);
    } catch {
      filename = star[1];
    }
  } else if (plain?.[1]) {
    filename = plain[1];
  }
  return { blob, filename };
}

export async function fetchGamesFranchiseAudio(workId: string) {
  return request<{
    releases: Array<Record<string, unknown>>;
    categories?: string[];
  }>(`${API}/games/franchises/${encodeURIComponent(workId)}/media/audio`);
}

export async function fetchGamesGameAudio(gameId: string) {
  return request<{
    releases: Array<Record<string, unknown>>;
    categories?: string[];
  }>(`${API}/games/games/${encodeURIComponent(gameId)}/media/audio`);
}

export async function fetchGamesGamePlayerTracks(gameId: string) {
  return request<{
    tracks: Array<{
      id: string;
      title: string;
      play_url: string;
      cover_url?: string | null;
      artist?: string | null;
    }>;
    count: number;
  }>(`${API}/games/games/${encodeURIComponent(gameId)}/player-tracks`);
}

export async function addGamesGameCastMember(
  gameId: string,
  body: {
    kind?: string;
    bucket?: string;
    name: string;
    character?: string;
    photo_url?: string;
    character_photo_url?: string;
    roles?: string[];
    language?: string;
    actors?: { name: string; photo_url?: string | null }[];
  }
) {
  return request<SeriesCastMember>(
    `${API}/games/games/${encodeURIComponent(gameId)}/cast`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function patchGamesGameCastMember(
  gameId: string,
  memberId: string | number,
  body: {
    kind?: string;
    bucket?: string;
    name?: string;
    character?: string;
    photo_url?: string | null;
    actor_photo_url?: string | null;
    actors?: (string | { name: string; photo_url?: string | null })[];
    roles?: string[];
    language?: string;
    delete?: boolean;
  }
) {
  return request<SeriesCastMember | { ok: boolean; deleted?: boolean }>(
    `${API}/games/games/${encodeURIComponent(gameId)}/cast/${encodeURIComponent(String(memberId))}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

export async function refreshGamesFranchiseMetadata(workId: string) {
  return request<{ ok: boolean; about?: Record<string, unknown>; error?: string }>(
    `${API}/games/franchises/${encodeURIComponent(workId)}/refresh-metadata`,
    { method: "POST" }
  );
}

export async function refreshGamesGameMetadata(gameId: string) {
  return request<{ ok: boolean; about?: Record<string, unknown>; error?: string }>(
    `${API}/games/games/${encodeURIComponent(gameId)}/refresh-metadata`,
    { method: "POST" }
  );
}

export async function fetchGamesRomPlatforms() {
  return request<{ platforms: { name: string; exists: boolean }[] }>(
    `${API}/games/roms/platforms`
  );
}

export type GamesRomScanItem = {
  key: string;
  title: string;
  franchise: string | null;
  standalone: boolean;
  letter: string;
  dest_rel: string;
  conflict: boolean;
  action: string;
  files: { name: string; stem: string; ext: string; size: number }[];
};

export async function scanGamesPlatformRoms(platform: string) {
  return request<{
    platform: string;
    count: number;
    file_count: number;
    truncated: boolean;
    max_batch: number;
    items: GamesRomScanItem[];
  }>(`${API}/games/roms/scan`, {
    method: "POST",
    body: JSON.stringify({ platform }),
  });
}

export async function organizeGamesPlatformRoms(
  platform: string,
  opts?: { keys?: string[]; enrich?: boolean }
) {
  return request<{
    platform: string;
    organized_count: number;
    skipped_count: number;
    organized: Array<Record<string, unknown>>;
    skipped: Array<Record<string, unknown>>;
    errors: string[];
    enrich?: {
      enriched_count: number;
      skipped_count: number;
      enriched: Array<Record<string, unknown>>;
      skipped: Array<Record<string, unknown>>;
    } | null;
  }>(`${API}/games/roms/organize`, {
    method: "POST",
    body: JSON.stringify({
      platform,
      keys: opts?.keys,
      enrich: opts?.enrich ?? true,
    }),
  });
}

/* ---- FileStack ---- */

export type FilesNestedFolder = {
  id: string;
  name: string;
  label: string;
  file_count: number;
};

export type FilesTab = {
  id: string;
  name: string;
  label: string;
  file_count: number;
  nested_folders: FilesNestedFolder[];
};

export type FilesItem = {
  /** Relative path under Files/ (also used by rename/move/delete APIs). */
  id: string;
  name: string;
  ext: string;
  nested_folder: string | null;
  url: string;
  open_url: string;
  previewable: boolean;
  size: number;
};

export async function fetchFilesTabs() {
  return request<{ tabs: FilesTab[] }>(`${API}/files/tabs`);
}

export async function fetchFilesTabFiles(tab: string) {
  return request<{
    tab: string;
    files: FilesItem[];
    nested_folders: FilesNestedFolder[];
  }>(`${API}/files/tabs/${encodeURIComponent(tab)}/files`);
}

export async function createFilesTab(name: string) {
  return request<FilesTab>(`${API}/files/tabs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export async function renameFilesTab(tab: string, name: string) {
  return request<FilesTab>(`${API}/files/tabs/${encodeURIComponent(tab)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export async function deleteFilesTab(tab: string) {
  return request<{ ok: boolean }>(
    `${API}/files/tabs/${encodeURIComponent(tab)}`,
    { method: "DELETE" }
  );
}

export async function createFilesFolder(tab: string, name: string) {
  return request<FilesNestedFolder>(`${API}/files/folders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tab, name }),
  });
}

export async function renameFilesFolder(
  tab: string,
  folder: string,
  name: string
) {
  return request<FilesNestedFolder>(`${API}/files/folders`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tab, folder, name }),
  });
}

export async function deleteFilesFolder(tab: string, folder: string) {
  return request<{ ok: boolean }>(`${API}/files/folders/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tab, folder }),
  });
}

export async function renameFilesFile(path: string, name: string) {
  return request<FilesItem>(`${API}/files/rename`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, name }),
  });
}

export async function moveFilesFiles(
  paths: string[],
  tab: string,
  folder?: string | null
) {
  return request<{ files: FilesItem[] }>(`${API}/files/move`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paths, tab, folder: folder || null }),
  });
}

export async function copyFilesFiles(
  paths: string[],
  tab: string,
  folder?: string | null
) {
  return request<{ files: FilesItem[] }>(`${API}/files/copy`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paths, tab, folder: folder || null }),
  });
}

export async function deleteFilesFiles(paths: string[]) {
  return request<{ ok: boolean; deleted: number }>(`${API}/files/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paths }),
  });
}

export async function uploadFilesFiles(
  tab: string,
  files: File[],
  folder?: string | null
) {
  if (!files.length) {
    throw new Error("No files selected");
  }
  const form = new FormData();
  form.append("tab", tab);
  if (folder) form.append("folder", folder);
  for (const file of files) {
    form.append("files", file, file.name);
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    LONG_RUNNING_TIMEOUT_MS
  );
  const headers = new Headers();
  for (const [k, v] of Object.entries(authHeaders())) {
    headers.set(k, v);
  }
  let res: Response;
  try {
    res = await fetch(`${API}/files/upload`, {
      method: "POST",
      headers,
      body: form,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
  await throwIfNotOk(res);
  return res.json() as Promise<{ files: FilesItem[]; count: number }>;
}
