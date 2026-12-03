import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  fetchCollectionStatus,
  fetchTrackLyrics,
  fetchTrackVersions,
} from "../../../api";
import CollectionModal from "../CollectionModal";
import { IconCollection, IconCollectionAdded } from "../../MenuIcons";
import { prefetchReleaseTrackCredits } from "../../../releaseTrackCreditsCache";
import {
  clearReleaseTracklistCache as clearTracklistCache,
  getCachedReleaseTracklist,
  prefetchReleaseTracklist as prefetchTracklist,
} from "../../../releaseTracklistCache";
import { formatTrackDate } from "../../../formatDate";
import {
  clearReleasePlayerActionActive,
  consumeReleasePlayerAction,
  getActiveReleasePlayerAction,
  matchReleasePlayerAction,
  subscribeReleasePlayerAction,
  subscribeReleasePlayerActionActive,
} from "../../../releasePlayerActions";
import { invalidateWordCloud } from "../../../wordCloudInvalidation";
import type {
  ReleaseEdition,
  ReleaseTrackGroup,
  ReleaseTrackItem,
  ReleaseTracklist,
  ReleaseVersion,
  TrackVersionItem,
} from "../../../types";
import BillboardText from "../../BillboardText";
import MsDisclosure from "../../MsDisclosure";
import { IconVideo } from "../../MenuIcons";
import TrackYoutubeButton, { trackYoutubeVideos } from "../TrackYoutubeButton";
import {
  ReleaseTrackTitle,
  splitTrackTitleDisplay,
} from "./releaseTrackTitle";
import PlaylistBoot from "../../PlaylistBoot";
import ReleaseAddToPlaylistModal from "./ReleaseAddToPlaylistModal";
import ReleaseInlineLyrics from "./ReleaseInlineLyrics";
import ReleaseLyricsEditModal from "./ReleaseLyricsEditModal";
import LyricsStatusBadge from "./LyricsStatusBadge";
import { ChevronIcon, parseTrackPanelMeta, trackDisplayTitle, trackMainTitle } from "./releaseTrackPanelMeta";
import { TrackActionEditIcon, TrackActionRetryIcon } from "./releaseTrackActionIcons";
import TrackRowMoreMenu from "../TrackRowMoreMenu";
import type { GlobalMusicTrack } from "../../../globalMusicPlayer";

function openVideoTrack(track: ReleaseTrackItem) {
  const url =
    track.open_url ||
    (track.play_path
      ? `/api/media/file?path=${encodeURIComponent(track.play_path)}`
      : null);
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}

function LivePerformanceTitle({
  track,
  billboard = false,
}: {
  track: ReleaseTrackItem;
  billboard?: boolean;
}) {
  const dateLabel =
    track.source_display_date?.trim() ||
    formatTrackDate(track.source_date_iso) ||
    null;
  return (
    <>
      <span className={`release-tracklist__title${billboard ? " billboard-text" : ""}`}>
        {trackMainTitle(track.title)}
        <span className="release-tracklist__title-suffix">(Live performance)</span>
        {dateLabel ? (
          <span className="release-tracklist__live-perf-date"> · {dateLabel}</span>
        ) : null}
      </span>
      <span className="release-tracklist__video-badge" title="Live performance video">
        <IconVideo />
      </span>
    </>
  );
}

export {
  clearReleaseTracklistCache,
  prefetchReleaseTracklist,
} from "../../../releaseTracklistCache";

const FROM_LIST_KINDS = new Set([
  "bonus",
  "bside",
  "demos",
  "remixes",
  "acoustic",
  "live",
]);

function isFromListEdition(kind?: string | null): boolean {
  return Boolean(kind && FROM_LIST_KINDS.has(kind));
}

/** B-sides sources are always singles; Bonus sources are a single or an EP. */
function fromSourceIsSingle(
  kind: string | null | undefined,
  track: { source_is_single?: boolean | null }
): boolean {
  if (kind === "bside") return true;
  if (kind === "bonus") return Boolean(track.source_is_single);
  return false;
}

export type ReleasePlaybackArt = {
  cover_url?: string | null;
  cover_back_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  visualizer_url?: string | null;
  cover_landscape_url?: string | null;
  cover_portrait_url?: string | null;
  cover_banner_url?: string | null;
  photo_landscape_url?: string | null;
  photo_portrait_url?: string | null;
  icon_url?: string | null;
  disc_url?: string | null;
  logo_url?: string | null;
  group_kind?: string | null;
  background_layers?: string[];
  is_single?: boolean | null;
};

export type ReleaseMobileTrackView = "player" | "tracks";
export type ReleaseRightView = "tracks" | "lyrics" | "versions";

export type ReleaseTracklistHandle = {
  openLyrics: (track: ReleaseTrackItem) => void;
  openVersions: (track: ReleaseTrackItem) => void;
  openPlus: (track: ReleaseTrackItem) => void;
  adjacentTracks: (path: string) => {
    prev: ReleaseTrackItem | null;
    next: ReleaseTrackItem | null;
  };
  allTracks: () => ReleaseTrackItem[];
  findTrackContext: (path: string) => {
    track: ReleaseTrackItem;
    edition: ReleaseEdition;
    group: ReleaseTrackGroup;
    art: ReleasePlaybackArt;
    editionIndex: number;
  } | null;
};

function globalTrackFromReleaseItem(
  track: ReleaseTrackItem,
  meta: {
    artistName: string;
    bandId: number;
    releaseId: string;
    releaseTitle: string;
    releaseDate?: string | null;
    coverUrl?: string | null;
  }
): GlobalMusicTrack {
  return {
    id: track.play_path,
    path: track.play_path,
    title: track.title || "Track",
    artist: meta.artistName,
    artistId: track.navigate_band_id ?? meta.bandId,
    releaseId: track.navigate_release_id ?? meta.releaseId,
    releaseTitle: track.source_album_title ?? meta.releaseTitle,
    releaseDate: track.source_date_iso ?? meta.releaseDate ?? null,
    coverUrl: track.cover_url ?? meta.coverUrl ?? null,
  };
}

function stripBracketSuffix(text: string): string {
  return text.replace(/\s*\[[^\]]+\]\s*/g, " ").replace(/\s+/g, " ").trim();
}

function isStandardEdition(label: string): boolean {
  const low = label.toLowerCase().trim();
  return low === "standard edition" || low === "standard";
}

/** Strip folder date prefix from labels like "1997.11.03. Standard Edition". */
function labelDisplayParts(
  label: string,
  dateIso?: string | null,
  displayDate?: string | null
): {
  title: string;
  dateLabel: string | null;
} {
  const dateLabel =
    displayDate?.trim() || formatTrackDate(dateIso) || null;
  const m = label.trim().match(/^\d{4}(?:\.\d{1,2}){0,2}\.\s*(.+)$/);
  const title = (m?.[1] || label).trim() || label;
  return { title, dateLabel };
}

/** Strip folder date prefix from edition labels like "1997.11.03. Standard Edition". */
function editionDisplayParts(edition: ReleaseEdition): {
  title: string;
  dateLabel: string | null;
} {
  if (isFromListEdition(edition.kind)) {
    return { title: edition.label || "Related", dateLabel: null };
  }
  return labelDisplayParts(
    edition.label,
    edition.date_iso,
    edition.display_date
  );
}

function editionTrackCount(
  edition: ReleaseEdition,
  activeVersionIds: Record<string, string>
): number {
  return editionVisibleGroups(edition, activeVersionIds).reduce(
    (n, group) => n + (group.tracks?.length ?? 0),
    0
  );
}

