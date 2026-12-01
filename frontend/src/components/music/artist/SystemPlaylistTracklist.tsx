import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  fetchTrackLyrics,
  fetchTrackVersions,
  addTrackToPlaylist,
  removePlaylistTrack,
  reorderPlaylistTracks,
  searchLibraryTracks,
  updatePlaylistSnapshotMetadata,
  type LibraryTrackSearchHit,
} from "../../../api";
import { formatTrackDate } from "../../../formatDate";
import {
  formatVideoDateIso,
  localVideoOpenUrl,
  trackWebVideos,
  type LocalVideoPlaylistItem,
} from "../../../utils/videoMedia";
import type {
  ArtistPlaylistTrack,
  ArtistPlaylistSection,
  ReleaseTrackItem,
  TrackVersionItem,
} from "../../../types";
import MsDisclosure from "../../MsDisclosure";
import { IconDisc, IconExternalLink } from "../../MenuIcons";
import { trackMainTitle } from "../release/releaseTrackPanelMeta";
import { ReleaseTrackTitle } from "../release/releaseTrackTitle";
import ReleaseAddToPlaylistModal from "../release/ReleaseAddToPlaylistModal";
import ReleaseInlineLyrics from "../release/ReleaseInlineLyrics";
import LyricsStatusBadge from "../release/LyricsStatusBadge";
import {
  ChevronIcon,
  parseTrackPanelMeta,
  trackDisplayTitle,
  versionSourceFromVersionItem,
  diskCreditFromTitle,
} from "../release/releaseTrackPanelMeta";
import { TrackActionRetryIcon, TrackActionSearchIcon, TrackActionYoutubeIcon } from "../release/releaseTrackActionIcons";
import TrackRowMoreMenu from "../TrackRowMoreMenu";
import type { GlobalMusicTrack } from "../../../globalMusicPlayer";
import TrackYoutubeButton, { trackYoutubeVideos } from "../TrackYoutubeButton";
import FindInDiskModal from "../FindInDiskModal";
import SortChevron from "../SortChevron";
import type { PlaylistTrackSortKey } from "../playlistTrackSort";
import { livePlaysTooltip, liveShowsCountLabel } from "../../../liveShowsTransform";
import {
  filterGenresToKnown,
  formatArtistFeat,
  formatTrackDuration,
  titleCaseWords,
  trackDurationSec,
} from "../playlistTrackSort";
import type { ReleaseMobileTrackView, ReleasePlaybackArt } from "../release/ReleaseTracklist";
import { openTrackVideo } from "../../../utils/videoMedia";

const GENERIC_VIDEO_LABELS = new Set([
  "official video",
  "video",
  "alternate video",
  "music video",
]);

function musicVideoDisplayLabel(label?: string | null): string | null {
  const text = label?.trim();
  if (!text || GENERIC_VIDEO_LABELS.has(text.toLowerCase())) return null;
  return text;
}

export type SystemPlaylistTracklistHandle = {
  openLyrics: (track: ReleaseTrackItem) => void;
  openVersions: (track: ReleaseTrackItem) => void;
  openPlus: (track: ReleaseTrackItem) => void;
  adjacentTracks: (path: string) => {
    prev: ReleaseTrackItem | null;
    next: ReleaseTrackItem | null;
  };
  allTracks: () => ReleaseTrackItem[];
};

type Props = {
  bandId: number;
  artistName: string;
  tracks: ArtistPlaylistTrack[];
  multiArtist?: boolean;
  showTrackMeta?: boolean;
  userPlaylistId?: number;
  onTracksChanged?: () => void;
  editMode?: boolean;
  snapshotMetadataMode?: boolean;
  /** Listening Wrapped: play-count bubble on title hover / tap. */
  playCountBubble?: boolean;
  subgenreNames?: string[];
  stacked: boolean;
  compactLyricsHead?: boolean;
  playingPath: string | null;
  playbackProgress?: number;
  mobileView: ReleaseMobileTrackView;
  mobileBackdropUrl?: string | null;
  onPlay: (
    path: string,
    title: string,
    art?: ReleasePlaybackArt,
    track?: ArtistPlaylistTrack
  ) => void;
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
    } | null;
  }) => void;
  onPausePlayback?: () => void;
  isAdmin?: boolean;
  hidePerformer?: string;
  hideCoverArtist?: string;
  originalTrackNumbers?: Map<number, number>;
  sections?: ArtistPlaylistSection[];
  showSourceReleaseColumn?: boolean;
  musicVideosMode?: boolean;
  /** Live shows playlist: setlist-style rows (album center, YouTube at end). */
  liveShowsMode?: boolean;
  /** Global live shows: artist name in center column instead of album. */
  catalogLiveShows?: boolean;
  liveShowsViewMode?: "by-show" | "by-artist" | "all-tracks";
  onOpenRelease?: (bandId: number, releaseId: string) => void;
  onOpenArtist?: (bandId: number) => void;
  onOpenShow?: (target: {
    bandId: number;
    tourSlug: string;
    showSlug: string;
    bandName?: string | null;
  }) => void;
  sortKey?: PlaylistTrackSortKey;
  sortDesc?: boolean;
  onSortChange?: (key: PlaylistTrackSortKey, desc: boolean) => void;
};

function youtubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

function trackMetaLine(
  track: ArtistPlaylistTrack,
  showArtist: boolean
): string | null {
  const parts: string[] = [];
  if (showArtist && track.artist_name?.trim()) parts.push(track.artist_name.trim());
  const album = track.album_title?.trim();
  if (album) parts.push(album);
  const year =
    track.year?.trim() ||
    (track.release_date && /^\d{4}/.test(track.release_date)
      ? track.release_date.slice(0, 4)
      : "");
  if (year) parts.push(year);
  return parts.length ? parts.join(" · ") : null;
}

function liveFileReleaseTitle(track: ArtistPlaylistTrack): string | null {
  const title = track.album_title?.trim();
  if (!title) return null;
  // Drop "Release: Edition" suffixes from older enrich payloads.
  const colon = title.indexOf(": ");
  if (colon > 0) {
    const right = title.slice(colon + 2).trim();
    if (
      /edition$/i.test(right) ||
      /^disc\s+\d+/i.test(right) ||
      /^side\s+[a-z]\b/i.test(right)
    ) {
      return title.slice(0, colon).trim() || title;
    }
  }
  return title;
}

function userPlaylistTrackYear(track: ArtistPlaylistTrack): string {
  return (
    track.year?.trim() ||
    (track.release_date && /^\d{4}/.test(track.release_date)
      ? track.release_date.slice(0, 4)
      : "")
  );
}

function toTrackItem(track: ArtistPlaylistTrack, index: number): ReleaseTrackItem {
  const id =
    track.is_music_video && track.video_url
      ? `video-${track.video_url}-${index}`
      : track.entry_id != null
        ? `entry-${track.entry_id}`
        : track.play_path
          ? `path-${track.play_path}-${index}`
          : `${track.title}-${index}`;
  return {
    id,
    number: index + 1,
    title: track.title,
    play_path: track.play_path ?? "",
    duration: formatTrackDuration(track),
    duration_sec: trackDurationSec(track),
    has_lrc: false,
    has_synced_lrc: false,
    is_link: false,
    cover_url: track.cover_url,
    navigate_release_id: track.navigate_release_id ?? null,
    navigate_band_id: track.navigate_band_id ?? null,
    source_album_title: track.album_title ?? null,
    source_date_iso: track.release_date,
    youtube_url: track.youtube_url ?? null,
    youtube_videos: track.youtube_videos ?? undefined,
  };
}