function formatTrackCountLabel(count: number): string {
  return count === 1 ? "1 track" : `${count} tracks`;
}

function fromSourceFromTrack(
  track: ReleaseTrackItem,
  bandId: number,
  isSingle: boolean
): {
  album_title: string;
  navigate_release_id: string;
  navigate_band_id?: number;
  date_iso?: string | null;
  display_date?: string | null;
  is_single?: boolean;
} | null {
  const navId = track.navigate_release_id?.trim();
  const title =
    track.source_album_title?.trim() ||
    track.from_label?.trim() ||
    "";
  if (!title || !navId) return null;
  return {
    album_title: title,
    navigate_release_id: navId,
    navigate_band_id: track.navigate_band_id ?? bandId,
    date_iso: track.source_date_iso ?? null,
    display_date: track.source_display_date ?? null,
    is_single: isSingle,
  };
}

function editionHasFormatVersions(edition: ReleaseEdition): boolean {
  return (edition.versions?.length ?? 0) >= 2;
}

function namedEditionTitle(title: string): boolean {
  return /\b(edition|remaster|deluxe|standard|limited|expanded|anniversary)\b/i.test(
    title
  );
}

function activeVersionForEdition(
  edition: ReleaseEdition,
  activeVersionIds: Record<string, string>
): ReleaseVersion | null {
  const versions = edition.versions;
  if (!versions || versions.length < 2) return null;
  const id = activeVersionIds[edition.id];
  return versions.find((v) => v.id === id) ?? versions[0] ?? null;
}

function editionVisibleGroups(
  edition: ReleaseEdition,
  activeVersionIds: Record<string, string>
): ReleaseTrackGroup[] {
  const ver = activeVersionForEdition(edition, activeVersionIds);
  return ver ? ver.groups : edition.groups;
}

function sourceAlbumDisplayTitle(title: string): string {
  const trimmed = title.trim();
  const sep = trimmed.lastIndexOf(": ");
  if (sep < 0) return trimmed;
  const edition = trimmed.slice(sep + 2).trim();
  if (isStandardEdition(edition)) return trimmed.slice(0, sep).trim();
  return trimmed;
}

function TrackExclusiveBadge() {
  return (
    <span
      className="release-tracklist__badge release-tracklist__badge--exclusive"
      title="Previously unreleased on this release"
      aria-label="Previously unreleased on this release"
    >
      <span className="release-tracklist__badge-label release-tracklist__badge-label--full">
        Exclusive
      </span>
      <span className="release-tracklist__badge-label release-tracklist__badge-label--short">
        New
      </span>
    </span>
  );
}

function linkSourceFromTrack(
  track: ReleaseTrackItem | null | undefined
): {
  album_title: string;
  navigate_release_id: string;
  navigate_band_id?: number;
  date_iso?: string | null;
  display_date?: string | null;
} | null {
  if (!track?.is_link) return null;
  const title = sourceAlbumDisplayTitle(track.source_album_title?.trim() ?? "");
  const navId = track.navigate_release_id?.trim();
  if (!title || !navId) return null;
  return {
    album_title: title,
    navigate_release_id: navId,
    navigate_band_id: track.navigate_band_id ?? undefined,
    date_iso: track.source_date_iso ?? null,
    display_date: track.source_display_date ?? null,
  };
}

function versionSourceFromItem(
  version: TrackVersionItem,
  releaseId: string,
  releaseNavigateId: string | null | undefined,
  anchorPath?: string | null
): {
  album_title: string;
  navigate_release_id: string;
  navigate_band_id?: number;
  date_iso?: string | null;
  display_date?: string | null;
} | null {
  // Some parameters are used for navigation/context in the full app flow,
  // but they are not needed for the current URL-building logic here.
  void releaseId;
  void releaseNavigateId;
  if (anchorPath && version.play_path === anchorPath) return null;
  const navId = version.navigate_release_id?.trim();
  if (!navId) return null;

  const editionTitle = stripBracketSuffix(version.edition_title?.trim() ?? "");
  const releaseTitle = stripBracketSuffix(version.album_title?.trim() ?? "");
  const showEdition =
    Boolean(editionTitle) &&
    editionTitle.toLowerCase() !== releaseTitle.toLowerCase() &&
    !isStandardEdition(editionTitle);
  const label = showEdition
    ? releaseTitle
      ? `${releaseTitle}: ${editionTitle}`
      : editionTitle
    : releaseTitle || null;
  if (!label) return null;
  return {
    album_title: label,
    navigate_release_id: navId,
    navigate_band_id: version.navigate_band_id ?? undefined,
    date_iso: version.date_iso,
    display_date: version.display_date ?? null,
  };
}

type Props = {
  bandId: number;
  releaseId: string;
  releaseNavigateId?: string | null;
  artistName: string;
  releaseTitle: string;
  /** Folder / original release date for player cover tooltip. */
  releaseDate?: string | null;
  stacked: boolean;
  compactLyricsHead?: boolean;
  playingPath: string | null;
  playbackProgress?: number;
  mobileView: ReleaseMobileTrackView;
  onMobileViewChange: (view: ReleaseMobileTrackView) => void;
  onPlay: (
    path: string,
    title: string,
    art?: ReleasePlaybackArt,
    editionLabel?: string | null,
    queueOverride?: GlobalMusicTrack[] | null
  ) => void;
  onActiveTrackChange?: (track: ReleaseTrackItem | null) => void;
  onPanelActionsChange?: (state: {
    track: ReleaseTrackItem | null;
    showLyrics: boolean;
    showVersions: boolean;
    panelDateIso?: string | null;
    versionSource?: {
      album_title: string;
      navigate_release_id: string;
      navigate_band_id?: number;
      date_iso?: string | null;
      display_date?: string | null;
      is_single?: boolean;
    } | null;
  }) => void;
  onResumeTrack?: (path: string) => void;
  onRightViewChange?: (view: ReleaseRightView) => void;
  mobileBackdropUrl?: string | null;
  reloadKey?: number;
  isAdmin?: boolean;
  onOpenLyricsSet?: () => void;
  onPausePlayback?: () => void;
  onOpenRelease?: (bandId: number, releaseId: string) => void;
};

function trackArt(
  track: ReleaseTrackItem,
  edition: ReleaseEdition,
  groupDisc?: string | null
): ReleasePlaybackArt {
  const trackLayers = track.background_layers;
  // Linked single Cover - Front or Cover - {title} still — do not ??-fallback
  // onto edition Cover - Animation / Cover - Canvas (null means suppressed).
  const trackHasOwnCover = Boolean(
    track.cover_url && track.cover_url !== edition.cover_url
  );
  const coverAnimationUrl = trackHasOwnCover
    ? (track.cover_animation_url ?? null)
    : (track.cover_animation_url ?? edition.cover_animation_url ?? null);
  const canvasUrl = trackHasOwnCover
    ? (track.canvas_url ?? null)
    : (track.canvas_url ?? edition.canvas_url ?? null);
  const hasTrackArt = Boolean(
    trackLayers?.length ||
      track.canvas_url ||
      track.cover_animation_url ||
      trackHasOwnCover
  );

  if (hasTrackArt) {
    return {
      cover_url: track.cover_url ?? edition.cover_url ?? null,
      cover_back_url: track.cover_back_url ?? edition.cover_back_url ?? null,
      cover_animation_url: coverAnimationUrl,
      canvas_url: canvasUrl,
      disc_url: track.disc_url ?? groupDisc ?? edition.disc_url ?? null,
      background_layers:
        trackLayers && trackLayers.length > 0 ? trackLayers : edition.background_layers,
    };
  }

  const useEditionArt =
    isFromListEdition(edition.kind) || edition.kind === "single";
  const cover = track.cover_url ?? edition.cover_url ?? null;
  const background_layers = useEditionArt
    ? track.cover_url
      ? [
          track.cover_url,
          ...(edition.background_layers ?? []).filter((url) => url !== track.cover_url),
        ]
      : edition.background_layers
    : edition.background_layers;
  return {
    cover_url: cover,
    cover_back_url: track.cover_back_url ?? edition.cover_back_url ?? null,
    cover_animation_url: coverAnimationUrl,
    canvas_url: canvasUrl,
    disc_url: track.disc_url ?? groupDisc ?? edition.disc_url ?? null,
    background_layers,
  };
}