function trackArt(track: ArtistPlaylistTrack): ReleasePlaybackArt {
  return {
    cover_url: track.cover_url,
    disc_url: track.disc_url ?? null,
    background_layers: track.cover_url ? [track.cover_url] : [],
  };
}

function GenreSuggestInput({
  defaultValue,
  knownGenres,
  knownLower,
  onValueChange,
  onCommit,
}: {
  defaultValue: string;
  knownGenres: string[];
  knownLower: Set<string>;
  onValueChange: (value: string) => void;
  onCommit: () => void;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const titleCasedKnown = useMemo(
    () => knownGenres.map((g) => (g === "Unknown" ? g : titleCaseWords(g))),
    [knownGenres]
  );

  const suggestions = useMemo(() => {
    const caret = inputRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const commaIdx = before.lastIndexOf(",");
    const token = before.slice(commaIdx + 1).trim().toLowerCase();
    const used = new Set(
      value
        .split(",")
        .map((g) => g.trim().toLowerCase())
        .filter(Boolean)
    );
    // Current token being typed shouldn't exclude itself from suggestions.
    const currentToken = token;
    return titleCasedKnown
      .filter((g) => {
        const low = g.toLowerCase();
        if (used.has(low) && low !== currentToken) return false;
        if (!token) return true;
        return low.includes(token) || low.startsWith(token);
      })
      .slice(0, 12);
  }, [titleCasedKnown, value]);

  const updatePanel = () => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    setPanelStyle({
      position: "fixed",
      top: rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 12 * 16),
      zIndex: 6000,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePanel();
    window.addEventListener("resize", updatePanel);
    window.addEventListener("scroll", updatePanel, true);
    return () => {
      window.removeEventListener("resize", updatePanel);
      window.removeEventListener("scroll", updatePanel, true);
    };
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const applySuggestion = (genre: string) => {
    const caret = inputRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const after = value.slice(caret);
    const commaIdx = before.lastIndexOf(",");
    const prefix = commaIdx >= 0 ? `${before.slice(0, commaIdx + 1).replace(/\s*$/, "")} ` : "";
    const next = `${prefix}${genre}${after.replace(/^\s*/, after.trim() ? "" : "")}`;
    const cleaned = filterGenresToKnown(next, knownLower) || next;
    // Keep trailing comma+space if user was mid-list and selected a completion mid-token without trailing content
    const withTrail =
      after.trim().length === 0 && (commaIdx >= 0 || before.trim().length > 0)
        ? cleaned
        : cleaned;
    setValue(withTrail);
    onValueChange(withTrail);
    setOpen(false);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const pos = withTrail.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const panel =
    open && suggestions.length > 0
      ? createPortal(
          <div
            ref={panelRef}
            className="genre-suggest__panel ms-scrollbar"
            style={panelStyle}
          >
            <ul className="genre-suggest__list">
              {suggestions.map((g) => (
                <li key={g}>
                  <button
                    type="button"
                    className="genre-suggest__option"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applySuggestion(g)}
                  >
                    {g}
                  </button>
                </li>
              ))}
            </ul>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="genre-suggest" ref={wrapRef}>
      <input
        ref={inputRef}
        type="text"
        className="user-playlist-tracklist__meta-edit-input"
        value={value}
        placeholder="Genres"
        autoComplete="off"
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          onValueChange(next);
          setOpen(true);
        }}
        onFocus={() => {
          setOpen(true);
          updatePanel();
        }}
        onBlur={() => {
          const cleaned = filterGenresToKnown(value, knownLower);
          setValue(cleaned);
          onValueChange(cleaned);
          onCommit();
          window.setTimeout(() => setOpen(false), 120);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {panel}
    </div>
  );
}

function SnapshotMetadataCells({
  track,
  userPlaylistId,
  knownGenres,
  onSaved,
}: {
  track: ArtistPlaylistTrack;
  userPlaylistId: number;
  knownGenres: string[];
  onSaved?: () => void;
}) {
  const snap = track.snapshot;
  const entryId = track.entry_id;
  const knownLower = useMemo(
    () => new Set(knownGenres.map((g) => g.toLowerCase())),
    [knownGenres]
  );
  const initialGenres = filterGenresToKnown(snap?.genres, knownLower);
  const genresRef = useRef(initialGenres);
  const labelRef = useRef(snap?.record_label ?? "");
  const savingRef = useRef(false);

  if (!entryId) {
    return (
      <>
        <span className="user-playlist-tracklist__meta-edit-cell" aria-hidden />
        <span className="user-playlist-tracklist__meta-edit-cell" aria-hidden />
      </>
    );
  }

  const save = async () => {
    if (savingRef.current) return;
    const nextGenres = filterGenresToKnown(genresRef.current, knownLower);
    const nextLabel = labelRef.current.trim();
    const prevGenres = filterGenresToKnown(snap?.genres, knownLower);
    const prevLabel = (snap?.record_label ?? "").trim();
    if (nextGenres === prevGenres && nextLabel === prevLabel) return;
    savingRef.current = true;
    try {
      await updatePlaylistSnapshotMetadata(userPlaylistId, entryId, {
        genres: nextGenres || undefined,
        record_label: nextLabel || undefined,
      });
      onSaved?.();
    } catch {
      /* ignore */
    } finally {
      savingRef.current = false;
    }
  };

  return (
    <>
      <span className="user-playlist-tracklist__meta-edit-cell">
        <GenreSuggestInput
          defaultValue={initialGenres}
          knownGenres={knownGenres}
          knownLower={knownLower}
          onValueChange={(v) => {
            genresRef.current = v;
          }}
          onCommit={() => void save()}
        />
      </span>
      <span className="user-playlist-tracklist__meta-edit-cell">
        <input
          type="text"
          className="user-playlist-tracklist__meta-edit-input"
          defaultValue={snap?.record_label ?? ""}
          placeholder="Label"
          onChange={(e) => {
            labelRef.current = e.target.value;
          }}
          onBlur={() => void save()}
        />
      </span>
    </>
  );
}

const SystemPlaylistTracklist = forwardRef<SystemPlaylistTracklistHandle, Props>(
  function SystemPlaylistTracklist(
    {
      bandId,
      artistName,
      tracks,
      multiArtist = false,
      showTrackMeta = false,
      userPlaylistId,
      onTracksChanged,
      editMode = false,
      snapshotMetadataMode = false,
      playCountBubble = false,
      subgenreNames = [],
      stacked,
      compactLyricsHead = false,
      playingPath,
      playbackProgress = 0,
      mobileView,
      mobileBackdropUrl,
      onPlay,
      onPanelActionsChange,
      onPausePlayback,
      isAdmin: _isAdmin = false,
      hidePerformer,
      hideCoverArtist,
      originalTrackNumbers,
      sections,
      showSourceReleaseColumn = false,
      musicVideosMode = false,
      liveShowsMode = false,
      catalogLiveShows: _catalogLiveShows = false,
      liveShowsViewMode = "by-show",
      onOpenRelease,
      onOpenArtist,
      onOpenShow,
      sortKey = "original",
      sortDesc = false,
      onSortChange,
    },
    ref
  ) {
    const trackItems = useMemo(
      () => tracks.map((t, i) => toTrackItem(t, i)),
      [tracks]
    );
    const trackByPath = useMemo(() => {
      const map = new Map<string, ArtistPlaylistTrack>();
      tracks.forEach((t) => {
        if (t.play_path) map.set(t.play_path, t);
      });
      return map;
    }, [tracks]);

    const [rightView, setRightView] = useState<"tracks" | "lyrics" | "versions">("tracks");
    const [lyricsTrack, setLyricsTrack] = useState<ReleaseTrackItem | null>(null);
    const [lyricsText, setLyricsText] = useState<string | null>(null);
    const [syncedLyrics, setSyncedLyrics] = useState<string | null>(null);
    const [lyricsLoading, setLyricsLoading] = useState(false);
    const [versionsTrack, setVersionsTrack] = useState<ReleaseTrackItem | null>(null);
    const [versions, setVersions] = useState<TrackVersionItem[]>([]);
    const [versionsLoading, setVersionsLoading] = useState(false);
    const [versionsError, setVersionsError] = useState<string | null>(null);
    const [plusTrack, setPlusTrack] = useState<ReleaseTrackItem | null>(null);
    const [findModalTrack, setFindModalTrack] = useState<ArtistPlaylistTrack | null>(null);
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<LibraryTrackSearchHit[]>([]);
    const [searchBusy, setSearchBusy] = useState(false);
    const [addingPath, setAddingPath] = useState<string | null>(null);
    const [expandedSectionId, setExpandedSectionId] = useState<string | null>(null);
    const [playsTip, setPlaysTip] = useState<{
      key: string;
      label: string;
      left: number;
      top: number;
    } | null>(null);
    const playsTipTimerRef = useRef<number | null>(null);

    const clearPlaysTipTimer = useCallback(() => {
      if (playsTipTimerRef.current != null) {
        window.clearTimeout(playsTipTimerRef.current);
        playsTipTimerRef.current = null;
      }
    }, []);

    const hidePlaysTip = useCallback(() => {
      clearPlaysTipTimer();
      setPlaysTip(null);
    }, [clearPlaysTipTimer]);

    const openPlaysTip = useCallback(
      (key: string, label: string, anchor: HTMLElement, autoHideMs?: number) => {
        clearPlaysTipTimer();
        const rect = anchor.getBoundingClientRect();
        setPlaysTip({
          key,
          label,
          left: rect.left,
          top: rect.bottom + 6,
        });
        if (autoHideMs != null) {
          playsTipTimerRef.current = window.setTimeout(() => {
            setPlaysTip(null);
            playsTipTimerRef.current = null;
          }, autoHideMs);
        }
      },
      [clearPlaysTipTimer]
    );

    useEffect(() => () => clearPlaysTipTimer(), [clearPlaysTipTimer]);

    useEffect(() => {
      if (!sections?.length) {
        setExpandedSectionId(null);
        return;
      }
      setExpandedSectionId((prev) => {
        if (prev && sections.some((section) => section.id === prev)) return prev;
        return sections[0]!.id;
      });
    }, [sections]);

    useEffect(() => {
      if (!sections?.length || !playingPath) return;
      const match = sections.find((section) =>
        section.tracks.some((track) => track.play_path === playingPath)
      );
      if (match) setExpandedSectionId(match.id);
    }, [sections, playingPath]);

    useEffect(() => {
      if (!editMode || !searchQuery.trim()) {
        setSearchResults([]);
        return;
      }
      const q = searchQuery.trim();
      const t = window.setTimeout(() => {
        setSearchBusy(true);
        void searchLibraryTracks(q)
          .then((res) => setSearchResults(res.items))
          .catch(() => setSearchResults([]))
          .finally(() => setSearchBusy(false));
      }, 280);
      return () => window.clearTimeout(t);
    }, [editMode, searchQuery]);

    const handleRemoveTrack = useCallback(
      async (entryId: number | undefined) => {
        if (!userPlaylistId || !entryId) return;
        try {
          await removePlaylistTrack(userPlaylistId, entryId);
          onTracksChanged?.();
        } catch (e) {
          window.alert(e instanceof Error ? e.message : String(e));
        }
      },
      [onTracksChanged, userPlaylistId]
    );

    const handleAddSearchHit = useCallback(
      async (hit: LibraryTrackSearchHit) => {
        if (!userPlaylistId) return;
        setAddingPath(hit.path);
        try {
          await addTrackToPlaylist(userPlaylistId, {
            title: hit.title,
            artist: hit.artist_name,
            release: hit.album_title ?? "",
            path: hit.path,
          });
          setSearchQuery("");
          setSearchResults([]);
          onTracksChanged?.();
        } catch (e) {
          window.alert(e instanceof Error ? e.message : String(e));
        } finally {
          setAddingPath(null);
        }
      },
      [onTracksChanged, userPlaylistId]
    );

    const handleDrop = useCallback(
      async (targetIndex: number) => {
        if (dragIndex == null || dragIndex === targetIndex || !userPlaylistId) return;
        const reordered = [...tracks];
        const [moved] = reordered.splice(dragIndex, 1);
        if (!moved) return;
        reordered.splice(targetIndex, 0, moved);
        const entryIds = reordered
          .map((t) => t.entry_id)
          .filter((id): id is number => id != null);
        if (entryIds.length !== reordered.length) return;
        try {
          await reorderPlaylistTracks(userPlaylistId, entryIds);
          onTracksChanged?.();
        } catch (e) {
          window.alert(e instanceof Error ? e.message : String(e));
        } finally {
          setDragIndex(null);
        }
      },
      [dragIndex, onTracksChanged, tracks, userPlaylistId]
    );

    const handleFindInDisk = useCallback((track: ArtistPlaylistTrack) => {
      if (!userPlaylistId || !track.entry_id) return;
      setFindModalTrack(track);
    }, [userPlaylistId]);

    const loadLyricsForTrack = useCallback(
      async (track: ReleaseTrackItem, opts?: { switchView?: boolean; retry?: boolean }) => {
        if (opts?.switchView !== false) setRightView("lyrics");
        setLyricsTrack(track);
        setLyricsLoading(true);
        setLyricsText(null);
        setSyncedLyrics(null);
        const sourceTrack = tracks.find((t) => t.play_path === track.play_path);
        const lyricsArtist = multiArtist
          ? (sourceTrack?.artist_name ?? artistName)
          : artistName;
        const lyricsBandId = track.navigate_band_id ?? bandId;
        try {
          const res = await fetchTrackLyrics(
            lyricsArtist,
            trackDisplayTitle(track.title),
            track.play_path ?? undefined,
            {
              bandId: lyricsBandId,
              releaseId: track.navigate_release_id ?? undefined,
            }
          );
          setLyricsText(res.lyrics);
          setSyncedLyrics(res.synced_lyrics ?? null);
        } catch {
          if (!opts?.retry) {
            setLyricsText(null);
            setSyncedLyrics(null);
          }
        } finally {
          setLyricsLoading(false);
        }
      },
      [artistName, bandId, multiArtist, tracks]
    );

    const openLyrics = useCallback(
      (track: ReleaseTrackItem) => void loadLyricsForTrack(track),
      [loadLyricsForTrack]
    );

    const openVersions = useCallback(
      async (track: ReleaseTrackItem) => {
        setRightView("versions");
        setVersionsTrack(track);
        setVersions([]);
        setVersionsError(null);
        const releaseId = track.navigate_release_id;
        if (!releaseId || !track.play_path) {
          setVersionsError("Release not found for this track.");
          return;
        }
        setVersionsLoading(true);
        try {
          const res = await fetchTrackVersions(
            track.navigate_band_id ?? bandId,
            releaseId,
            trackDisplayTitle(track.title),
            track.play_path
          );
          setVersions(res.versions ?? []);
        } catch (e) {
          setVersionsError(e instanceof Error ? e.message : String(e));
        } finally {
          setVersionsLoading(false);
        }
      },
      [bandId]
    );

    const adjacentTracks = useCallback(
      (path: string) => {
        const idx = trackItems.findIndex((t) => t.play_path === path);
        if (idx < 0 || trackItems.length === 0) return { prev: null, next: null };
        return {
          prev: trackItems[(idx - 1 + trackItems.length) % trackItems.length],
          next: trackItems[(idx + 1) % trackItems.length],
        };
      },
      [trackItems]
    );

    useImperativeHandle(
      ref,
      () => ({
        openLyrics,
        openVersions,
        openPlus: (track) => setPlusTrack(track),
        adjacentTracks,
        allTracks: () => trackItems,
      }),
      [adjacentTracks, openLyrics, openVersions, trackItems]
    );

    useEffect(() => {
      if (rightView !== "tracks") return;
      setLyricsTrack(null);
      setVersionsTrack(null);
    }, [rightView]);

    const handleBack = () => setRightView("tracks");

    const handlePlayRow = (track: ArtistPlaylistTrack, item: ReleaseTrackItem) => {
      if (!track.play_path) return;
      const formattedDate = track.release_date
        ? formatTrackDate(track.release_date)
        : null;
      const versionSource =
        track.album_title && track.navigate_release_id
          ? {
              album_title: track.album_title,
              navigate_release_id: track.navigate_release_id,
              navigate_band_id: track.navigate_band_id ?? bandId,
              date_iso: track.release_date,
              display_date: formattedDate,
            }
          : null;
      onPlay(track.play_path, track.title, trackArt(track), track);
      onPanelActionsChange?.({
        track: item,
        showLyrics: true,
        showVersions: Boolean(track.navigate_release_id),
        panelDateIso: track.release_date,
        versionSource,
      });
    };

    const useMetaColumns = Boolean(
      showTrackMeta && userPlaylistId && !editMode && !snapshotMetadataMode
    );

    const useMusicVideoColumns = Boolean(
      musicVideosMode && !editMode && !snapshotMetadataMode
    );

    const useLiveShowsColumns = Boolean(
      liveShowsMode && !editMode && !snapshotMetadataMode
    );

    const musicVideoPlaylistItems = (): LocalVideoPlaylistItem[] => {
      if (!musicVideosMode) return [];
      const items: LocalVideoPlaylistItem[] = [];
      for (const t of tracks) {
        const local = t.local_video_path?.trim();
        const web = (t.video_url || t.youtube_url || "").trim();
        const url = local ? localVideoOpenUrl(local) : web;
        if (!url) continue;
        items.push({
          url,
          mediaPath: local || null,
          title: trackMainTitle(t.title) || t.title,
          artist: t.artist_name || artistName || null,
          album: t.album_title || null,
          artworkUrl: t.cover_url || null,
          director: t.video_director || null,
          releaseDate: t.video_release_date || t.video_release_year || null,
        });
      }
      return items;
    };

    const handleMusicVideoRow = (track: ArtistPlaylistTrack) => {
      const local = track.local_video_path?.trim() || null;
      const url =
        (local ? localVideoOpenUrl(local) : null) ??
        track.video_url ??
        track.youtube_url;
      if (!url) return;
      const playlist = musicVideoPlaylistItems();
      const playUrl = local ? localVideoOpenUrl(local) : url;
      const playlistIndex = playlist.findIndex((item) => item.url === playUrl);
      openTrackVideo(url, onPausePlayback, {
        title: trackMainTitle(track.title) || track.title,
        artist: track.artist_name || artistName || null,
        album: track.album_title || null,
        artworkUrl: track.cover_url || null,
        director: track.video_director || null,
        releaseDate: track.video_release_date || track.video_release_year || null,
        mediaPath: local,
        playlist: playlistIndex >= 0 ? playlist : undefined,
        playlistIndex: playlistIndex >= 0 ? playlistIndex : undefined,
      });
    };

    const toggleColumnSort = (key: PlaylistTrackSortKey) => {
      if (!onSortChange) return;
      if (sortKey === key) {
        onSortChange(key, !sortDesc);
        return;
      }
      onSortChange(key, false);
    };

    const headerCell = (label: string, key: PlaylistTrackSortKey, className = "") => (
      <button
        type="button"
        className={`user-playlist-tracklist__header-btn ${className}`.trim()}
        onClick={() => toggleColumnSort(key)}
      >
        <span>{label}</span>
        {sortKey === key ? <SortChevron desc={sortDesc} className="user-playlist-tracklist__sort-chevron" /> : null}
      </button>
    );

    const columnHeader =
      useLiveShowsColumns && liveShowsViewMode === "all-tracks" ? (
      <li className="user-playlist-tracklist__header live-shows-tracklist__header">
        <div className="user-playlist-tracklist__header-row live-shows-tracklist__header-row">
          {headerCell("#", "number", "user-playlist-tracklist__header-btn--num")}
          {headerCell("Title", "title", "user-playlist-tracklist__header-btn--title")}
          {headerCell("Artist", "artist")}
          {headerCell("Release", "album")}
          {headerCell("Shows", "shows", "live-shows-tracklist__header-shows")}
          {headerCell(
            stacked ? "Length" : "Duration",
            "duration",
            "user-playlist-tracklist__header-btn--trailing"
          )}
        </div>
      </li>
    ) : useLiveShowsColumns ? null : useMusicVideoColumns ? (
      <li className="user-playlist-tracklist__header music-videos-tracklist__header">
        <div className="music-videos-tracklist__header-row">
          {headerCell("#", "number", "user-playlist-tracklist__header-btn--num")}
          {headerCell("Title", "title", "user-playlist-tracklist__header-btn--title")}
          {headerCell("Release", "album")}
          {headerCell("Director", "director", "music-videos-tracklist__header-director")}
          {headerCell("Date", "year", "user-playlist-tracklist__header-btn--year")}
          <span className="music-videos-tracklist__header-web" aria-hidden />
        </div>
      </li>
    ) : useMetaColumns ? (
      <li className="user-playlist-tracklist__header">
        <div
          className={`user-playlist-tracklist__header-row${
            stacked ? " user-playlist-tracklist__header-row--compact" : ""
          }`}
        >
          {headerCell("#", "number", "user-playlist-tracklist__header-btn--num")}
          {headerCell("Title", "title", "user-playlist-tracklist__header-btn--title")}
          {!stacked && headerCell("Artist", "artist")}
          {!stacked && headerCell("Album", "album")}
          {!stacked && headerCell("Year", "year", "user-playlist-tracklist__header-btn--year")}
          {headerCell(
            stacked ? "Length" : "Duration",
            "duration",
            "user-playlist-tracklist__header-btn--trailing"
          )}
        </div>
      </li>
    ) : snapshotMetadataMode ? (
      <li className="user-playlist-tracklist__header">
        <div className="user-playlist-tracklist__header-row user-playlist-tracklist__header-row--snapshot-edit">
          {headerCell("#", "number", "user-playlist-tracklist__header-btn--num")}
          {headerCell("Title", "title", "user-playlist-tracklist__header-btn--title")}
          {headerCell("Genres", "genres")}
          {headerCell("Label", "label")}
        </div>
      </li>
    ) : null;

    const trackIndexByPath = useMemo(() => {
      const map = new Map<string, number>();
      tracks.forEach((t, i) => {
        if (t.play_path) map.set(t.play_path, i);
      });
      return map;
    }, [tracks]);

    const renderPlaylistTrackRow = (
      track: ArtistPlaylistTrack,
      index: number,
      displayNumber: number
    ) => {
            if (liveShowsMode) {
              const item = trackItems[index]!;
              const active = Boolean(track.play_path && playingPath === track.play_path);
              const unavailable = Boolean(track.unavailable || !track.play_path);
              const displayTitle = track.title;
              const durationLabel = formatTrackDuration(track);
              const youtubeQuery = track.youtube_query ?? null;
              const videos = unavailable ? [] : trackYoutubeVideos(track);
              const rowArtistName =
                track.snapshot?.artist?.trim() ||
                track.artist_name?.trim() ||
                "";
              const youtubeBtn =
                videos.length > 0 ? (
                  <TrackYoutubeButton
                    videos={videos}
                    onBeforeOpen={onPausePlayback}
                    media={{
                      title: trackMainTitle(track.title) || track.title,
                      artist: rowArtistName || artistName || null,
                      album:
                        track.album_title?.trim() ||
                        liveFileReleaseTitle(track) ||
                        null,
                      artworkUrl: track.cover_url || null,
                    }}
                  />
                ) : null;
              const artistCol = rowArtistName
                ? formatArtistFeat(rowArtistName)
                : "—";
              const releaseTitle =
                track.album_title?.trim() || liveFileReleaseTitle(track) || "";
              const releaseCol = releaseTitle || "—";
              const playCount =
                track.live_plays_count ?? track.play_occurrences?.length ?? 1;
              const playsTip = livePlaysTooltip(track);
              const showShowsCol = liveShowsViewMode !== "by-show";
              const artistBandId = track.navigate_band_id ?? null;
              const releaseId = track.navigate_release_id ?? null;
              const releaseBandId = track.navigate_band_id ?? bandId;
              const rowClass = [
                "release-tracklist__row",
                "live-shows-tracklist__row",
                active ? "active" : "",
                unavailable ? "release-tracklist__row--unavailable" : "",
              ]
                .filter(Boolean)
                .join(" ");
              const liveGlobalTrack: GlobalMusicTrack | null =
                track.play_path && !unavailable
                  ? {
                      id: track.play_path,
                      path: track.play_path,
                      title: track.title || "Track",
                      artist: rowArtistName || artistName,
                      artistId: track.navigate_band_id ?? bandId,
                      releaseId: track.navigate_release_id ?? null,
                      releaseTitle:
                        track.album_title ??
                        liveFileReleaseTitle(track) ??
                        null,
                      releaseDate:
                        track.source_release_date ??
                        track.release_date ??
                        null,
                      coverUrl: track.cover_url ?? null,
                    }
                  : null;
              const endActions = (
                <span className="live-shows-tracklist__end-actions">
                  {unavailable && youtubeQuery ? (
                    <a
                      className="setlist-tracklist__youtube-link live-shows-tracklist__youtube-end"
                      href={youtubeSearchUrl(youtubeQuery)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Search ${trackDisplayTitle(track.title)} on YouTube`}
                      title="Search on YouTube"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <TrackActionYoutubeIcon className="setlist-tracklist__youtube-icon" />
                    </a>
                  ) : (
                    <span className="release-tracklist__duration-wrap">
                      {liveGlobalTrack ? (
                        <TrackRowMoreMenu
                          track={liveGlobalTrack}
                          onAddToPlaylist={() =>
                            setPlusTrack(toTrackItem(track, index))
                          }
                        />
                      ) : null}
                      {durationLabel ? (
                        <span className="release-tracklist__duration">
                          {durationLabel}
                        </span>
                      ) : youtubeBtn ? (
                        youtubeBtn
                      ) : (
                        <span
                          className="release-tracklist__duration release-tracklist__duration--empty"
                          aria-hidden
                        />
                      )}
                    </span>
                  )}
                </span>
              );
              const artistCell =
                artistBandId && onOpenArtist && rowArtistName ? (
                  <button
                    type="button"
                    className="live-shows-tracklist__link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenArtist(artistBandId);
                    }}
                  >
                    {artistCol}
                  </button>
                ) : (
                  <span>{artistCol}</span>
                );
              const releaseCell =
                releaseId && onOpenRelease && releaseTitle ? (
                  <button
                    type="button"
                    className="live-shows-tracklist__link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenRelease(releaseBandId, releaseId);
                    }}
                  >
                    {releaseCol}
                  </button>
                ) : (
                  <span>{releaseCol}</span>
                );
              const rowInner = (
                <>
                  <span className="release-tracklist__num">{displayNumber}</span>
                  <span className="release-tracklist__title-wrap">
                    <ReleaseTrackTitle title={displayTitle} />
                  </span>
                  {liveShowsViewMode !== "by-artist" ? (
                    <span className="live-shows-tracklist__artist-col">{artistCell}</span>
                  ) : null}
                  <span className="live-shows-tracklist__album-col">{releaseCell}</span>
                  {showShowsCol ? (
                    <button
                      type="button"
                      className="live-shows-tracklist__shows-col"
                      title={playsTip}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (playsTip) window.alert(playsTip);
                      }}
                    >
                      {liveShowsCountLabel(playCount)}
                    </button>
                  ) : null}
                  {endActions}
                </>
              );
              return (
                <li key={item.id} className={`${rowClass} user-playlist-tracklist__row`}>
                  {unavailable ? (
                    <div className="release-tracklist__play release-tracklist__play--static live-shows-tracklist__play-row">
                      {rowInner}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="release-tracklist__play live-shows-tracklist__play-row"
                      onClick={() => handlePlayRow(track, item)}
                      disabled={!track.play_path}
                      aria-label={`Play ${track.title}`}
                    >
                      {rowInner}
                    </button>
                  )}
                </li>
              );
            }

            if (musicVideosMode) {
              const songTitle = trackMainTitle(track.title);
              const videoLabel = musicVideoDisplayLabel(track.video_label);
              const releaseTitle = track.album_title?.trim() || songTitle;
              const releaseId = track.navigate_release_id ?? null;
              const releaseBandId = track.navigate_band_id ?? bandId;
              const isLocal = Boolean(track.local_video_path?.trim());
              const webVideos = trackWebVideos(track).filter((v) =>
                Boolean(v.url?.trim())
              );
              return (
                <li
                  key={
                    track.local_video_path ||
                    track.video_url ||
                    `${track.title}-${index}`
                  }
                  className="release-tracklist__row music-videos-tracklist__row"
                >
                  <span className="music-videos-tracklist__num">{displayNumber}</span>
                  <button
                    type="button"
                    className="music-videos-tracklist__title-btn"
                    onClick={() => handleMusicVideoRow(track)}
                    aria-label={
                      videoLabel
                        ? `Open video ${songTitle} (${videoLabel})`
                        : `Open video ${songTitle}`
                    }
                  >
                    <span className="music-videos-tracklist__title-main">
                      {isLocal ? (
                        <IconDisc className="music-videos-tracklist__local-icon" />
                      ) : null}
                      {songTitle}
                      {videoLabel ? (
                        <span className="music-videos-tracklist__video-label">
                          ({videoLabel})
                        </span>
                      ) : null}
                    </span>
                  </button>
                  <span className="music-videos-tracklist__col music-videos-tracklist__col--release">
                    {releaseTitle && releaseId && onOpenRelease ? (
                      <button
                        type="button"
                        className="music-videos-tracklist__release-link"
                        onClick={() => onOpenRelease(releaseBandId, releaseId)}
                      >
                        {releaseTitle}
                      </button>
                    ) : (
                      releaseTitle || "—"
                    )}
                  </span>
                  <span className="music-videos-tracklist__col music-videos-tracklist__col--director">
                    {track.video_director?.trim() || "—"}
                  </span>
                  <span className="music-videos-tracklist__col music-videos-tracklist__col--year">
                    {formatVideoDateIso(track.video_release_date ?? track.video_release_year) || "—"}
                  </span>
                  {isLocal && webVideos.length > 0 ? (
                    <span className="music-videos-tracklist__col music-videos-tracklist__col--web">
                      <TrackYoutubeButton
                        videos={webVideos}
                        className="music-videos-tracklist__web-btn"
                        onBeforeOpen={onPausePlayback}
                        media={{
                          title: songTitle,
                          artist: track.artist_name || artistName || null,
                          album: track.album_title || null,
                          artworkUrl: track.cover_url || null,
                        }}
                      />
                    </span>
                  ) : isLocal ? (
                    <span className="music-videos-tracklist__col music-videos-tracklist__col--web" />
                  ) : (
                    <span
                      className="music-videos-tracklist__col music-videos-tracklist__col--web"
                      title="Web only"
                    >
                      <IconExternalLink className="music-videos-tracklist__web-only-icon" />
                    </span>
                  )}
                </li>
              );
            }

            const item = trackItems[index]!;
            const active = Boolean(track.play_path && playingPath === track.play_path);
            const unavailable = Boolean(track.unavailable || !track.play_path);
            const diskCredit =
              !unavailable && track.play_path
                ? diskCreditFromTitle(
                    track.title,
                    track.snapshot?.artist?.trim() || track.artist_name?.trim() || null
                  )
                : null;
            const displayTitle = diskCredit?.usedDiskCredit
              ? diskCredit.title
              : track.title;
            const displayArtist = diskCredit?.usedDiskCredit
              ? diskCredit.artist
              : track.snapshot?.artist?.trim() || track.artist_name?.trim() || null;
            const meta = showTrackMeta && !useMetaColumns && !showSourceReleaseColumn
              ? trackMetaLine(track, multiArtist)
              : null;
            const sourceReleaseTitle = showSourceReleaseColumn
              ? liveFileReleaseTitle(track)
              : null;
            const youtubeQuery = track.youtube_query ?? null;
            const rowClass = [
              "release-tracklist__row",
              active ? "active" : "",
              unavailable ? "release-tracklist__row--unavailable" : "",
              editMode ? "release-tracklist__row--edit" : "",
              dragIndex === index ? "dragging" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const metaNode =
              showTrackMeta && useMetaColumns ? null : showTrackMeta && !useMetaColumns ? (
                <span className="release-tracklist__track-meta">{meta}</span>
              ) : null;
            const playClass = [
              "release-tracklist__play",
              useMetaColumns ? "user-playlist-tracklist__play" : "",
              useMetaColumns && stacked ? "user-playlist-tracklist__play--compact" : "",
              snapshotMetadataMode ? "user-playlist-tracklist__play--snapshot-edit" : "",
              editMode ? "release-tracklist__play--edit user-playlist-tracklist__play--edit" : "",
              editMode && !useMetaColumns && !snapshotMetadataMode
                ? "user-playlist-tracklist__play--edit-only"
                : "",
              unavailable ? "release-tracklist__play--static" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const playCount =
              typeof track.play_count === "number" ? track.play_count : null;
            const playsTipLabel =
              playCountBubble && playCount != null
                ? `${playCount.toLocaleString()} play${playCount === 1 ? "" : "s"}`
                : null;
            const playsTipId =
              track.entry_id != null
                ? `entry-${track.entry_id}`
                : track.play_path || `idx-${index}`;
            const lead = (
              <span className="release-tracklist__lead">
                {editMode && (
                  <span className="release-tracklist__drag-handle" aria-hidden>
                    ⠿
                  </span>
                )}
                <span className="release-tracklist__num">
                  {track.entry_id != null && originalTrackNumbers?.has(track.entry_id)
                    ? originalTrackNumbers.get(track.entry_id)
                    : displayNumber}
                </span>
              </span>
            );
            const videos = unavailable ? [] : trackYoutubeVideos(track);
            const youtubeBtn =
              videos.length > 0 ? (
                <TrackYoutubeButton
                  videos={videos}
                  onBeforeOpen={onPausePlayback}
                  media={{
                    title: trackMainTitle(track.title) || track.title,
                    artist: track.artist_name || artistName || null,
                    album: track.album_title || null,
                    artworkUrl: track.cover_url || null,
                  }}
                />
              ) : null;
            const titleBlock =
              useMetaColumns || snapshotMetadataMode ? (
              <span
                className={`user-playlist-tracklist__title-col${
                  stacked && useMetaColumns ? " user-playlist-tracklist__title-col--stacked" : ""
                }`}
              >
                <span className="user-playlist-tracklist__title-main">
                  {playsTipLabel ? (
                    <span
                      className="user-playlist-tracklist__plays-tip"
                      onMouseEnter={(e) =>
                        openPlaysTip(playsTipId, playsTipLabel, e.currentTarget)
                      }
                      onMouseLeave={hidePlaysTip}
                      onTouchStart={(e) =>
                        openPlaysTip(
                          playsTipId,
                          playsTipLabel,
                          e.currentTarget,
                          2200
                        )
                      }
                    >
                      <ReleaseTrackTitle
                        title={displayTitle}
                        billboard={false}
                        hidePerformer={hidePerformer}
                        hideCoverArtist={hideCoverArtist}
                      />
                    </span>
                  ) : (
                    <ReleaseTrackTitle
                      title={displayTitle}
                      billboard={false}
                      hidePerformer={hidePerformer}
                      hideCoverArtist={hideCoverArtist}
                    />
                  )}
                  {track.snapshot?.explicit ? (
                    <span
                      className="user-playlist-tracklist__explicit"
                      title="Explicit"
                      aria-label="Explicit"
                    >
                      E
                    </span>
                  ) : null}
                  {!unavailable ? youtubeBtn : null}
                </span>
                {stacked && useMetaColumns && displayArtist ? (
                  <span className="user-playlist-tracklist__title-artist">
                    {track.navigate_band_id && onOpenArtist ? (
                      <button
                        type="button"
                        className="live-shows-tracklist__link user-playlist-tracklist__link"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenArtist(track.navigate_band_id!);
                        }}
                      >
                        {formatArtistFeat(displayArtist)}
                      </button>
                    ) : (
                      formatArtistFeat(displayArtist)
                    )}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="release-tracklist__title-cluster">
                <span className="release-tracklist__title-wrap">
                  <ReleaseTrackTitle
                    title={displayTitle}
                    billboard={stacked}
                    hidePerformer={hidePerformer}
                    hideCoverArtist={hideCoverArtist}
                  />
                  {metaNode}
                </span>
                {youtubeBtn}
              </span>
            );
            const artistCol =
              useMetaColumns && !stacked ? (
              <span className="user-playlist-tracklist__col user-playlist-tracklist__col--artist">
                {multiArtist && displayArtist ? (
                  track.navigate_band_id && onOpenArtist ? (
                    <button
                      type="button"
                      className="live-shows-tracklist__link user-playlist-tracklist__link"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenArtist(track.navigate_band_id!);
                      }}
                    >
                      {formatArtistFeat(displayArtist)}
                    </button>
                  ) : (
                    formatArtistFeat(displayArtist)
                  )
                ) : (
                  ""
                )}
              </span>
            ) : null;
            const albumCol =
              useMetaColumns && !stacked ? (
              <span className="user-playlist-tracklist__col user-playlist-tracklist__col--album">
                {(() => {
                  const albumLabel =
                    (!unavailable && track.album_title?.trim()) ||
                    track.snapshot?.album?.trim() ||
                    track.album_title?.trim() ||
                    "—";
                  const releaseId = track.navigate_release_id ?? null;
                  const releaseBandId = track.navigate_band_id ?? bandId;
                  if (
                    albumLabel !== "—" &&
                    releaseId &&
                    onOpenRelease &&
                    releaseBandId
                  ) {
                    return (
                      <button
                        type="button"
                        className="live-shows-tracklist__link user-playlist-tracklist__link"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenRelease(releaseBandId, releaseId);
                        }}
                      >
                        {albumLabel}
                      </button>
                    );
                  }
                  return albumLabel;
                })()}
              </span>
            ) : null;
            const yearCol =
              useMetaColumns && !stacked ? (
              <span className="user-playlist-tracklist__col user-playlist-tracklist__col--year">
                {userPlaylistTrackYear(track) || "—"}
              </span>
            ) : null;
            const durationLabel = formatTrackDuration(track);
            const globalTrack: GlobalMusicTrack | null = track.play_path
              ? {
                  id: track.play_path,
                  path: track.play_path,
                  title: track.title || "Track",
                  artist: track.artist_name ?? artistName,
                  artistId: track.navigate_band_id ?? bandId,
                  releaseId: track.navigate_release_id ?? null,
                  releaseTitle:
                    track.album_title ?? track.source_release_title ?? null,
                  releaseDate:
                    track.source_release_date ??
                    track.release_date ??
                    track.source_display_date ??
                    null,
                  coverUrl: track.cover_url ?? null,
                }
              : null;
            const durationCell = (
              <span className="release-tracklist__duration-wrap">
                {globalTrack && !unavailable ? (
                  <TrackRowMoreMenu
                    track={globalTrack}
                    onAddToPlaylist={() =>
                      setPlusTrack(toTrackItem(track, index))
                    }
                  />
                ) : null}
                <span
                  className={`release-tracklist__duration${
                    !durationLabel ? " release-tracklist__duration--empty" : ""
                  }`}
                >
                  {durationLabel ?? ""}
                </span>
              </span>
            );
            const removeCell =
              editMode && track.entry_id ? (
                <button
                  type="button"
                  className="release-tracklist__remove-track"
                  aria-label={`Remove ${track.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRemoveTrack(track.entry_id);
                  }}
                >
                  ×
                </button>
              ) : (
                <span className="release-tracklist__remove-track release-tracklist__remove-track--empty" aria-hidden />
              );
            const rowActions = (
              <span className="release-tracklist__row-actions">
                {unavailable && youtubeQuery ? (
                  <a
                    className="setlist-tracklist__youtube-link"
                    href={youtubeSearchUrl(youtubeQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Search ${trackDisplayTitle(track.title)} on YouTube`}
                    title="Search on YouTube"
                  >
                    <TrackActionYoutubeIcon className="setlist-tracklist__youtube-icon" />
                  </a>
                ) : (
                  <span className="setlist-tracklist__youtube-link setlist-tracklist__youtube-link--empty" aria-hidden />
                )}
                {unavailable && userPlaylistId && track.entry_id ? (
                  <button
                    type="button"
                    className="release-tracklist__find-disk"
                    title="Find on disk"
                    aria-label="Find on disk"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFindInDisk(track);
                    }}
                  >
                    <TrackActionSearchIcon className="setlist-tracklist__youtube-icon" />
                  </button>
                ) : (
                  <span className="release-tracklist__find-disk release-tracklist__find-disk--empty" aria-hidden />
                )}
              </span>
            );
            const trailingCell =
              editMode && track.entry_id ? (
                removeCell
              ) : unavailable ? (
                <span className="user-playlist-tracklist__trailing">
                  {rowActions}
                </span>
              ) : (
                <span className="user-playlist-tracklist__trailing">
                  {durationCell}
                </span>
              );
            const rowContent = snapshotMetadataMode ? (
              <>
                {lead}
                {titleBlock}
                {userPlaylistId ? (
                  <SnapshotMetadataCells
                    track={track}
                    userPlaylistId={userPlaylistId}
                    knownGenres={subgenreNames}
                    onSaved={onTracksChanged}
                  />
                ) : null}
              </>
            ) : useMetaColumns ? (
              <>
                {lead}
                {titleBlock}
                {artistCol}
                {albumCol}
                {yearCol}
              </>
            ) : (
              <>
                {lead}
                {titleBlock}
                {sourceReleaseTitle ? (
                  <span className="live-story-tracklist__source-col">
                    <span className="live-story-tracklist__source-title">
                      {sourceReleaseTitle}
                    </span>
                  </span>
                ) : showSourceReleaseColumn ? (
                  <span className="live-story-tracklist__source-col live-story-tracklist__source-col--empty" aria-hidden />
                ) : null}
                {unavailable ? rowActions : null}
                {!unavailable && !editMode && removeCell}
              </>
            );
            return (
              <li
                key={item.id}
                className={`${rowClass} user-playlist-tracklist__row`}
                draggable={editMode && Boolean(track.entry_id)}
                onDragStart={() => setDragIndex(index)}
                onDragEnd={() => setDragIndex(null)}
                onDragOver={(e) => {
                  if (editMode) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleDrop(index);
                }}
              >
                {unavailable || editMode || snapshotMetadataMode ? (
                  useMetaColumns && !editMode && !snapshotMetadataMode ? (
                    <div className="release-tracklist__row-inner">
                      <div className={playClass}>{rowContent}</div>
                      {trailingCell}
                    </div>
                  ) : (
                    <div className={playClass}>
                      {rowContent}
                      {editMode || snapshotMetadataMode ? trailingCell : null}
                    </div>
                  )
                ) : (
                  <div className="release-tracklist__row-inner">
                    <button
                      type="button"
                      className={playClass}
                      onClick={() => handlePlayRow(track, item)}
                      disabled={!track.play_path}
                      aria-label={`Play ${track.title}`}
                    >
                      {rowContent}
                    </button>
                    {useMetaColumns ? trailingCell : durationCell}
                  </div>
                )}
              </li>
            );
    };

    const tracklistRows = tracks.map((track, index) =>
      renderPlaylistTrackRow(track, index, index + 1)
    );

    const liveShowsLayoutClass =
      liveShowsViewMode === "by-artist"
        ? " live-shows-tracklist--by-artist"
        : liveShowsViewMode === "all-tracks"
          ? " live-shows-tracklist--all-tracks"
          : " live-shows-tracklist--by-show";

    const sectionTracklistBody =
      sections && sections.length > 0 ? (
        <>
          {useLiveShowsColumns ? columnHeader : null}
          {sections.map((section) => {
          const open = expandedSectionId === section.id;
          const eventBandId =
            typeof section.band_id === "number" && section.band_id > 0
              ? section.band_id
              : bandId > 0
                ? bandId
                : null;
          const eventTourSlug = section.tour_slug?.trim() || null;
          const eventShowSlug = section.show_slug?.trim() || null;
          const canGoToEvent =
            Boolean(
              liveShowsMode &&
                liveShowsViewMode === "by-show" &&
                onOpenShow &&
                eventBandId &&
                eventTourSlug &&
                eventShowSlug
            );
          return (
          <section key={section.id} className="release-tracklist__edition-block live-story-tracklist__section">
            <div
              className={`live-shows-tracklist__section-head${
                open ? " is-open" : ""
              }${canGoToEvent ? " live-shows-tracklist__section-head--event" : ""}`}
            >
              <button
                type="button"
                className={`release-tracklist__edition-title series-season-block__header${
                  open ? " is-open" : ""
                }`}
                onClick={() =>
                  setExpandedSectionId((prev) =>
                    prev === section.id ? null : section.id
                  )
                }
                aria-expanded={open}
              >
                <span className="release-tracklist__edition-name">
                  {liveShowsMode && liveShowsViewMode === "by-artist" ? (
                    <>
                      {section.title}
                      <span className="live-shows-tracklist__artist-count">
                        {" "}
                        · {section.tracks.length}{" "}
                        {section.tracks.length === 1 ? "track" : "tracks"}
                      </span>
                    </>
                  ) : (
                    section.title
                  )}
                </span>
                {section.display_date ? (
                  <span className="release-tracklist__title-suffix release-tracklist__edition-date">
                    {section.display_date}
                  </span>
                ) : null}
              </button>
              {canGoToEvent ? (
                <button
                  type="button"
                  className="live-shows-tracklist__go-event"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!eventBandId || !eventTourSlug || !eventShowSlug) return;
                    onOpenShow?.({
                      bandId: eventBandId,
                      tourSlug: eventTourSlug,
                      showSlug: eventShowSlug,
                      bandName: section.band_name ?? null,
                    });
                  }}
                >
                  Go to event
                </button>
              ) : null}
            </div>
            <MsDisclosure open={open}>
            <ol
              className={`release-tracklist__tracks live-story-tracklist__tracks${
                liveShowsMode ? ` live-shows-tracklist__tracks live-shows-tracklist${liveShowsLayoutClass}` : ""
              }`}
            >
              {section.tracks.map((track, sectionIndex) => {
                const index =
                  track.play_path != null
                    ? (trackIndexByPath.get(track.play_path) ?? sectionIndex)
                    : sectionIndex;
                return renderPlaylistTrackRow(track, index, sectionIndex + 1);
              })}
            </ol>
            </MsDisclosure>
          </section>
          );
        })}
        </>
      ) : null;

    const tracklistBody = (
      <div className="release-tracklist__content">
        {editMode && userPlaylistId && (
          <div className="user-playlist-edit__search-wrap">
            <input
              type="search"
              className="user-playlist-edit__search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search library to add tracks…"
              autoComplete="off"
            />
            {searchBusy && searchQuery.trim() && (
              <p className="muted user-playlist-edit__result-meta" style={{ padding: "0.35rem 0" }}>
                Searching…
              </p>
            )}
            {!searchBusy && searchResults.length > 0 && (
              <div className="user-playlist-edit__results ms-scrollbar">
                {searchResults.map((hit) => (
                  <button
                    key={hit.path}
                    type="button"
                    className="user-playlist-edit__result"
                    disabled={addingPath === hit.path}
                    onClick={() => void handleAddSearchHit(hit)}
                  >
                    {hit.title}
                    <span className="user-playlist-edit__result-meta">
                      {hit.artist_name}
                      {hit.album_title ? ` · ${hit.album_title}` : ""}
                      {hit.year ? ` · ${hit.year}` : ""}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {sectionTracklistBody ?? (
          <ol
            className={`release-tracklist__tracks${
              liveShowsMode
                ? ` live-shows-tracklist__tracks live-shows-tracklist${liveShowsLayoutClass}`
                : ""
            }${
              showSourceReleaseColumn ? " live-story-tracklist__tracks" : ""
            }`}
          >
            {columnHeader}
            {tracklistRows}
          </ol>
        )}
      </div>
    );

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
              onClick={() => void loadLyricsForTrack(lyricsTrack, { switchView: false, retry: true })}
              disabled={lyricsLoading}
              title="Retry"
              aria-label="Retry"
            >
              <TrackActionRetryIcon className="release-tracklist__lyrics-retry-icon" />
            </button>
          )}
          {!lyricsLoading && syncedLyrics && (
            <LyricsStatusBadge synced iconOnly={compactLyricsHead} title="Timestamped synced lyrics" />
          )}
          {!lyricsLoading && lyricsText && !syncedLyrics && (
            <LyricsStatusBadge synced={false} iconOnly={compactLyricsHead} title="Lyrics without timestamps" />
          )}
        </div>
      </div>
    ) : null;

    const versionsTitle = versionsTrack
      ? `${parseTrackPanelMeta(versionsTrack.title).mainTitle} Versions`
      : "Versions";

    return (
      <div
        className={`release-tracklist${stacked ? " release-tracklist--stacked" : ""}${
          rightView === "lyrics" ? " release-tracklist--lyrics" : ""
        }${
          editMode ? " release-tracklist--edit-mode" : ""
        }${
          liveShowsMode ? " live-shows-tracklist" : ""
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
              <div className="release-tracklist__subview-head">
                <button
                  type="button"
                  className="release-tracklist__back"
                  onClick={handleBack}
                  aria-label="Back to tracklist"
                >
                  <ChevronIcon direction="left" />
                </button>
                <h2 className="release-tracklist__subview-title">{versionsTitle}</h2>
              </div>
              <div className="release-tracklist__content">
                {versionsLoading && <p className="muted">Loading versions…</p>}
                {versionsError && <p className="error">{versionsError}</p>}
                {!versionsLoading && !versionsError && versions.length === 0 && (
                  <p className="muted">No alternate versions found.</p>
                )}
                {versions.length > 0 && (
                  <ol className="release-tracklist__tracks">
                    {versions.map((v, i) => {
                      const active = playingPath === v.play_path;
                      const sourceTrack = trackByPath.get(versionsTrack?.play_path ?? "");
                      const playVersion = () => {
                        const source = versionSourceFromVersionItem(
                          v,
                          versionsTrack?.play_path ?? null
                        );
                        onPlay(v.play_path, v.title, {
                          cover_url: v.cover_url,
                          cover_animation_url: v.cover_animation_url,
                          canvas_url: v.canvas_url,
                          disc_url: v.disc_url,
                          background_layers: v.background_layers,
                        });
                        onPanelActionsChange?.({
                          track: {
                            id: v.play_path,
                            number: i + 1,
                            title: v.title,
                            play_path: v.play_path,
                            duration: v.duration ?? null,
                            duration_sec: null,
                            has_lrc: false,
                            has_synced_lrc: false,
                            is_link: false,
                            cover_url: v.cover_url,
                            navigate_release_id:
                              v.navigate_release_id ??
                              sourceTrack?.navigate_release_id ??
                              null,
                          },
                          showLyrics: true,
                          showVersions: false,
                          panelDateIso: v.date_iso ?? source?.date_iso ?? null,
                          versionSource: source,
                        });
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
                            <ReleaseTrackTitle
                              title={v.title}
                              billboard={stacked}
                              hidePerformer={hidePerformer}
                            />
                          </button>
                          {v.duration ? (
                            <span className="release-tracklist__duration">
                              {v.duration}
                            </span>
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
                )}
              </div>
            </>
          )}
        </div>

        {plusTrack && (
          <ReleaseAddToPlaylistModal
            track={plusTrack}
            artistName={
              plusTrack.play_path
                ? (trackByPath.get(plusTrack.play_path)?.artist_name ?? artistName)
                : artistName
            }
            releaseTitle={plusTrack.source_album_title ?? ""}
            onClose={() => setPlusTrack(null)}
          />
        )}

        {findModalTrack && userPlaylistId && findModalTrack.entry_id != null && (
          <FindInDiskModal
            playlistId={userPlaylistId}
            entryId={findModalTrack.entry_id}
            trackTitle={trackDisplayTitle(findModalTrack.title)}
            onClose={() => setFindModalTrack(null)}
            onLinked={() => {
              setFindModalTrack(null);
              onTracksChanged?.();
            }}
          />
        )}

        {playsTip
          ? createPortal(
              <span
                className="user-playlist-tracklist__plays-bubble"
                role="tooltip"
                style={{ left: playsTip.left, top: playsTip.top }}
              >
                {playsTip.label}
              </span>,
              document.body
            )
          : null}
      </div>
    );
  }
);

export default SystemPlaylistTracklist;