function versionPlaybackArt(version: TrackVersionItem): ReleasePlaybackArt {
  return {
    cover_url: version.cover_url,
    cover_back_url: version.cover_back_url ?? null,
    cover_animation_url: version.cover_animation_url ?? null,
    canvas_url: version.canvas_url ?? null,
    disc_url: version.disc_url ?? null,
    background_layers: version.background_layers,
  };
}

function versionToTrackItem(version: TrackVersionItem): ReleaseTrackItem {
  return {
    id: version.play_path,
    number: 0,
    title: version.title,
    play_path: version.play_path,
    duration_sec: null,
    duration: version.duration ?? null,
    has_lrc: false,
    has_synced_lrc: false,
    is_link: false,
    cover_url: version.cover_url,
    cover_animation_url: version.cover_animation_url,
    canvas_url: version.canvas_url,
    disc_url: version.disc_url,
    background_layers: version.background_layers,
  };
}

function CollectionTracklistButton({
  folderPath,
  onOpen,
}: {
  folderPath: string;
  label?: "short" | "long";
  onOpen: (info: { folderPath: string; collectionId: number | null }) => void;
}) {
  const [inCollection, setInCollection] = useState(false);
  const [collectionId, setCollectionId] = useState<number | null>(null);

  const refresh = useCallback(() => {
    void fetchCollectionStatus({ folder_path: folderPath })
      .then((s) => {
        setInCollection(Boolean(s.in_collection));
        setCollectionId(s.collection_id ?? null);
      })
      .catch(() => {
        setInCollection(false);
        setCollectionId(null);
      });
  }, [folderPath]);

  useEffect(() => {
    refresh();
    const onChanged = () => refresh();
    window.addEventListener("collection-changed", onChanged);
    return () => window.removeEventListener("collection-changed", onChanged);
  }, [refresh]);

  const tip = inCollection ? "Edit in collection" : "Add to collection";

  return (
    <button
      type="button"
      className={`release-tracklist__collection-btn${
        inCollection ? " is-added" : ""
      }`}
      title={tip}
      aria-label={tip}
      onClick={(e) => {
        e.stopPropagation();
        onOpen({ folderPath, collectionId });
      }}
    >
      {inCollection ? (
        <IconCollectionAdded className="release-tracklist__collection-icon" />
      ) : (
        <IconCollection className="release-tracklist__collection-icon" />
      )}
    </button>
  );
}

const ReleaseTracklist = forwardRef<ReleaseTracklistHandle, Props>(function ReleaseTracklist(
  {
    bandId,
    releaseId,
    releaseNavigateId,
    artistName,
    releaseTitle,
    releaseDate = null,
    stacked,
    compactLyricsHead = false,
    playingPath,
    playbackProgress = 0,
    mobileView,
    onMobileViewChange,
    onPlay,
    onActiveTrackChange,
    onPanelActionsChange,
    onResumeTrack,
    onRightViewChange,
    mobileBackdropUrl,
    reloadKey = 0,
    isAdmin = false,
    onOpenLyricsSet,
    onPausePlayback,
    onOpenRelease,
  },
  ref
) {
  // These callbacks are optional depending on which outer panel is enabled.
  // They remain part of the prop contract, but may be unused in some views.
  void onMobileViewChange;
  void onResumeTrack;
  const onActiveTrackChangeRef = useRef(onActiveTrackChange);
  const onPanelActionsChangeRef = useRef(onPanelActionsChange);
  onActiveTrackChangeRef.current = onActiveTrackChange;
  onPanelActionsChangeRef.current = onPanelActionsChange;
  const [data, setData] = useState<ReleaseTracklist | null>(() =>
    getCachedReleaseTracklist(bandId, releaseId)
  );
  const [loading, setLoading] = useState(
    () => !getCachedReleaseTracklist(bandId, releaseId)
  );
  const [error, setError] = useState<string | null>(null);
  const [rightView, setRightView] = useState<ReleaseRightView>("tracks");
  const [lyricsTrack, setLyricsTrack] = useState<ReleaseTrackItem | null>(null);
  const [lyricsText, setLyricsText] = useState<string | null>(null);
  const [syncedLyrics, setSyncedLyrics] = useState<string | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [versionsTrack, setVersionsTrack] = useState<ReleaseTrackItem | null>(null);
  const [versions, setVersions] = useState<TrackVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [plusTrack, setPlusTrack] = useState<ReleaseTrackItem | null>(null);
  const durationCell = (track: ReleaseTrackItem, coverFallback?: string | null) => (
    <span className="release-tracklist__duration-wrap">
      {!track.is_video && track.play_path ? (
        <TrackRowMoreMenu
          track={globalTrackFromReleaseItem(track, {
            artistName,
            bandId,
            releaseId: releaseNavigateId || releaseId,
            releaseTitle,
            releaseDate,
            coverUrl: coverFallback ?? null,
          })}
          onAddToPlaylist={() => setPlusTrack(track)}
        />
      ) : null}
      {track.duration ? (
        <span className="release-tracklist__duration">{track.duration}</span>
      ) : (
        <span
          className="release-tracklist__duration release-tracklist__duration--empty"
          aria-hidden
        />
      )}
    </span>
  );
  const [lyricsEditOpen, setLyricsEditOpen] = useState(false);
  const [collectionModal, setCollectionModal] = useState<{
    folderPath: string;
    collectionId: number | null;
  } | null>(null);
  const [versionsReturnPath, setVersionsReturnPath] = useState<string | null>(null);
  const [playingVersionPath, setPlayingVersionPath] = useState<string | null>(null);
  const [activeVersionSource, setActiveVersionSource] = useState<{
    album_title: string;
    navigate_release_id: string;
  } | null>(null);
  const [expandedEditionId, setExpandedEditionId] = useState<string | null>(null);
  const [activeVersionIds, setActiveVersionIds] = useState<Record<string, string>>(
    {}
  );
  const lyricsRequestRef = useRef(0);

  const setView = useCallback(
    (view: ReleaseRightView) => {
      setRightView(view);
      onRightViewChange?.(view);
    },
    [onRightViewChange]
  );

  const load = useCallback(
    async (force = false) => {
      const cached = !force ? getCachedReleaseTracklist(bandId, releaseId) : null;
      if (cached) {
        setData(cached);
        // Do not force rightView → tracks: global-bar lyrics/versions open
        // races this prefetch and was getting wiped on every remount.
        setLoading(false);
        setError(null);
        prefetchTracklist(bandId, releaseId, { force: true })
          .then((fresh) => {
            setData(fresh);
          })
          .catch(() => {});
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const payload = await prefetchTracklist(bandId, releaseId, { force: true });
        setData(payload);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    },
    [bandId, releaseId]
  );

  useEffect(() => {
    if (reloadKey > 0) {
      clearTracklistCache(bandId, releaseId);
    }
    void load(reloadKey > 0);
  }, [load, reloadKey, bandId, releaseId]);

  useEffect(() => {
    if (!data) return;
    const titles = data.editions.flatMap((edition) =>
      edition.groups.flatMap((group) => group.tracks.map((track) => track.title))
    );
    prefetchReleaseTrackCredits(bandId, releaseId, titles);
  }, [data, bandId, releaseId]);

  const allTracksFlat = useMemo(() => {
    if (!data) return [] as ReleaseTrackItem[];
    return data.editions.flatMap((ed) =>
      editionVisibleGroups(ed, activeVersionIds).flatMap((g) => g.tracks)
    );
  }, [data, activeVersionIds]);

  /** All edition/version tracks — used to resolve the playing row even when another version tab is open. */
  const allTracksContexts = useMemo(() => {
    if (!data) return [] as Array<{
      track: ReleaseTrackItem;
      edition: ReleaseEdition;
      group: ReleaseTrackGroup;
      editionIndex: number;
      groupDisc?: string | null;
      groupDateIso?: string | null;
    }>;
    return data.editions.flatMap((ed, editionIndex) => {
      const versionGroups =
        ed.versions && ed.versions.length >= 2
          ? ed.versions.flatMap((v) => v.groups)
          : ed.groups;
      return versionGroups.flatMap((group) =>
        group.tracks.map((track) => ({
          track,
          edition: ed,
          group,
          editionIndex,
          groupDisc: group.disc_url,
          groupDateIso: group.date_iso ?? null,
        }))
      );
    });
  }, [data]);

  const trackContexts = useMemo(() => {
    if (!data) return [] as Array<{
      track: ReleaseTrackItem;
      edition: ReleaseEdition;
      group: ReleaseTrackGroup;
      editionIndex: number;
      groupDisc?: string | null;
      groupDateIso?: string | null;
    }>;
    return data.editions.flatMap((ed, editionIndex) =>
      editionVisibleGroups(ed, activeVersionIds).flatMap((group) =>
        group.tracks.map((track) => ({
          track,
          edition: ed,
          group,
          editionIndex,
          groupDisc: group.disc_url,
          groupDateIso: group.date_iso ?? null,
        }))
      )
    );
  }, [data, activeVersionIds]);

  const resolvePanelDateIso = useCallback(
    (path: string | null) => {
      if (!path) return null;
      const ctx =
        allTracksContexts.find((c) => c.track.play_path === path) ??
        trackContexts.find((c) => c.track.play_path === path);
      if (!ctx) return null;
      if (ctx.edition.date_iso) return ctx.edition.date_iso;
      if (ctx.groupDateIso) return ctx.groupDateIso;
      return null;
    },
    [allTracksContexts, trackContexts]
  );


  const shouldShowEditionHeader = (edition: ReleaseEdition) => {
    if (isFromListEdition(edition.kind)) return true;
    if (edition.unresolved || edition.is_link) return true;
    if (!data) return false;
    if (data.editions.length > 1) return true;
    // Single named edition with format versions still needs its header (tabs sit under it).
    if (editionHasFormatVersions(edition)) {
      return namedEditionTitle(editionDisplayParts(edition).title);
    }
    return false;
  };

  useEffect(() => {
    if (!data?.editions.length) {
      setActiveVersionIds({});
      return;
    }
    setActiveVersionIds((prev) => {
      const next: Record<string, string> = {};
      let changed = false;
      for (const ed of data.editions) {
        const versions = ed.versions;
        if (!versions || versions.length < 2) continue;
        const previous =
          prev[ed.id] && versions.some((v) => v.id === prev[ed.id])
            ? prev[ed.id]
            : null;
        const pick =
          previous ??
          versions.find((v) =>
            v.groups.some((g) => g.tracks.length > 0)
          )?.id ??
          versions[0]?.id;
        if (pick) {
          next[ed.id] = pick;
          if (prev[ed.id] !== pick) changed = true;
        }
      }
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (
        !changed &&
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => prev[k] === next[k])
      ) {
        return prev;
      }
      return next;
    });
  }, [data?.editions]);

  useEffect(() => {
    if (!data?.editions.length) {
      setExpandedEditionId(null);
      return;
    }
    const editionHasPath = (ed: ReleaseEdition, path: string) =>
      editionVisibleGroups(ed, activeVersionIds).some((g) =>
        g.tracks.some((t) => t.play_path === path)
      ) ||
      (ed.versions ?? []).some((v) =>
        v.groups.some((g) => g.tracks.some((t) => t.play_path === path))
      );

    // Follow the playing track across editions (next/prev / track end).
    // If the open edition already lists this path (shared Standard/Deluxe file),
    // stay there — do not jump back to the first matching section.
    if (playingPath) {
      setExpandedEditionId((prev) => {
        if (prev) {
          const current = data.editions.find((e) => e.id === prev);
          if (current && editionHasPath(current, playingPath)) return prev;
        }
        const match = data.editions.find((ed) =>
          editionHasPath(ed, playingPath)
        );
        return match?.id ?? prev ?? data.editions[0]?.id ?? null;
      });
      return;
    }
    setExpandedEditionId((prev) => {
      if (prev && data.editions.some((e) => e.id === prev)) return prev;
      return data.editions[0]?.id ?? null;
    });
  }, [data?.editions, playingPath, bandId, releaseId, activeVersionIds]);

  const toggleEdition = (id: string) => {
    setExpandedEditionId((prev) => (prev === id ? null : id));
  };

  const resolveTrackContext = useCallback(
    (path: string) => {
      const match =
        allTracksContexts.find((ctx) => ctx.track.play_path === path) ??
        trackContexts.find((ctx) => ctx.track.play_path === path);
      if (!match) return null;
      return {
        track: match.track,
        edition: match.edition,
        group: match.group,
        art: trackArt(match.track, match.edition, match.groupDisc),
        editionIndex: match.editionIndex,
      };
    },
    [allTracksContexts, trackContexts]
  );

  useEffect(() => {
    if (!onActiveTrackChangeRef.current) return;
    const current = resolveTrackContext(playingPath ?? "")?.track ?? null;
    onActiveTrackChangeRef.current(current);
  }, [playingPath, resolveTrackContext]);

  useEffect(() => {
    const onPanelActionsChange = onPanelActionsChangeRef.current;
    if (!onPanelActionsChange) return;

    const versionSourceForPath = (path: string | null) => {
      if (!path) return null;
      if (activeVersionSource && path === playingVersionPath) {
        return activeVersionSource;
      }
      const version = versions.find((v) => v.play_path === path);
      if (!version) return null;
      return versionSourceFromItem(
        version,
        releaseId,
        releaseNavigateId,
        versionsTrack?.play_path ?? null
      );
    };

    const idleTrack = (() => {
      if (!data?.editions.length) return null;
      const edition =
        data.editions.find((ed) => ed.id === expandedEditionId) ?? data.editions[0];
      return (
        editionVisibleGroups(edition, activeVersionIds)
          .flatMap((group) => group.tracks)
          .find((track) => track.play_path) ?? null
      );
    })();

    if (rightView === "lyrics") {
      const ctx = resolveTrackContext(playingPath ?? "");
      const fromTrack = lyricsTrack ?? ctx?.track ?? null;
      const fromSource =
        fromTrack && isFromListEdition(ctx?.edition.kind)
          ? fromSourceFromTrack(
              fromTrack,
              bandId,
              fromSourceIsSingle(ctx?.edition.kind, fromTrack)
            )
          : null;
      onPanelActionsChange({
        track: lyricsTrack ?? ctx?.track ?? idleTrack,
        showLyrics: false,
        showVersions: true,
        panelDateIso: fromSource?.date_iso ?? resolvePanelDateIso(playingPath ?? null),
        versionSource:
          fromSource ??
          linkSourceFromTrack(lyricsTrack ?? ctx?.track) ??
          versionSourceForPath(playingPath ?? null),
      });
      return;
    }

    if (rightView === "versions") {
      if (playingVersionPath) {
        const version = versions.find((v) => v.play_path === playingVersionPath);
        onPanelActionsChange({
          track: version ? versionToTrackItem(version) : versionsTrack,
          showLyrics: true,
          showVersions: false,
          panelDateIso: null,
          versionSource: versionSourceForPath(playingVersionPath),
        });
        return;
      }
      onPanelActionsChange({
        track: versionsTrack,
        showLyrics: true,
        showVersions: false,
        panelDateIso: null,
        versionSource: null,
      });
      return;
    }

    const current = resolveTrackContext(playingPath ?? "");
    const fromSource =
      current?.track && isFromListEdition(current.edition.kind)
        ? fromSourceFromTrack(
            current.track,
            bandId,
            fromSourceIsSingle(current.edition.kind, current.track)
          )
        : null;
    onPanelActionsChange({
      track: current?.track ?? idleTrack,
      showLyrics: true,
      showVersions: true,
      panelDateIso: fromSource?.date_iso ?? resolvePanelDateIso(playingPath ?? null),
      versionSource:
        fromSource ??
        linkSourceFromTrack(current?.track) ??
        versionSourceForPath(playingPath ?? null),
    });
  }, [
    playingPath,
    playingVersionPath,
    rightView,
    lyricsTrack,
    resolveTrackContext,
    resolvePanelDateIso,
    bandId,
    versions,
    versionsTrack,
    releaseId,
    releaseNavigateId,
    activeVersionSource,
    data,
    expandedEditionId,
    activeVersionIds,
  ]);

  const loadLyricsForTrack = useCallback(
    (track: ReleaseTrackItem, options?: { switchView?: boolean; retry?: boolean }) => {
      const requestId = ++lyricsRequestRef.current;
      setLyricsTrack(track);
      setLyricsText(null);
      setSyncedLyrics(null);
      if (options?.switchView !== false) {
        setView("lyrics");
      }

      setLyricsLoading(true);

      const applyResult = (res: {
        lyrics: string | null;
        synced_lyrics?: string | null;
      }) => {
        if (requestId !== lyricsRequestRef.current) return;
        setLyricsText(res.lyrics);
        setSyncedLyrics(res.synced_lyrics ?? null);
      };

      void (async () => {
        try {
          const lyricsTitle = trackMainTitle(track.title);
          let res = await fetchTrackLyrics(artistName, lyricsTitle, track.play_path, {
            bandId,
            releaseId,
          });
          if (!res.lyrics && !options?.retry) {
            await new Promise((resolve) => window.setTimeout(resolve, 700));
            if (requestId !== lyricsRequestRef.current) return;
            res = await fetchTrackLyrics(artistName, lyricsTitle, track.play_path, {
              bandId,
              releaseId,
            });
          }
          applyResult(res);
        } catch {
          if (requestId !== lyricsRequestRef.current) return;
        } finally {
          if (requestId !== lyricsRequestRef.current) return;
          setLyricsLoading(false);
        }
      })();
    },
    [artistName, bandId, releaseId, setView]
  );

  const openLyrics = useCallback(
    (track: ReleaseTrackItem) => {
      loadLyricsForTrack(track);
    },
    [loadLyricsForTrack]
  );

  useEffect(() => {
    if (rightView !== "lyrics" || !playingPath) return;
    const ctx = resolveTrackContext(playingPath);
    if (!ctx) return;
    if (lyricsTrack?.play_path === ctx.track.play_path) return;
    loadLyricsForTrack(ctx.track, { switchView: false });
  }, [playingPath, rightView, resolveTrackContext, lyricsTrack?.play_path, loadLyricsForTrack]);

  const playMainTrackByPath = useCallback(
    (path: string) => {
      const match = trackContexts.find((ctx) => ctx.track.play_path === path);
      if (!match) return;
      setPlayingVersionPath(null);
      setActiveVersionSource(null);
      const art = trackArt(match.track, match.edition, match.groupDisc);
      onPlay(match.track.play_path, match.track.title, art, match.edition.label);
    },
    [trackContexts, onPlay]
  );

  const openVersions = useCallback(
    (track: ReleaseTrackItem) => {
      setVersionsReturnPath(track.play_path);
      setPlayingVersionPath(null);
      setActiveVersionSource(null);
      setVersionsTrack(track);
      setVersions([]);
      setVersionsError(null);
      setView("versions");
      setVersionsLoading(true);
      void fetchTrackVersions(bandId, releaseId, track.title, track.play_path)
        .then((res) =>
          setVersions(
            [...res.versions].sort((a, b) =>
              (a.date_iso || "9999-12-31").localeCompare(b.date_iso || "9999-12-31")
            )
          )
        )
        .catch((e) => {
          setVersionsError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => setVersionsLoading(false));
    },
    [bandId, releaseId, setView]
  );

  const handleBack = useCallback(() => {
    if (rightView === "versions") {
      const returnPath = versionsReturnPath;
      setPlayingVersionPath(null);
      setActiveVersionSource(null);
      setVersionsReturnPath(null);
      setView("tracks");
      clearReleasePlayerActionActive();
      if (returnPath) {
        playMainTrackByPath(returnPath);
      } else {
        onPanelActionsChangeRef.current?.({
          track: null,
          showLyrics: true,
          showVersions: true,
          versionSource: null,
        });
      }
      return;
    }
    if (rightView === "lyrics") {
      clearReleasePlayerActionActive();
    }
    setView("tracks");
  }, [playMainTrackByPath, rightView, setView, versionsReturnPath]);

  // Global bar toggle-off should leave the lyrics/versions panel too.
  useEffect(() => {
    return subscribeReleasePlayerActionActive(() => {
      if (getActiveReleasePlayerAction()) return;
      if (rightView === "lyrics" || rightView === "versions") {
        setView("tracks");
      }
    });
  }, [rightView, setView]);

  // Apply pending global-bar lyrics/versions once our tracklist data is ready.
  // Lives here (not only on ReleasePage) so remount/prefetch cannot miss it.
  useEffect(() => {
    if (!data) return;
    const req = matchReleasePlayerAction(bandId, releaseId);
    if (!req) return;

    const findTrack = (): ReleaseTrackItem | null => {
      const ctx = resolveTrackContext(req.trackPath);
      if (ctx?.track) return ctx.track;
      const all = allTracksFlat;
      if (req.trackTitle) {
        const want = req.trackTitle.toLowerCase();
        const byTitle = all.find(
          (t) =>
            t.play_path === req.trackPath ||
            (t.title || "").toLowerCase() === want ||
            (t.title || "").toLowerCase().includes(want)
        );
        if (byTitle) return byTitle;
      }
      const base = req.trackPath.replace(/\\/g, "/").split("/").pop() || "";
      if (!base) return null;
      return (
        all.find((t) =>
          (t.play_path || "").replace(/\\/g, "/").endsWith(base)
        ) ?? null
      );
    };

    const track = findTrack();
    if (!track) return;
    consumeReleasePlayerAction(bandId, releaseId);
    if (req.action === "lyrics") openLyrics(track);
    else openVersions(track);
  }, [
    data,
    bandId,
    releaseId,
    allTracksFlat,
    resolveTrackContext,
    openLyrics,
    openVersions,
  ]);

  useEffect(() => {
    return subscribeReleasePlayerAction(() => {
      // Re-run apply when a new pending action arrives while mounted.
      if (!data) return;
      const req = matchReleasePlayerAction(bandId, releaseId);
      if (!req) return;
      const ctx = resolveTrackContext(req.trackPath);
      let track = ctx?.track ?? null;
      if (!track && req.trackTitle) {
        const want = req.trackTitle.toLowerCase();
        track =
          allTracksFlat.find(
            (t) =>
              (t.title || "").toLowerCase() === want ||
              (t.title || "").toLowerCase().includes(want)
          ) ?? null;
      }
      if (!track) {
        const base = req.trackPath.replace(/\\/g, "/").split("/").pop() || "";
        if (base) {
          track =
            allTracksFlat.find((t) =>
              (t.play_path || "").replace(/\\/g, "/").endsWith(base)
            ) ?? null;
        }
      }
      if (!track) return;
      consumeReleasePlayerAction(bandId, releaseId);
      if (req.action === "lyrics") openLyrics(track);
      else openVersions(track);
    });
  }, [
    data,
    bandId,
    releaseId,
    allTracksFlat,
    resolveTrackContext,
    openLyrics,
    openVersions,
  ]);

  const adjacentTracks = useCallback(
    (path: string) => {
      const tracks = allTracksFlat.filter((t) => !t.is_video);
      const idx = tracks.findIndex((t) => t.play_path === path);
      if (idx < 0 || tracks.length === 0) return { prev: null, next: null };
      return {
        prev: tracks[(idx - 1 + tracks.length) % tracks.length],
        next: tracks[(idx + 1) % tracks.length],
      };
    },
    [allTracksFlat]
  );

  useImperativeHandle(
    ref,
    () => ({
      openLyrics: (track) => openLyrics(track),
      openVersions: (track) => openVersions(track),
      openPlus: (track) => setPlusTrack(track),
      adjacentTracks,
      allTracks: () => allTracksFlat,
      findTrackContext: (path) => resolveTrackContext(path),
    }),
    [
      adjacentTracks,
      allTracksFlat,
      resolveTrackContext,
      openLyrics,
      openVersions,
    ]
  );

  if (loading && !data) {
    return <PlaylistBoot className="playlist-boot--compact" label="Loading tracklist…" />;
  }
  if (error) {
    return <p className="error release-tracklist__error">{error}</p>;
  }
  if (!data || allTracksFlat.length === 0) {
    return <p className="muted release-tracklist__empty">No tracks found.</p>;
  }

  const tracklistBody = (
    <div className="release-tracklist__content">
      {data.editions.map((ed) => {
          const showHeader = shouldShowEditionHeader(ed);
          const parts = editionDisplayParts(ed);
          const fromTrackCount = isFromListEdition(ed.kind)
            ? editionTrackCount(ed, activeVersionIds)
            : 0;
          const headerMeta =
            parts.dateLabel ||
            (fromTrackCount > 0 ? formatTrackCountLabel(fromTrackCount) : null);
          const open = !showHeader || expandedEditionId === ed.id;
          const formatVersions = editionHasFormatVersions(ed) ? ed.versions! : null;
          const activeVersion = formatVersions
            ? activeVersionForEdition(ed, activeVersionIds)
            : null;
          const visibleGroups = editionVisibleGroups(ed, activeVersionIds);
          const editionArt: ReleaseEdition = activeVersion
            ? {
                ...ed,
                cover_url: activeVersion.cover_url ?? ed.cover_url,
                cover_back_url: activeVersion.cover_back_url ?? ed.cover_back_url,
                cover_animation_url:
                  activeVersion.cover_animation_url ?? ed.cover_animation_url,
                canvas_url: activeVersion.canvas_url ?? ed.canvas_url,
                disc_url: activeVersion.disc_url ?? ed.disc_url,
                background_layers:
                  activeVersion.background_layers ?? ed.background_layers,
              }
            : ed;
          return (
          <section
            key={ed.id}
            className={`release-tracklist__edition-block${open ? " is-open" : ""}`}
          >
            {showHeader && (
              <div className="release-tracklist__edition-head">
                <button
                  type="button"
                  className={`release-tracklist__edition-title series-season-block__header${
                    open ? " is-open" : ""
                  }${
                    ed.unresolved ? " release-tracklist__edition-title--unresolved" : ""
                  }`}
                  onClick={() => toggleEdition(ed.id)}
                  aria-expanded={open}
                >
                  <span className="release-tracklist__edition-name">{parts.title}</span>
                  {headerMeta ? (
                    <span className="release-tracklist__title-suffix release-tracklist__edition-date">
                      {headerMeta}
                    </span>
                  ) : null}
                </button>
                {!formatVersions && ed.folder_path ? (
                  <CollectionTracklistButton
                    folderPath={ed.folder_path}
                    onOpen={(info) => setCollectionModal(info)}
                  />
                ) : null}
              </div>
            )}

            {!showHeader && !formatVersions && ed.folder_path ? (
              <div className="release-tracklist__collection-alone">
                <CollectionTracklistButton
                  folderPath={ed.folder_path}
                  onOpen={(info) => setCollectionModal(info)}
                />
              </div>
            ) : null}

            {formatVersions && open ? (
              <div className="release-tracklist__version-bar">
                <div
                  className="release-tracklist__version-tabs"
                  role="tablist"
                  aria-label="Format versions"
                >
                  {formatVersions.map((ver) => {
                    const selected = activeVersion?.id === ver.id;
                    return (
                      <button
                        key={ver.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        className={selected ? "active" : undefined}
                        onClick={() =>
                          setActiveVersionIds((prev) =>
                            prev[ed.id] === ver.id
                              ? prev
                              : { ...prev, [ed.id]: ver.id }
                          )
                        }
                      >
                        {ver.label}
                      </button>
                    );
                  })}
                </div>
                {activeVersion?.folder_path ? (
                  <CollectionTracklistButton
                    folderPath={activeVersion.folder_path}
                    onOpen={(info) => setCollectionModal(info)}
                  />
                ) : null}
              </div>
            ) : null}

            <MsDisclosure open={open}>
            {ed.unresolved && visibleGroups.length === 0 && (
              <p className="release-tracklist__edition-empty muted">
                Original release not found in library.
              </p>
            )}

            {isFromListEdition(ed.kind)
              ? visibleGroups.map((group) => (
                  <div key={group.id} className="release-tracklist__group">
                    <ol className="release-tracklist__tracks release-tracklist__tracks--from">
                      {group.tracks.map((track) => {
                        const active = playingPath === track.play_path;
                        const art = trackArt(track, editionArt, group.disc_url);
                        const videos = trackYoutubeVideos(track);
                        const fromLabel = (() => {
                          const raw = track.from_label?.trim() || null;
                          if (!raw) return null;
                          // Defensive: strip "Edition" even if an older cached payload still has it.
                          return raw
                            .replace(/\bEdition\b/gi, "")
                            .replace(/\s{2,}/g, " ")
                            .replace(/\s*·\s*$/g, "")
                            .trim();
                        })();
                        const fromNavId = track.navigate_release_id?.trim() || null;
                        const fromBandId = track.navigate_band_id ?? bandId;
                        const playTrack = () => {
                          if (track.is_video) {
                            openVideoTrack(track);
                            return;
                          }
                          setPlayingVersionPath(null);
                          setExpandedEditionId(ed.id);
                          const fromSource = fromSourceFromTrack(
                            track,
                            bandId,
                            fromSourceIsSingle(ed.kind, track)
                          );
                          setActiveVersionSource(fromSource);
                          if (track.version_id) {
                            setActiveVersionIds((prev) =>
                              prev[ed.id] === track.version_id
                                ? prev
                                : { ...prev, [ed.id]: track.version_id! }
                            );
                          }
                          onPlay(track.play_path, track.title, art, ed.label);
                          onPanelActionsChange?.({
                            track,
                            showLyrics: true,
                            showVersions: true,
                            panelDateIso:
                              fromSource?.date_iso ??
                              resolvePanelDateIso(track.play_path),
                            versionSource: fromSource,
                          });
                        };
                        return (
                          <li
                            key={track.id}
                            className={
                              active
                                ? "release-tracklist__row release-tracklist__row--from release-tracklist__row--playable active"
                                : "release-tracklist__row release-tracklist__row--from release-tracklist__row--playable"
                            }
                            onClick={playTrack}
                          >
                            <span className="release-tracklist__num">{track.number}</span>
                            <span className="release-tracklist__title-cluster">
                              <button
                                type="button"
                                className="release-tracklist__title-play"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playTrack();
                                }}
                                aria-label={
                                  track.is_video
                                    ? `Open video ${track.title}`
                                    : `Play ${track.title}`
                                }
                              >
                                <span className="release-tracklist__title-wrap">
                                  {track.is_live_performance ? (
                                    <LivePerformanceTitle
                                      track={track}
                                      billboard
                                    />
                                  ) : (
                                    <>
                                      <ReleaseTrackTitle
                                        title={track.title}
                                        billboard
                                      />
                                      {track.is_video && (
                                        <span
                                          className="release-tracklist__video-badge"
                                          title="Video"
                                        >
                                          <IconVideo />
                                        </span>
                                      )}
                                    </>
                                  )}
                                  {track.is_exclusive && <TrackExclusiveBadge />}
                                </span>
                              </button>
                              <TrackYoutubeButton
                                videos={videos}
                                onBeforeOpen={onPausePlayback}
                                media={{
                                  title: trackMainTitle(track.title) || track.title,
                                  artist: artistName,
                                  album: fromLabel || releaseTitle || parts.title || null,
                                  artworkUrl:
                                    track.cover_url ?? editionArt.cover_url ?? null,
                                }}
                              />
                            </span>
                            {fromLabel ? (
                              fromNavId && onOpenRelease ? (
                                <button
                                  type="button"
                                  className="release-tracklist__from"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenRelease(fromBandId, fromNavId);
                                  }}
                                >
                                  <BillboardText short={fromLabel} full={fromLabel} />
                                </button>
                              ) : (
                                <span className="release-tracklist__from">
                                  <BillboardText short={fromLabel} full={fromLabel} />
                                </span>
                              )
                            ) : (
                              <span className="release-tracklist__from release-tracklist__from--empty" />
                            )}
                            {durationCell(
                              track,
                              track.cover_url ?? editionArt.cover_url
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))
              : visibleGroups.map((group) => {
              const showGroupLabels = visibleGroups.length > 1;
              return (
              <div key={group.id} className="release-tracklist__group">
                {showGroupLabels && group.label && (
                  <h3 className="release-tracklist__group-label">{group.label}</h3>
                )}
                <ol className="release-tracklist__tracks">
                  {group.tracks.map((track) => {
                    const active = playingPath === track.play_path;
                    const art = trackArt(track, editionArt, group.disc_url);
                    const videos = trackYoutubeVideos(track);
                    const playTrack = () => {
                      if (track.is_video) {
                        openVideoTrack(track);
                        return;
                      }
                      setPlayingVersionPath(null);
                      setExpandedEditionId(ed.id);
                      setActiveVersionSource(null);
                      if (track.version_id) {
                        setActiveVersionIds((prev) =>
                          prev[ed.id] === track.version_id
                            ? prev
                            : { ...prev, [ed.id]: track.version_id! }
                        );
                      }
                      const linkSource = linkSourceFromTrack(track);
                      if (linkSource) setActiveVersionSource(linkSource);
                      onPlay(track.play_path, track.title, art, ed.label);
                      onPanelActionsChange?.({
                        track,
                        showLyrics: true,
                        showVersions: true,
                        panelDateIso:
                          linkSource?.date_iso ?? resolvePanelDateIso(track.play_path),
                        versionSource: linkSource,
                      });
                    };
                    return (
                      <li
                        key={track.id}
                        className={
                          active
                            ? "release-tracklist__row release-tracklist__row--playable active"
                            : "release-tracklist__row release-tracklist__row--playable"
                        }
                        onClick={playTrack}
                      >
                        <span className="release-tracklist__num">{track.number}</span>
                        <span className="release-tracklist__title-cluster">
                          <button
                            type="button"
                            className="release-tracklist__title-play"
                            onClick={(e) => {
                              e.stopPropagation();
                              playTrack();
                            }}
                            aria-label={
                              track.is_video
                                ? `Open video ${track.title}`
                                : `Play ${track.title}`
                            }
                          >
                            <span className="release-tracklist__title-wrap">
                              {track.is_live_performance ? (
                                <LivePerformanceTitle
                                  track={track}
                                  billboard={stacked}
                                />
                              ) : (
                                <>
                                  <ReleaseTrackTitle title={track.title} billboard={stacked} />
                                  {track.is_video && (
                                    <span
                                      className="release-tracklist__video-badge"
                                      title="Video"
                                    >
                                      <IconVideo />
                                    </span>
                                  )}
                                </>
                              )}
                              {track.is_exclusive && <TrackExclusiveBadge />}
                            </span>
                          </button>
                          <TrackYoutubeButton
                            videos={videos}
                            onBeforeOpen={onPausePlayback}
                            media={{
                              title: trackMainTitle(track.title) || track.title,
                              artist: artistName,
                              album: releaseTitle || parts.title || null,
                              artworkUrl:
                                track.cover_url ?? editionArt.cover_url ?? null,
                            }}
                          />
                        </span>
                        {durationCell(
                          track,
                          track.cover_url ?? editionArt.cover_url
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
              );
            })}
            </MsDisclosure>
          </section>
          );
      })}
    </div>
  );

  const versionsTitle = versionsTrack
    ? `${parseTrackPanelMeta(versionsTrack.title).mainTitle} Versions`
    : "Versions";

  const lyricsBody = lyricsTrack && (
    <ReleaseInlineLyrics
      title={trackDisplayTitle(lyricsTrack.title)}
      lyrics={lyricsText}
      syncedLyrics={syncedLyrics}
      currentTime={playbackProgress}
      loading={lyricsLoading}
    />
  );

  const lyricsToolbar = lyricsTrack ? (
    <div className="release-tracklist__lyrics-toolbar">
      <button
        type="button"
        className="release-tracklist__back"
        onClick={handleBack}
        aria-label="Back to tracklist"
      >
        <ChevronIcon direction="left" />
      </button>
      <div className="release-tracklist__subview-actions">
        {!lyricsLoading && !lyricsText && !syncedLyrics && (
          <button
            type="button"
            className="release-tracklist__lyrics-retry"
            onClick={() =>
              loadLyricsForTrack(lyricsTrack, { switchView: false, retry: true })
            }
            disabled={lyricsLoading}
            title="Retry"
            aria-label="Retry"
          >
            <TrackActionRetryIcon className="release-tracklist__lyrics-retry-icon" />
          </button>
        )}
        {!lyricsLoading && syncedLyrics && (
          <LyricsStatusBadge
            synced
            iconOnly={compactLyricsHead}
            title="Timestamped synced lyrics"
          />
        )}
        {!lyricsLoading && lyricsText && !syncedLyrics && (
          <LyricsStatusBadge
            synced={false}
            iconOnly={compactLyricsHead}
            actionable={Boolean(isAdmin && onOpenLyricsSet)}
            onClick={onOpenLyricsSet}
            title={
              isAdmin && onOpenLyricsSet
                ? "Upload synced lyrics"
                : "Lyrics without timestamps"
            }
          />
        )}
        {isAdmin && !lyricsLoading && (
          <button
            type="button"
            className="release-tracklist__lyrics-edit"
            onClick={() => setLyricsEditOpen(true)}
            title={lyricsText || syncedLyrics ? "Edit lyrics" : "Add lyrics"}
            aria-label={lyricsText || syncedLyrics ? "Edit lyrics" : "Add lyrics"}
          >
            <TrackActionEditIcon className="release-tracklist__lyrics-edit-icon" />
          </button>
        )}
      </div>
    </div>
  ) : null;

  const versionsListBody = (
    <div className="release-tracklist__content">
      {versionsLoading && <p className="muted">Loading versions…</p>}
      {versionsError && <p className="error">{versionsError}</p>}
      {!versionsLoading && !versionsError && versions.length === 0 && (
        <p className="muted">No alternate versions found.</p>
      )}
      {versions.length > 0 && (
        <section className="release-tracklist__group">
          <ol className="release-tracklist__tracks">
            {versions.map((v, i) => {
              const active = playingPath === v.play_path;
              const playVersion = () => {
                const source = versionSourceFromItem(
                  v,
                  releaseId,
                  releaseNavigateId,
                  versionsTrack?.play_path ?? null
                );
                setPlayingVersionPath(v.play_path);
                setActiveVersionSource(source);
                const versionQueue: GlobalMusicTrack[] = versions.map(
                  (item) => {
                    // Match the versions tracklist bracket suffix
                    // (e.g. Remastered 2025), not edition/format labels.
                    const split = splitTrackTitleDisplay(item.title);
                    const suffix = split.suffix;
                    const main =
                      split.main ||
                      trackMainTitle(item.title) ||
                      item.title ||
                      "Track";
                    return {
                      id: item.play_path,
                      path: item.play_path,
                      title: main,
                      titleSuffix: suffix,
                      artist: artistName || null,
                      artistId: item.navigate_band_id ?? bandId,
                      releaseId:
                        item.navigate_release_id ??
                        releaseNavigateId ??
                        releaseId,
                      releaseTitle: item.album_title ?? releaseTitle,
                      releaseDate: item.date_iso ?? null,
                      coverUrl: item.cover_url ?? null,
                    };
                  }
                );
                onPlay(
                  v.play_path,
                  v.title,
                  versionPlaybackArt(v),
                  null,
                  versionQueue
                );
                if (onPanelActionsChange) {
                  onPanelActionsChange({
                    track: versionToTrackItem(v),
                    showLyrics: true,
                    showVersions: false,
                    versionSource: source,
                  });
                }
              };
              return (
                <li
                  key={v.play_path}
                  className={
                    active
                      ? "release-tracklist__row release-tracklist__row--playable active"
                      : "release-tracklist__row release-tracklist__row--playable"
                  }
                  onClick={playVersion}
                >
                  <span className="release-tracklist__num">{i + 1}</span>
                  <button
                    type="button"
                    className="release-tracklist__title-play"
                    onClick={(e) => {
                      e.stopPropagation();
                      playVersion();
                    }}
                  >
                    <ReleaseTrackTitle title={v.title} billboard={stacked} />
                  </button>
                  {v.duration ? (
                    <span className="release-tracklist__duration">{v.duration}</span>
                  ) : (
                    <span
                      className="release-tracklist__duration release-tracklist__duration--empty"
                      aria-hidden
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );

  return (
    <div
      className={`release-tracklist${stacked ? " release-tracklist--stacked" : ""}${
        rightView === "lyrics" ? " release-tracklist--lyrics" : ""
      }${
        stacked && mobileView === "tracks" && mobileBackdropUrl
          ? " release-tracklist--mobile-canvas"
          : ""
      }`}
      style={
        stacked && mobileView === "tracks" && mobileBackdropUrl
          ? ({ ["--tracklist-bg" as string]: `url("${mobileBackdropUrl}")` } as CSSProperties)
          : undefined
      }
    >
      <div className="release-tracklist__body">
          {rightView === "lyrics" && lyricsTrack && (
            <div className="release-tracklist__lyrics-view">
              {lyricsToolbar}
              {lyricsBody}
            </div>
          )}
          {rightView === "tracks" && tracklistBody}
          {rightView === "versions" && (
            <>
              <div className="release-tracklist__subview-head release-tracklist__subview-head--left">
                <button
                  type="button"
                  className="release-tracklist__back"
                  onClick={handleBack}
                  aria-label="Back to tracklist"
                >
                  <ChevronIcon direction="left" />
                </button>
                {stacked ? (
                  <BillboardText
                    className="release-tracklist__subview-title"
                    short={versionsTitle}
                    full={versionsTitle}
                  />
                ) : (
                  <h2 className="release-tracklist__subview-title">{versionsTitle}</h2>
                )}
              </div>
              {versionsListBody}
            </>
          )}
      </div>

      {plusTrack && (
        <ReleaseAddToPlaylistModal
          track={plusTrack}
          artistName={artistName}
          releaseTitle={releaseTitle}
          onClose={() => setPlusTrack(null)}
        />
      )}

      {lyricsEditOpen && lyricsTrack && (
        <ReleaseLyricsEditModal
          artistName={artistName}
          bandId={bandId}
          trackTitle={lyricsTrack.title}
          displayTitle={trackMainTitle(lyricsTrack.title)}
          playPath={lyricsTrack.play_path}
          initialLyrics={lyricsText ?? ""}
          onClose={() => setLyricsEditOpen(false)}
          onSaved={(text, synced) => {
            setLyricsText(text);
            setSyncedLyrics(synced);
            invalidateWordCloud(bandId);
          }}
        />
      )}
      {collectionModal ? (
        <CollectionModal
          open
          mode={collectionModal.collectionId ? "edit" : "add"}
          bandId={bandId}
          folderPath={collectionModal.folderPath}
          collectionId={collectionModal.collectionId}
          isAdmin={isAdmin}
          onClose={() => setCollectionModal(null)}
        />
      ) : null}
    </div>
  );
});

export default ReleaseTracklist;
