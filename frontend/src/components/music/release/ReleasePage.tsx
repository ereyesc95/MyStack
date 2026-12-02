import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  fetchReleaseLyrics,
  fetchReleaseOverview,
  fetchReleaseTracklist,
  fetchReleaseYoutubeCandidates,
  fetchStaffRoles,
  fetchTrackSourceArt,
  addReleaseStaffMember,
  removeReleaseStaffMember,
  patchReleaseStaffMember,
  refreshReleaseMetadata,
  resolveArtistName,
  searchArtistReleases,
} from "../../../api";
import {
  clearReleaseNavStack,
  clearReleaseReferrer,
  getReleaseReferrer,
  popReleaseNavStack,
  pushReleaseNavStack,
  releaseNavStackDepth,
  pushArtistRoute,
  type ReleaseTab,
} from "../../../musicRoute";
import {
  clearReleasePlayerActionActive,
  consumeReleasePlayerAction,
  matchReleasePlayerAction,
  subscribeReleasePlayerAction,
} from "../../../releasePlayerActions";
import { getArtistEntryReferrer } from "../../../artistEntry";
import {
  applyMediaTheme,
  beginAdaptivePageSession,
  clearMediaTheme,
  colorsFromImageUrl,
} from "../../../mediaTheme";
import {
  getCachedOverview,
} from "../../../overviewCache";
import {
  getCachedReleaseOverview,
  setCachedReleaseOverview,
} from "../../../releaseOverviewCache";
import {
  getCachedReleaseTracklist,
  prefetchReleaseTracklist,
} from "../../../releaseTracklistCache";
import {
  getCachedReleaseGallery,
  prefetchReleaseGallery,
} from "../../../releaseGalleryCache";
import {
  getCachedTrackCredits,
  prefetchTrackCredits,
} from "../../../releaseTrackCreditsCache";
import {
  isMobileLandscapeLayout,
  isMobilePortraitLayout,
  isPhoneLayout,
  useDeviceLayout,
  isTabletLayout,
} from "../../../usePhoneLayout";
import type {
  LineupMember,
  ReleaseNeighbor,
  ReleaseOverview,
  ReleaseTrackItem,
  ReleaseTracklist as ReleaseTracklistPayload,
} from "../../../types";
import { formatTrackDate } from "../../../formatDate";
import { isVideoMediaUrl as isVideoMedia } from "../../../isVideoMediaUrl";
import { isReleaseId, slugMatch } from "../../../routeSlug";
import { rememberReleaseSlug, releaseIdFromSlug } from "../../../routeEntityCache";
import AppMenu from "../../AppMenu";
import ConfirmDialog from "../../ConfirmDialog";
import FirstLoadNavSlot from "../../FirstLoadNavSlot";
import MsDisclosure from "../../MsDisclosure";
import TopBarTitle from "../../TopBarTitle";
import { useFirstLoadIntro } from "../../../useFirstLoadIntro";
import { IconPanelArt, IconVisualizer, IconZoom } from "../../MenuIcons";
import MediaInlineSearch from "../MediaInlineSearch";
import ArtistMemberModal from "../artist/ArtistMemberModal";
import NotInLibraryDialog from "../artist/NotInLibraryDialog";
import ReleaseAboutEditModal from "./ReleaseAboutEditModal";
import ModalPortal from "../../ModalPortal";
import ReleaseVideoSetModal from "./ReleaseVideoSetModal";
import ReleaseLyricsSetModal from "./ReleaseLyricsSetModal";
import ReleaseFileTagsModal from "./ReleaseFileTagsModal";
import { invalidateWordCloud } from "../../../wordCloudInvalidation";
import ReleaseVideoFetchModal, {
  type YoutubeFetchItem,
} from "./ReleaseVideoFetchModal";
import { warmMusicStreamForPath } from "../../../musicStreamUrl";
import { preloadImages } from "../../../preloadMedia";
import {
  getGlobalMusicAudioElement,
  getGlobalMusicSnapshot,
  globalMusicPause,
  globalMusicPlayFrom,
  globalMusicToggle,
  globalMusicToggleVisualizer,
  subscribeGlobalMusic,
  type GlobalMusicTrack,
} from "../../../globalMusicPlayer";
import { setSharedPlaybackMeta } from "../../../sharedMiniAudio";
import MediaBeatFx from "../MediaBeatFx";
import MediaBeatFrame from "../MediaBeatFrame";
import { useBeatPulse } from "../../../useBeatPulse";
import ReleaseGallery, { type ReleaseGalleryTab } from "./ReleaseGallery";
import GalleryViewerModal, {
  type GalleryViewerItem,
} from "../artist/GalleryViewerModal";
import {
  ReleasePhotocardGroup,
  type ReleasePhotocardSet,
} from "./ReleasePhotocard";
import { fitOverviewPhotocards } from "../../../fitOverviewPhotocards";
import { openArtistByName } from "../artist/openArtistByName";
import ReleaseTracklist, {
  type ReleaseMobileTrackView,
  type ReleasePlaybackArt,
  type ReleaseTracklistHandle,
  clearReleaseTracklistCache,
} from "./ReleaseTracklist";
import {
  ChevronIcon,
  DEFAULT_DISC_URL,
  DEFAULT_LABEL_URL,
  VARIOUS_ARTISTS_BAND_ID,
  parseTrackPanelMeta,
  isAdaptationLine,
  writerSearchUrl,
} from "./releaseTrackPanelMeta";
const TABS: { id: ReleaseTab; label: string }[] = [
  { id: "overview", label: "OVERVIEW" },
  { id: "tracklist", label: "TRACKLIST" },
  { id: "gallery", label: "GALLERY" },
];

/** Leaf Audio embed: Tracklist first so the soundtrack plays immediately. */
const EMBEDDED_TABS: { id: ReleaseTab; label: string }[] = [
  { id: "tracklist", label: "TRACKLIST" },
  { id: "overview", label: "OVERVIEW" },
  { id: "gallery", label: "GALLERY" },
];

function releaseTracklistHasTracks(data: ReleaseTracklistPayload | null): boolean {
  if (!data?.editions?.length) return false;
  for (const edition of data.editions) {
    for (const group of edition.groups || []) {
      if ((group.tracks || []).length > 0) return true;
    }
    for (const version of edition.versions || []) {
      for (const group of version.groups || []) {
        if ((group.tracks || []).length > 0) return true;
      }
    }
  }
  return false;
}

function normalizePlaybackArt(art: ReleasePlaybackArt): ReleasePlaybackArt {
  return {
    cover_url: art.cover_url ?? null,
    cover_back_url: art.cover_back_url ?? null,
    cover_animation_url: art.cover_animation_url ?? null,
    canvas_url: art.canvas_url ?? null,
    disc_url: art.disc_url ?? null,
    logo_url: art.logo_url ?? null,
    group_kind: art.group_kind ?? null,
    background_layers: art.background_layers ?? [],
  };
}

/** Self-released labels omit the "Distributed by" prefix in the left panel. */
function isSelfReleasedLabel(label: string | null | undefined): boolean {
  const low = (label || "").toLowerCase().replace(/[_-]+/g, " ").trim();
  return low === "self released" || low.startsWith("self released ");
}

type Props = {
  bandId: number;
  releaseId: string;
  tab: ReleaseTab;
  userId?: number;
  onBack: () => void;
  onOpenArtist: (id: number) => void;
  onBrowseArtistAudio: (
    id: number,
    category: string,
    options?: { compilationBoxSetsOnly?: boolean }
  ) => void;
  onOpenRelease: (
    bandId: number,
    releaseId: string,
    tab?: "overview" | "tracklist" | "gallery"
  ) => void;
  onOpenCatalogProducer?: (producerName: string) => void;
  onOpenCatalogLabel?: (labelName: string) => void;
  onOpenCatalogSubgenre?: (subgenreId: number, subgenreName?: string) => void;
  onTab: (tab: ReleaseTab) => void;
  onImport: () => void;
  onSync: () => void;
  onChooseSource?: () => void;
  isAdmin?: boolean;
  onSwitchProfile?: () => void;
  onEditProfile?: () => void;
  onBackToSeries?: (
    franchiseId: string,
    subseriesId?: string,
    restore?: { tab?: "home" | "catalog"; letter?: string }
  ) => void;
  onBackToMovies?: (
    franchiseId: string,
    restore?: { tab?: "home" | "catalog"; letter?: string },
    filmId?: string,
    filmTitle?: string
  ) => void;
  onBackToBooks?: (
    franchiseId: string,
    restore?: { tab?: "home" | "catalog"; letter?: string },
    bookId?: string
  ) => void;
  onBackToGames?: (
    franchiseId: string,
    restore?: { tab?: "home" | "catalog"; letter?: string },
    gameId?: string
  ) => void;
  onBackToHobbies?: (collectionId?: number) => void;
  onBackToHome?: () => void;
  onBackToCatalog?: () => void;
  onBackToCollection?: () => void;
  /** Render inside a leaf/franchise Audio tab (parent owns top chrome / tabs / menu). */
  embedded?: boolean;
  /** Escape hatch → full Music release route. */
  onGoToReleasePage?: () => void;
  /** Report tabs + admin actions so the leaf AppMenu / subbar can host them. */
  onEmbedChromeChange?: (chrome: EmbeddedReleaseChrome | null) => void;
};

export type EmbeddedReleaseChrome = {
  tabs: { id: ReleaseTab; label: string }[];
  tab: ReleaseTab;
  onTab: (tab: ReleaseTab) => void;
  admin: EmbeddedReleaseAdmin | null;
};

export type EmbeddedReleaseAdmin = {
  onEditAbout: () => void;
  onAddMember: () => void;
  onRefreshMetadata: () => void;
  onFetchLyrics: () => void;
  onSetLyrics: () => void;
  onFetchVideos: () => void;
  onSetVideo: () => void;
  onWriteFileTags?: () => void;
  onRefreshTracklist: () => void;
  refreshIncludeBio: boolean;
  onRefreshIncludeBioChange: (v: boolean) => void;
};

function ReleaseNeighborLink({
  neighbor,
  direction,
  onClick,
}: {
  neighbor: ReleaseNeighbor;
  direction: "prev" | "next";
  onClick: () => void;
}) {
  const compact = neighbor.title.length > 18;
  return (
    <button
      type="button"
      className={`release-page__neighbor release-page__neighbor--${direction}${
        compact ? " release-page__neighbor--compact" : ""
      }`}
      onClick={onClick}
      title={neighbor.title}
    >
      {direction === "prev" && (
        <span className="release-page__neighbor-arrow" aria-hidden>
          <ChevronIcon direction="left" />
        </span>
      )}
      <span className="release-page__neighbor-text">{neighbor.title}</span>
      {direction === "next" && (
        <span className="release-page__neighbor-arrow" aria-hidden>
          <ChevronIcon direction="right" />
        </span>
      )}
    </button>
  );
}

function FeaturedArtistCard({
  artist,
  onSelect,
}: {
  artist: NonNullable<ReleaseOverview["featured_artists"]>[number];
  onSelect: () => void;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const photoUrl = artist.photo_url ?? artist.icon_url ?? artist.logo_url;
  const showPhoto = photoUrl && !photoFailed;
  return (
    <button
      type="button"
      className="release-lineup-card release-lineup-card--featured-artist"
      onClick={onSelect}
    >
      <span className="release-lineup-card__photo">
        {showPhoto ? (
          <img src={photoUrl!} alt="" onError={() => setPhotoFailed(true)} />
        ) : (
          <span className="release-lineup-card__initials">
            {artist.name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </span>
      <span className="release-lineup-card__name">{artist.name}</span>
    </button>
  );
}

function LineupMiniCard({
  member,
  onSelect,
}: {
  member: LineupMember;
  onSelect: (id: number) => void;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = member.photo_url && !photoFailed;
  return (
    <button
      type="button"
      className="release-lineup-card"
      onClick={() => onSelect(member.id)}
    >
      <span className="release-lineup-card__photo">
        {showPhoto ? (
          <img
            src={member.photo_url!}
            alt=""
            className="lineup-photo-image"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <span className="release-lineup-card__initials">
            {member.name.slice(0, 2).toUpperCase()}
          </span>
        )}
        {member.signature_url && (
          <img
            src={member.signature_url}
            alt=""
            className="lineup-signature-overlay"
          />
        )}
      </span>
      <span className="release-lineup-card__name">{member.name}</span>
      {member.roles?.length ? (
        <span className="release-lineup-card__roles">
          {member.roles.join(" · ")}
        </span>
      ) : null}
    </button>
  );
}

type PanelVersionSource = {
  album_title: string;
  navigate_release_id: string;
  navigate_band_id?: number;
  date_iso?: string | null;
  display_date?: string | null;
  is_single?: boolean;
} | null;

function tracksEqual(
  a: ReleaseTrackItem | null | undefined,
  b: ReleaseTrackItem | null | undefined
): boolean {
  if (a === b) return true;
  if (!a || !b) return !a && !b;
  return a.id === b.id && a.play_path === b.play_path;
}

function versionSourcesEqual(
  a: PanelVersionSource | undefined,
  b: PanelVersionSource | undefined
): boolean {
  if (a === b) return true;
  if (!a || !b) return !a && !b;
  return (
    a.album_title === b.album_title &&
    a.navigate_release_id === b.navigate_release_id &&
    a.navigate_band_id === b.navigate_band_id &&
    a.date_iso === b.date_iso &&
    a.display_date === b.display_date &&
    a.is_single === b.is_single
  );
}

function formatFetchError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (!raw || raw === "Internal Server Error") {
    return `${fallback}. The lyrics service may be slow or unavailable — try again in a moment.`;
  }
  try {
    const parsed = JSON.parse(raw) as { detail?: string; error?: string };
    if (parsed.error) return parsed.error;
    if (parsed.detail) return String(parsed.detail);
  } catch {
    /* plain text */
  }
  return raw;
}

export default function ReleasePage({
  bandId,
  releaseId,
  tab,
  userId,
  onBack,
  onOpenArtist,
  onBrowseArtistAudio,
  onOpenRelease,
  onOpenCatalogProducer,
  onOpenCatalogLabel,
  onOpenCatalogSubgenre,
  onTab,
  onImport,
  onSync,
  onChooseSource,
  isAdmin,
  onSwitchProfile,
  onEditProfile,
  onBackToSeries,
  onBackToMovies,
  onBackToBooks,
  onBackToGames,
  onBackToHobbies,
  onBackToHome,
  onBackToCatalog,
  onBackToCollection,
  embedded = false,
  onEmbedChromeChange,
}: Props) {
  const layout = useDeviceLayout();
  const mobilePortrait = isMobilePortraitLayout(layout);
  const tabletPortrait = layout === "tablet-portrait";
  /** Banner panel: phone portrait + tablet portrait (matches series subseries). */
  const bannerLayout = mobilePortrait || tabletPortrait;
  const stacked = bannerLayout;
  const mobileLandscape = isMobileLandscapeLayout(layout);
  const isPhone = isPhoneLayout(layout);
  const [data, setData] = useState<ReleaseOverview | null>(() =>
    getCachedReleaseOverview(bandId, releaseId)
  );
  const [error, setError] = useState<string | null>(null);
  const [playingPath, setPlayingPath] = useState<string | null>(null);
  const [nowPlayingTitle, setNowPlayingTitle] = useState<string | null>(null);
  const [mobileTrackView, setMobileTrackView] =
    useState<ReleaseMobileTrackView>("tracks");
  const [overviewDescExpanded, setOverviewDescExpanded] = useState(false);
  const [moreInfoOpen, setMoreInfoOpen] = useState(false);
  const [galleryTab, setGalleryTab] = useState<ReleaseGalleryTab>("artwork");
  const [galleryTabsMeta, setGalleryTabsMeta] = useState<
    { id: ReleaseGalleryTab; label: string; count: number }[]
  >([]);
  const [showGalleryTab, setShowGalleryTab] = useState(() => {
    const cached = getCachedReleaseGallery(bandId, releaseId);
    return Boolean(
      cached &&
        (cached.artwork.length > 0 ||
          cached.photos.length > 0 ||
          cached.extras.length > 0)
    );
  });
  const [showTracklistTab, setShowTracklistTab] = useState(() => {
    if (releaseTracklistHasTracks(getCachedReleaseTracklist(bandId, releaseId))) {
      return true;
    }
    const ov = isReleaseId(releaseId)
      ? getCachedReleaseOverview(bandId, releaseId)
      : null;
    if (ov?.has_tracklist === true) return true;
    if (ov?.has_tracklist === false) return false;
    // No definitive hint yet — show with Overview/Gallery; refine after fetch.
    return true;
  });
  const [tracklistVisibilityReady, setTracklistVisibilityReady] = useState(() =>
    getCachedReleaseTracklist(bandId, releaseId) != null
  );
  const [aboutEditOpen, setAboutEditOpen] = useState(false);
  const [videoSetOpen, setVideoSetOpen] = useState(false);
  const [lyricsSetOpen, setLyricsSetOpen] = useState(false);
  const [fileTagsOpen, setFileTagsOpen] = useState(false);
  const [videoFetchOpen, setVideoFetchOpen] = useState(false);
  const [coverViewerIndex, setCoverViewerIndex] = useState<number | null>(null);
  const [coverViewerItems, setCoverViewerItems] = useState<GalleryViewerItem[]>([]);
  const [lyricsFetchConfirmOpen, setLyricsFetchConfirmOpen] = useState(false);
  const [videoFetchItems, setVideoFetchItems] = useState<YoutubeFetchItem[]>([]);
  const [busy, setBusy] = useState("");
  const [refreshWiki, setRefreshWiki] = useState(true);
  const [playbackArt, setPlaybackArt] = useState<ReleasePlaybackArt | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);
  const [panelBgRevealed, setPanelBgRevealed] = useState(false);
  const [panelRevealLinger, setPanelRevealLinger] = useState(false);
  /** Ignore panel :hover peek until pointer leaves after enabling reveal. */
  const [panelRevealHoverSuppressed, setPanelRevealHoverSuppressed] =
    useState(false);
  const panelRevealLingerTimer = useRef<number | null>(null);
  const [coverFadeFrom, setCoverFadeFrom] = useState<{
    url: string;
    video: boolean;
  } | null>(null);
  const coverShownRef = useRef<string | null>(null);
  const [coverFlipped, setCoverFlipped] = useState(false);
  const [bannerFlipped, setBannerFlipped] = useState(false);
  const [trackPhotocards, setTrackPhotocards] = useState<
    ReleaseOverview["photocards"] | null
  >(null);
  const [trackWriters, setTrackWriters] = useState<string[]>([]);
  const [, setActiveTrack] = useState<ReleaseTrackItem | null>(null);
  const [panelActionTrack, setPanelActionTrack] = useState<ReleaseTrackItem | null>(null);
  const [panelDateIso, setPanelDateIso] = useState<string | null>(null);
  const [versionSource, setVersionSource] = useState<{
    album_title: string;
    navigate_release_id: string;
    navigate_band_id?: number;
    date_iso?: string | null;
    display_date?: string | null;
    is_single?: boolean;
  } | null>(null);
  const [lineupMemberId, setLineupMemberId] = useState<number | null>(null);
  const [bottomTab, setBottomTab] = useState<"lineup" | "staff" | "singles">(
    "singles"
  );
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<{
    id: string;
    name: string;
    photo_url?: string | null;
    roles?: string[];
  } | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffPhoto, setStaffPhoto] = useState("");
  const [staffRolesText, setStaffRolesText] = useState("");
  const [staffRoleOpts, setStaffRoleOpts] = useState<
    { name: string; type: string }[]
  >([]);
  const [staffRoleMenuOpen, setStaffRoleMenuOpen] = useState(false);
  const [staffBusy, setStaffBusy] = useState(false);
  const [externalArtist, setExternalArtist] = useState<{
    name: string;
    urls: Record<string, string>;
  } | null>(null);
  const tracklistRef = useRef<ReleaseTracklistHandle>(null);
  const sourceArtCacheRef = useRef<
    Map<
      string,
      {
        playback: ReleasePlaybackArt;
        photocards: ReleaseOverview["photocards"] | null;
      }
    >
  >(new Map());
  const canvasVideoRef = useRef<HTMLVideoElement>(null);
  const overviewTopRef = useRef<HTMLDivElement>(null);
  const overviewDescRef = useRef<HTMLDivElement>(null);
  const overviewPhotocardsRef = useRef<HTMLDivElement>(null);
  const panelMetaRef = useRef<HTMLDivElement>(null);
  const panelFitRef = useRef<HTMLDivElement>(null);
  const panelFitInnerRef = useRef<HTMLDivElement>(null);
  const panelCreditsRef = useRef<HTMLDivElement>(null);
  const panelLabelRef = useRef<HTMLDivElement>(null);
  const panelBottomRef = useRef<HTMLDivElement>(null);
  const [tracklistKey, setTracklistKey] = useState(0);
  const globalMusic = useSyncExternalStore(
    subscribeGlobalMusic,
    getGlobalMusicSnapshot,
    getGlobalMusicSnapshot
  );
  const globalAudioRef = useRef<HTMLAudioElement | null>(null);
  globalAudioRef.current = getGlobalMusicAudioElement();
  const isPlaying = Boolean(
    playingPath &&
      globalMusic.playing &&
      globalMusic.current?.path === playingPath
  );
  const hasGlobalCurrent =
    Boolean(playingPath) &&
    globalMusic.hasTrack &&
    globalMusic.current?.path === playingPath;
  const displayPhotocards =
    isPlaying && trackPhotocards
      ? trackPhotocards
      : data?.photocards ?? {
          portrait_front: null,
          portrait_back: null,
          landscape_front: null,
          landscape_back: null,
        };
  const activePhotocards =
    isPlaying && trackPhotocards ? trackPhotocards : data?.photocards;
  const sharedCoverUrls = Boolean(
    displayPhotocards.portrait_front &&
      displayPhotocards.portrait_front === displayPhotocards.landscape_front &&
      (displayPhotocards.portrait_back ?? displayPhotocards.portrait_front) ===
        (displayPhotocards.landscape_back ?? displayPhotocards.landscape_front)
  );
  const looksLikeCoverArt = /cover/i.test(
    decodeURIComponent(displayPhotocards.portrait_front ?? "")
  );
  const photocardsCoverOnly = Boolean(
    activePhotocards?.cover_only || (sharedCoverUrls && looksLikeCoverArt)
  );
  const overviewPhotocards: ReleasePhotocardSet = {
    ...displayPhotocards,
    cover_only: photocardsCoverOnly || undefined,
  };
  const hasOverviewBottomSection = Boolean(
    data &&
      !data.is_various_artists &&
      (data.singles.length > 0 || (data.appears_on?.length ?? 0) > 0)
  );
  const isVaRelease = Boolean(
    data?.is_various_artists ||
      data?.band_id === VARIOUS_ARTISTS_BAND_ID ||
      data?.artist_name?.toLowerCase() === "various artists" ||
      data?.source_artist?.toLowerCase() === "various artists"
  );
  const vaFeaturedArtists = data?.featured_artists ?? [];
  const showVaFeaturedArtists = isVaRelease && vaFeaturedArtists.length > 0;
  const vaFeaturedRow1 = vaFeaturedArtists.slice(0, 5);
  const vaFeaturedRow2 =
    showVaFeaturedArtists && (data?.singles.length ?? 0) === 0
      ? vaFeaturedArtists.slice(5, 10)
      : [];
  const showBandLineup = Boolean(
    !isVaRelease && data?.show_lineup && (data?.lineup.length ?? 0) > 0
  );
  const showSoloLineup = Boolean(
    !isVaRelease && data?.is_solo && data?.lineup.length === 1
  );
  const showOverviewLineup = showBandLineup || showSoloLineup;
  const releaseStaff = data?.staff ?? [];
  const showReleaseStaff = releaseStaff.length > 0 || Boolean(isAdmin);
  const showSinglesTab = Boolean(
    data &&
      (data.singles.length > 0 || (data.appears_on?.length ?? 0) > 0)
  );
  const showTabbedBottom = Boolean(
    !isVaRelease && (showOverviewLineup || showReleaseStaff || showSinglesTab)
  );
  const showOverviewPhotocards = Boolean(
    displayPhotocards.portrait_front || displayPhotocards.landscape_front
  );
  const vaHasDescription = Boolean(data?.description);
  const showVaPhotocardsBesideDesc =
    isVaRelease && showOverviewPhotocards && vaHasDescription;
  const showVaPhotocardsInStack =
    isVaRelease && showOverviewPhotocards && !vaHasDescription;
  const showOverviewSide =
    showVaPhotocardsBesideDesc ||
    (!isVaRelease && showOverviewPhotocards);
  const vaOverviewNoSingles = isVaRelease && (data?.singles.length ?? 0) === 0;
  const showOverviewBottom = Boolean(
    data &&
      ((showVaPhotocardsInStack && showVaFeaturedArtists) ||
        (showVaFeaturedArtists && !showVaPhotocardsInStack) ||
        showTabbedBottom)
  );

  useEffect(() => {
    if (!showTabbedBottom || !data) return;
    if (bottomTab === "singles" && !showSinglesTab) {
      setBottomTab(showOverviewLineup ? "lineup" : "staff");
    } else if (bottomTab === "lineup" && !showOverviewLineup) {
      setBottomTab(
        showSinglesTab ? "singles" : showReleaseStaff ? "staff" : "lineup"
      );
    } else if (bottomTab === "staff" && !showReleaseStaff) {
      setBottomTab(showSinglesTab ? "singles" : "lineup");
    }
  }, [
    showTabbedBottom,
    bottomTab,
    showOverviewLineup,
    showReleaseStaff,
    showSinglesTab,
    data,
  ]);

  useEffect(() => {
    if (!showReleaseStaff || !isAdmin) return;
    let cancelled = false;
    void fetchStaffRoles()
      .then((res) => {
        if (cancelled) return;
        setStaffRoleOpts(
          (res.roles || []).filter(
            (r) => (r.type || "").toLowerCase() !== "dub"
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showReleaseStaff, isAdmin]);

  const openFeaturedArtist = useCallback(
    (artist: NonNullable<ReleaseOverview["featured_artists"]>[number]) => {
      if (artist.band_id && artist.in_library) {
        onOpenArtist(artist.band_id);
        return;
      }
      void openArtistByName(artist.name, onOpenArtist);
    },
    [onOpenArtist]
  );
  const beatActive = Boolean(playingPath && globalMusic.hasTrack);
  useBeatPulse(globalAudioRef, beatActive, isPlaying);
  const [bgLayers, setBgLayers] = useState<{
    current?: string;
    outgoing?: string;
  }>(() => {
    const cached = getCachedReleaseOverview(bandId, releaseId);
    if (!cached) return {};
    const url =
      cached.background_layers?.[0] ?? cached.cover_url ?? undefined;
    return url ? { current: url } : {};
  });
  const prevBgRef = useRef<string | undefined>(
    (() => {
      const cached = getCachedReleaseOverview(bandId, releaseId);
      if (!cached) return undefined;
      return cached.background_layers?.[0] ?? cached.cover_url ?? undefined;
    })()
  );
  const loadSeq = useRef(0);

  const [resolvedReleaseId, setResolvedReleaseId] = useState(releaseId);

  useEffect(() => {
    setResolvedReleaseId(releaseId);
  }, [releaseId]);

  useEffect(() => {
    if (isReleaseId(releaseId)) return;
    const cached = releaseIdFromSlug(bandId, releaseId);
    if (cached) {
      setResolvedReleaseId(cached);
      return;
    }
    let cancelled = false;
    void searchArtistReleases(bandId, releaseId)
      .then((res) => {
        if (cancelled) return;
        const hit =
          res.releases?.find(
            (row) =>
              slugMatch(row.title || "", releaseId) ||
              slugMatch(row.id || "", releaseId)
          ) ?? null;
        if (hit?.id) {
          rememberReleaseSlug(bandId, releaseId, hit.id);
          setResolvedReleaseId(hit.id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bandId, releaseId]);

  const load = useCallback(
    (options?: { silent?: boolean }) => {
      if (!isReleaseId(resolvedReleaseId)) return;
      const silent = options?.silent ?? false;
      const seq = ++loadSeq.current;
      if (!silent) setError(null);
      const referrer = getReleaseReferrer();
      const neighborBandId =
        referrer?.source === "artist" && referrer.bandId !== bandId
          ? referrer.bandId
          : null;
      fetchReleaseOverview(
        bandId,
        resolvedReleaseId,
        "landscape",
        neighborBandId
      )
        .then(async (payload) => {
          if (seq !== loadSeq.current) return;
          setCachedReleaseOverview(
            bandId,
            resolvedReleaseId,
            "landscape",
            payload,
            neighborBandId
          );
          if (payload.title?.trim()) {
            rememberReleaseSlug(bandId, payload.title, resolvedReleaseId);
          }
          await preloadImages([
            payload.cover_url,
            ...(payload.background_layers || []),
            payload.logo_url,
          ]);
          if (seq !== loadSeq.current) return;
          setData(payload);
        })
        .catch((e) => {
          if (seq !== loadSeq.current) return;
          if (e instanceof Error && e.name === "AbortError") return;
          if (!silent) {
            setError(e instanceof Error ? e.message : String(e));
          }
        });
    },
    [bandId, resolvedReleaseId]
  );

  useLayoutEffect(() => {
    // Reset release panel UI only — keep global playback running across navigation.
    setPlayingPath(null);
    setNowPlayingTitle(null);
    setPlaybackArt(null);
    setTrackPhotocards(null);
    setVersionSource(null);
    setPanelDateIso(null);
    setPanelActionTrack(null);
    setActiveTrack(null);
    setTrackWriters([]);
    setCoverFailed(false);
    setCoverFlipped(false);
    setBannerFlipped(false);
    sourceArtCacheRef.current.clear();

    const cached = isReleaseId(resolvedReleaseId)
      ? getCachedReleaseOverview(bandId, resolvedReleaseId)
      : null;
    setError(null);
    if (cached) {
      setData(cached);
      const url =
        cached.background_layers?.[0] ?? cached.cover_url ?? undefined;
      prevBgRef.current = url;
      setBgLayers(url ? { current: url } : {});
    }
    // Uncached neighbor: keep prior chrome until preload+swap in load().
    if (isReleaseId(resolvedReleaseId)) {
      void prefetchReleaseTracklist(bandId, resolvedReleaseId);
      load({ silent: Boolean(cached) });
    }
  }, [bandId, resolvedReleaseId, load]);

  // When the global queue advances onto a track from this release, restore panel state.
  useEffect(() => {
    const cur = globalMusic.current;
    if (!cur?.path) return;
    if (cur.artistId != null && cur.artistId !== bandId) return;
    if (
      cur.releaseId &&
      cur.releaseId !== releaseId &&
      cur.releaseId !== data?.navigate_release_id
    ) {
      return;
    }
    if (playingPath === cur.path && nowPlayingTitle === cur.title) return;
    setPlayingPath(cur.path);
    setNowPlayingTitle(cur.title);
  }, [
    bandId,
    data?.navigate_release_id,
    globalMusic.current,
    nowPlayingTitle,
    playingPath,
    releaseId,
  ]);

  useEffect(() => {
    if (!data?.needs_metadata_fetch) return;
    const poll = window.setInterval(() => {
      load({ silent: true });
    }, 2500);
    const stop = window.setTimeout(() => window.clearInterval(poll), 20000);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(stop);
    };
  }, [data?.needs_metadata_fetch, load]);

  useLayoutEffect(() => {
    const top = overviewTopRef.current;

    const clearScale = () => {
      top?.style.removeProperty("--overview-photocard-scale");
    };

    if (stacked || mobileLandscape || tab !== "overview" || showVaPhotocardsInStack) {
      clearScale();
      return;
    }

      const desc = overviewDescRef.current;
    const cards = overviewPhotocardsRef.current;
    if (!top) return;

    const measure = () => {
      fitOverviewPhotocards(top, cards);
    };

    const scheduleMeasure = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(measure);
      });
    };

    measure();
    const imageLoads: HTMLImageElement[] = [];
    const onImageReady = () => scheduleMeasure();
    cards?.querySelectorAll("img").forEach((node) => {
      const img = node as HTMLImageElement;
      if (img.complete) return;
      imageLoads.push(img);
      img.addEventListener("load", onImageReady);
      img.addEventListener("error", onImageReady);
    });

    const ro = new ResizeObserver(measure);
    ro.observe(top);
    if (desc) ro.observe(desc);
    if (cards) ro.observe(cards);

    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("orientationchange", scheduleMeasure);

    return () => {
      ro.disconnect();
      imageLoads.forEach((img) => {
        img.removeEventListener("load", onImageReady);
        img.removeEventListener("error", onImageReady);
      });
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("orientationchange", scheduleMeasure);
      clearScale();
    };
  }, [
    stacked,
    mobileLandscape,
    tab,
    layout,
    isVaRelease,
    showVaPhotocardsInStack,
    data?.description,
    data?.photocards?.portrait_front,
    data?.photocards?.landscape_front,
    displayPhotocards.portrait_front,
    displayPhotocards.landscape_front,
  ]);

  useLayoutEffect(() => {
    const fit = panelFitRef.current;
    const inner = panelFitInnerRef.current;
    const clearFitScale = () => {
      inner?.style.removeProperty("transform");
      inner?.style.removeProperty("transformOrigin");
      fit?.style.removeProperty("height");
    };

    // Mobile landscape scrolls the panel; do not scale-fit (leaves leftover transforms).
    if (stacked || mobileLandscape || embedded) {
      clearFitScale();
      return;
    }

    const meta = panelMetaRef.current;
    const credits = panelCreditsRef.current;
    const label = panelLabelRef.current;
    const bottom = panelBottomRef.current;
    if (!meta || !fit || !inner) return;

    const measure = () => {
      clearFitScale();

      const bottomHeight = bottom?.offsetHeight ?? 0;
      const creditsHeight = credits?.offsetHeight ?? 0;
      const fitStyles = window.getComputedStyle(fit);
      const fitGap = parseFloat(fitStyles.rowGap || fitStyles.gap || "0") || 0;
      const creditsGap = credits ? fitGap : 0;
      const available = meta.clientHeight - bottomHeight;
      const needed = inner.offsetHeight + creditsHeight + creditsGap;
      if (available <= 0 || needed <= 0) return;

      if (needed > available + 1) {
        const scale = Math.max(0.76, (available - creditsHeight - creditsGap - 1) / inner.offsetHeight);
        inner.style.transform = `scale(${scale})`;
        inner.style.transformOrigin = "top center";
        fit.style.height = `${Math.ceil(inner.offsetHeight * scale + creditsHeight + creditsGap)}px`;
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(meta);
    ro.observe(inner);
    if (credits) ro.observe(credits);
    if (label) ro.observe(label);
    if (bottom) ro.observe(bottom);
    return () => {
      ro.disconnect();
      clearFitScale();
    };
  }, [
    stacked,
    mobileLandscape,
    tab,
    data?.title,
    data?.display_date,
    data?.release_type,
    data?.artist_name,
    data?.subgenres?.map((s) => s.id).join(","),
    data?.producer,
    data?.label,
    data?.spotify_url,
    data?.qr_url,
    data?.source_artist,
    nowPlayingTitle,
    trackWriters.length,
    playingPath,
    isPlaying,
    embedded,
  ]);

  useEffect(() => {
    if (!nowPlayingTitle) {
      setTrackWriters([]);
      return;
    }
    const cached = getCachedTrackCredits(bandId, releaseId, nowPlayingTitle);
    if (cached) {
      setTrackWriters(cached.writers ?? []);
      return;
    }
    let cancelled = false;
    void prefetchTrackCredits(bandId, releaseId, nowPlayingTitle).then((res) => {
      if (!cancelled) setTrackWriters(res.writers ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [bandId, releaseId, nowPlayingTitle]);

  useEffect(() => {
    beginAdaptivePageSession(userId);
    // Full clear so home + pause restore the menu theme (not stuck Adaptive).
    return () => clearMediaTheme(userId);
  }, [userId]);

  useEffect(() => {
    // Leaf Audio embeds must not rewrite the URL to /music/… — that steals
    // navigation from the game/film/show page and can load the wrong release id.
    if (embedded) return;
    pushArtistRoute(
      {
        bandId,
        artistName: data?.artist_name ?? undefined,
        section: "audio",
        overviewTab: "about",
        releaseId,
        releaseTitle: data?.title ?? undefined,
        releaseTab: tab,
      },
      true
    );
  }, [embedded, bandId, releaseId, tab, data?.artist_name, data?.title]);

  const resolveTrackSource = useCallback(
    async (
      path: string
    ): Promise<{
      playback: ReleasePlaybackArt;
      photocards: ReleaseOverview["photocards"] | null;
    } | null> => {
      const cached = sourceArtCacheRef.current.get(path);
      if (cached) return cached;
      try {
        const res = await fetchTrackSourceArt(bandId, releaseId, path);
        const entry = {
          playback: normalizePlaybackArt(res.playback),
          photocards:
            res.photocards &&
            (res.photocards.portrait_front || res.photocards.landscape_front)
              ? res.photocards
              : null,
        };
        sourceArtCacheRef.current.set(path, entry);
        return entry;
      } catch {
        const ctx = tracklistRef.current?.findTrackContext(path);
        if (!ctx?.art) return null;
        const entry = {
          playback: normalizePlaybackArt(ctx.art),
          photocards: null,
        };
        sourceArtCacheRef.current.set(path, entry);
        return entry;
      }
    },
    [bandId, releaseId]
  );

  const resolvePlaybackArt = useCallback(
    async (path: string): Promise<ReleasePlaybackArt | null> => {
      const source = await resolveTrackSource(path);
      return source?.playback ?? null;
    },
    [resolveTrackSource]
  );

  // Only swap cover/disc/bg + track panel while audio is actually playing.
  // When paused/stopped, restore the release art and "Taken from…" meta.
  const hasActiveTrack = isPlaying;
  const showPlaybackMotion = hasActiveTrack && isPlaying;
  const displayCover = hasActiveTrack
    ? (playbackArt?.cover_url ?? data?.cover_url ?? null)
    : (data?.cover_url ?? null);
  const displayCoverBack = hasActiveTrack
    ? (playbackArt?.cover_back_url ?? data?.cover_back_url ?? null)
    : (data?.cover_back_url ?? null);
  // When playbackArt is set, null animation/canvas is intentional (track cover /
  // linked single suppress album Cover - Animation / Cover - Canvas). Do not
  // fall back to release overview motion in that case.
  const displayAnim = showPlaybackMotion
    ? (playbackArt
        ? (playbackArt.cover_animation_url ?? null)
        : (data?.cover_animation_url ?? null))
    : null;
  const displayCanvas = showPlaybackMotion
    ? (playbackArt
        ? (playbackArt.canvas_url ?? null)
        : (data?.canvas_url ?? null))
    : null;
  const displayDisc = hasActiveTrack
    ? (playbackArt?.disc_url ?? data?.disc_url ?? DEFAULT_DISC_URL)
    : (data?.disc_url ?? DEFAULT_DISC_URL);
  const showPanelCanvas =
    Boolean(displayCanvas) && isVideoMedia(displayCanvas);
  const albumCover = data?.cover_url ?? null;
  const albumDisc = data?.disc_url ?? DEFAULT_DISC_URL;
  const panelCoverSrc = hasActiveTrack
    ? displayAnim && isVideoMedia(displayAnim)
      ? displayAnim
      : displayCover
    : albumCover;
  const effectivePanelCover = coverFailed ? null : panelCoverSrc;
  const canFlipCover = Boolean(
    effectivePanelCover && displayCoverBack && displayCoverBack !== displayCover
  );
  const panelDiscSrc = hasActiveTrack ? displayDisc : albumDisc;
  const panelGroupKind = hasActiveTrack
    ? playbackArt?.group_kind ?? data?.playback_kind ?? "disc"
    : data?.playback_kind ?? "disc";
  const isTapePlayback = panelGroupKind === "tape";
  const isVinylPlayback = panelGroupKind === "side" || panelGroupKind === "vinyl";
  const panelCoverIsVideo = Boolean(
    effectivePanelCover && isVideoMedia(effectivePanelCover) && showPlaybackMotion
  );
  /* Prefer Cover - Inner, then Cover - Back (encoded in background_layers). */
  const bgUrl =
    playingPath
      ? (playbackArt?.background_layers?.[0] ??
        data?.background_layers?.[0] ??
        playbackArt?.cover_back_url ??
        data?.cover_back_url ??
        playbackArt?.cover_url ??
        displayCover ??
        undefined)
      : (playbackArt?.background_layers?.[0] ??
        data?.background_layers?.[0] ??
        data?.cover_back_url ??
        displayCover ??
        undefined);

  const themeSampleUrl = data?.cover_url ?? undefined;

  useEffect(() => {
    setCoverFlipped(false);
    setBannerFlipped(false);
    setCoverFailed(false);
  }, [effectivePanelCover, displayCoverBack]);

  useEffect(() => {
    const next = effectivePanelCover;
    const prev = coverShownRef.current;
    if (next && prev && prev !== next) {
      setCoverFadeFrom({
        url: prev,
        video: isVideoMedia(prev) && showPlaybackMotion,
      });
      const t = window.setTimeout(() => setCoverFadeFrom(null), 380);
      coverShownRef.current = next;
      return () => window.clearTimeout(t);
    }
    coverShownRef.current = next;
    if (!next) setCoverFadeFrom(null);
  }, [effectivePanelCover, showPlaybackMotion]);

  useEffect(() => {
    if (!themeSampleUrl) return;
    void colorsFromImageUrl(themeSampleUrl).then((c) => {
      if (c) applyMediaTheme(c, userId);
    });
  }, [themeSampleUrl, userId]);

  useEffect(() => {
    if (!bgUrl) return;
    if (bgUrl === prevBgRef.current) return;
    const outgoing = prevBgRef.current;
    prevBgRef.current = bgUrl;
    setBgLayers({ current: bgUrl, outgoing });
    const t = window.setTimeout(() => {
      setBgLayers((s) => ({ current: s.current, outgoing: undefined }));
    }, 360);
    return () => window.clearTimeout(t);
  }, [bgUrl]);

  useEffect(() => {
    if (!displayCanvas || !isVideoMedia(displayCanvas) || !showPanelCanvas) return;
    const el = canvasVideoRef.current;
    if (!el) return;
    if (isPlaying) void el.play().catch(() => {});
    else el.pause();
  }, [displayCanvas, showPanelCanvas, isPlaying, bannerLayout]);

  const releaseReferrer = getReleaseReferrer();
  const homeReferrer = releaseReferrer?.source === "home" ? releaseReferrer : null;
  const catalogReferrer =
    releaseReferrer?.source === "catalog" ? releaseReferrer : null;
  const isCollectionEntry =
    releaseReferrer?.source === "collection" ||
    getArtistEntryReferrer()?.backLabel === "COLLECTION";
  const collectionReferrer = isCollectionEntry;
  const seriesReferrer =
    releaseReferrer?.source === "series" ? releaseReferrer : null;
  const moviesReferrer =
    releaseReferrer?.source === "movies" ? releaseReferrer : null;
  const booksReferrer =
    releaseReferrer?.source === "books" ? releaseReferrer : null;
  const gamesReferrer =
    releaseReferrer?.source === "games" ? releaseReferrer : null;
  const moduleHomeReferrer =
    (seriesReferrer || moviesReferrer || booksReferrer || gamesReferrer) &&
    !(
      seriesReferrer?.franchiseId ||
      moviesReferrer?.franchiseId ||
      booksReferrer?.franchiseId ||
      gamesReferrer?.franchiseId
    )
      ? releaseReferrer
      : null;
  const franchiseReferrer =
    !moduleHomeReferrer &&
    (seriesReferrer?.franchiseId ||
      moviesReferrer?.franchiseId ||
      booksReferrer?.franchiseId ||
      gamesReferrer?.franchiseId)
      ? seriesReferrer || moviesReferrer || booksReferrer || gamesReferrer
      : null;
  const artistReferrer =
    releaseReferrer?.source === "artist" ? releaseReferrer : null;
  const referrerOverview = releaseReferrer
    ? getCachedOverview(releaseReferrer.bandId, "landscape")
    : null;
  const seriesBackUsesIcon = Boolean(
    franchiseReferrer?.franchiseIconUrl && bannerLayout
  );
  const franchiseBackLabel = (
    franchiseReferrer?.franchiseName || "Franchise"
  ).toUpperCase();
  const moduleHomeBackLabel =
    moduleHomeReferrer?.source === "series"
      ? "SERIES"
      : moduleHomeReferrer?.source === "movies"
        ? "MOVIES"
        : moduleHomeReferrer?.source === "books"
          ? "BOOKS"
          : moduleHomeReferrer?.source === "games"
            ? "GAMES"
            : null;
  const stackedReleaseBack = releaseNavStackDepth() > 0;
  const shortBackLabel = (label: string | null | undefined, max = 18) => {
    const t = (label || "").trim();
    if (!t) return "Back";
    return t.length > max ? "Back" : t;
  };
  const artistBackRaw =
    artistReferrer?.artistName ??
    referrerOverview?.name ??
    data?.artist_name ??
    "Artist";
  const crossArtistBackRaw =
    releaseReferrer?.artistName ?? referrerOverview?.name ?? "Artist";
  const backLabel = stackedReleaseBack
    ? "Back"
    : homeReferrer
      ? "HOME"
      : moduleHomeBackLabel
        ? moduleHomeBackLabel
        : collectionReferrer
          ? "COLLECTION"
          : catalogReferrer
            ? "CATALOG"
            : artistReferrer
              ? shortBackLabel(artistBackRaw)
              : franchiseReferrer
                ? bannerLayout
                  ? seriesBackUsesIcon
                    ? null
                    : "Back"
                  : shortBackLabel(franchiseBackLabel)
                : releaseReferrer && releaseReferrer.bandId !== bandId
                  ? shortBackLabel(crossArtistBackRaw)
                  : shortBackLabel(data?.artist_name ?? "Artist");
  const backAriaLabel = stackedReleaseBack
    ? "Back to previous release"
    : homeReferrer
      ? "Back to Home"
      : moduleHomeBackLabel
        ? `Back to ${moduleHomeBackLabel}`
        : collectionReferrer
          ? "Back to Collection"
          : catalogReferrer
            ? "Back to Catalog"
            : artistReferrer
              ? `Back to ${artistBackRaw}`
              : franchiseReferrer
                ? `Back to ${franchiseBackLabel}`
                : `Back to ${
                    releaseReferrer && releaseReferrer.bandId !== bandId
                      ? crossArtistBackRaw
                      : data?.artist_name ?? "Artist"
                  }`;

  const handleBack = () => {
    clearReleasePlayerActionActive();
    const prior = popReleaseNavStack();
    if (prior) {
      onOpenRelease(prior.bandId, prior.releaseId, prior.tab ?? "tracklist");
      return;
    }
    const ref = getReleaseReferrer();
    const fromCollection =
      ref?.source === "collection" ||
      getArtistEntryReferrer()?.backLabel === "COLLECTION";
    clearReleaseReferrer();
    clearReleaseNavStack();
    if (ref?.source === "playlist") {
      onBack();
      return;
    }
    if (ref?.source === "home") {
      onBackToHome?.();
      return;
    }
    if (fromCollection) {
      onBackToCollection?.();
      return;
    }
    if (ref?.source === "catalog") {
      onBackToCatalog?.();
      return;
    }
    if (ref?.source === "series") {
      // Empty franchiseId → Series home/catalog (module bubble / linked card).
      onBackToSeries?.(
        ref.franchiseId || "",
        ref.subseriesId,
        !ref.franchiseId
          ? { tab: ref.fromTab || "home", letter: ref.catalogLetter }
          : undefined
      );
      return;
    }
    if (ref?.source === "movies") {
      onBackToMovies?.(
        ref.franchiseId || "",
        !ref.franchiseId
          ? { tab: ref.fromTab || "home", letter: ref.catalogLetter }
          : undefined
      );
      return;
    }
    if (ref?.source === "books") {
      onBackToBooks?.(
        ref.franchiseId || "",
        !ref.franchiseId
          ? { tab: ref.fromTab || "home", letter: ref.catalogLetter }
          : undefined,
        ref.subseriesId
      );
      return;
    }
    if (ref?.source === "games") {
      onBackToGames?.(
        ref.franchiseId || "",
        !ref.franchiseId
          ? { tab: ref.fromTab || "home", letter: ref.catalogLetter }
          : undefined,
        ref.subseriesId
      );
      return;
    }
    if (ref?.source === "hobbies") {
      onBackToHobbies?.(ref.hobbyCollectionId);
      return;
    }
    if (ref && ref.bandId !== bandId) {
      if (ref.section === "audio" && ref.category) {
        onBrowseArtistAudio(ref.bandId, ref.category);
      } else {
        onOpenArtist(ref.bandId);
      }
      return;
    }
    onBack();
  };

  const topLogoUrl =
    hasActiveTrack && playbackArt?.logo_url
      ? playbackArt.logo_url
      : data?.logo_url ?? null;

  const topLogo = topLogoUrl ? (
    <MediaBeatFrame variant="logo">
      <img
        src={topLogoUrl}
        alt=""
        className="release-page__brand-logo"
        draggable={false}
      />
    </MediaBeatFrame>
  ) : null;

  const panelArtistIcon =
    data?.era_icon_url ??
    getCachedOverview(bandId, "landscape")?.eras?.find(
      (e) => e.year === Number((data?.date_iso ?? "").slice(0, 4))
    )?.icon_url ??
    null;
  const panelArtistLogo =
    data?.era_logo_url ??
    getCachedOverview(bandId, "landscape")?.eras?.find(
      (e) => e.year === Number((data?.date_iso ?? "").slice(0, 4))
    )?.logo_url ??
    getCachedOverview(bandId, "landscape")?.eras?.[0]?.logo_url ??
    null;

  const openPersonName = useCallback(
    async (name: string) => {
      try {
        const res = await resolveArtistName(name);
        if (res.band_id) {
          onOpenArtist(res.band_id);
          return;
        }
        if (res.urls?.wikipedia) {
          window.open(res.urls.wikipedia, "_blank", "noopener,noreferrer");
          return;
        }
        if (res.urls?.musicbrainz) {
          window.open(res.urls.musicbrainz, "_blank", "noopener,noreferrer");
          return;
        }
        window.open(writerSearchUrl(name), "_blank", "noopener,noreferrer");
      } catch {
        window.open(writerSearchUrl(name), "_blank", "noopener,noreferrer");
      }
    },
    [onOpenArtist]
  );

  const scrollBody = !mobileLandscape && tab !== "overview";

  const handleRefreshTracklist = useCallback(() => {
    clearReleaseTracklistCache(bandId, releaseId);
    setTracklistKey((k) => k + 1);
    setBusy("Tracklist refreshed from disk");
    void prefetchReleaseTracklist(bandId, releaseId, { force: true })
      .then((payload) => {
        setShowTracklistTab(releaseTracklistHasTracks(payload));
        setTracklistVisibilityReady(true);
      })
      .catch(() => {
        setShowTracklistTab(false);
        setTracklistVisibilityReady(true);
      });
    window.setTimeout(() => setBusy(""), 2500);
  }, [bandId, releaseId]);

  const runFetchLyrics = async (force: boolean) => {
    setBusy("Fetching lyrics, please wait… This may take a few minutes.");
    setError(null);
    try {
      const res = await fetchReleaseLyrics(bandId, releaseId, force);
      if (!res.ok) {
        setBusy("");
        setError(res.error ?? "Lyrics fetch failed");
        return;
      }
      setBusy(
        `Lyrics fetched: ${res.fetched ?? 0} saved · ${res.skipped ?? 0} skipped · ${res.not_found ?? 0} not found`
      );
      setTracklistKey((k) => k + 1);
      invalidateWordCloud(bandId);
      window.setTimeout(() => setBusy(""), 8000);
    } catch (e) {
      setBusy("");
      setError(formatFetchError(e, "Lyrics fetch failed"));
    }
  };

  const releaseHasLyrics = () => {
    const cached = getCachedReleaseTracklist(bandId, releaseId);
    const editions = cached?.editions || [];
    return editions.some((ed) =>
      (ed.groups || []).some((g) =>
        (g.tracks || []).some((t) => Boolean(t.has_lrc || t.has_synced_lrc))
      )
    );
  };

  const handleFetchLyrics = async () => {
    let has = releaseHasLyrics();
    if (!has) {
      try {
        const tl = await fetchReleaseTracklist(bandId, releaseId);
        has = (tl.editions || []).some((ed) =>
          (ed.groups || []).some((g) =>
            (g.tracks || []).some((t) => Boolean(t.has_lrc || t.has_synced_lrc))
          )
        );
      } catch {
        /* fall through to fetch */
      }
    }
    if (has) {
      setLyricsFetchConfirmOpen(true);
      return;
    }
    await runFetchLyrics(false);
  };

  const openCoverArtworkViewer = async () => {
    try {
      const payload = await prefetchReleaseGallery(bandId, releaseId);
      const artwork = payload?.artwork || [];
      if (!artwork.length) return;
      // While playing, show artwork from the playing track's edition/version only.
      const playPath = (playingPath || "")
        .replace(/\\/g, "/")
        .toLowerCase();
      const scoped = playPath
        ? artwork.filter((item) => {
            const artPath = (item.folder_path || "")
              .replace(/\\/g, "/")
              .toLowerCase();
            // folder_path is the image file; parent of [Artwork] is the edition/version.
            const artParent = artPath
              .replace(/\/[^/]+$/, "")
              .replace(/\/\[artwork\]$/i, "");
            return (
              playPath === artParent ||
              playPath.startsWith(`${artParent}/`)
            );
          })
        : artwork;
      const useItems = scoped.length > 0 ? scoped : artwork;
      const items: GalleryViewerItem[] = useItems.map((item) => ({
        id: item.id,
        url: item.url,
        caption: item.title,
        subcaption:
          "year" in item && item.year != null ? String(item.year) : undefined,
      }));
      let start = 0;
      if (effectivePanelCover) {
        const hit = items.findIndex(
          (it) =>
            it.url === effectivePanelCover ||
            /cover/i.test(it.caption) ||
            /front/i.test(it.caption)
        );
        if (hit >= 0) start = hit;
      }
      setCoverViewerItems(items);
      setCoverViewerIndex(start);
    } catch {
      /* no artwork available */
    }
  };

  const handleFetchVideos = async () => {
    setBusy("Fetching videos, please wait…");
    setError(null);
    try {
      const res = await fetchReleaseYoutubeCandidates(bandId, releaseId, true);
      if (!res.ok) {
        setBusy("");
        setError(res.error ?? "Video fetch failed");
        return;
      }
      setBusy("");
      setVideoFetchItems(res.items ?? []);
      setVideoFetchOpen(true);
    } catch (e) {
      setBusy("");
      setError(formatFetchError(e, "Video fetch failed"));
    }
  };

  const handleVideoSaved = useCallback(async () => {
    setTracklistKey((k) => k + 1);
    const path = panelActionTrack?.play_path;
    if (!path) return;
    try {
      const payload = await fetchReleaseTracklist(bandId, releaseId);
      const updated = payload.editions
        .flatMap((ed) => ed.groups.flatMap((g) => g.tracks))
        .find((t) => t.play_path === path);
      if (updated) setPanelActionTrack(updated);
    } catch {
      /* tracklist will refresh on next load */
    }
  }, [bandId, releaseId, panelActionTrack?.play_path]);

  const handlePanelActionsChange = useCallback(
    ({
      track,
      panelDateIso: dateIso,
      versionSource: src,
    }: {
      track: ReleaseTrackItem | null;
      showLyrics: boolean;
      showVersions: boolean;
      panelDateIso?: string | null;
      versionSource?: PanelVersionSource;
    }) => {
      setPanelActionTrack((prev) => (tracksEqual(prev, track) ? prev : track));
      setPanelDateIso((prev) => {
        const next = dateIso ?? null;
        return prev === next ? prev : next;
      });
      setVersionSource((prev) =>
        versionSourcesEqual(prev, src ?? null) ? prev : src ?? null
      );
    },
    []
  );

  // Global player Lyrics / Versions → jump here and open the panel for the
  // currently playing track (retry until tracklist is mounted + loaded).
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let appliedKey: string | null = null;

    const tryApply = (): boolean => {
      const req = matchReleasePlayerAction(bandId, releaseId);
      if (!req) {
        appliedKey = null;
        return true;
      }
      const key = `${req.action}|${req.trackPath}|${req.trackTitle || ""}`;
      // Wait until tracklist tab is active so openLyrics isn't lost on remount.
      if (tab !== "tracklist") {
        onTab("tracklist");
        return false;
      }
      if (stacked) setMobileTrackView("tracks");
      // Collapse mobile banner metadata when jumping to lyrics/versions.
      if (bannerLayout) setMoreInfoOpen(false);
      const list = tracklistRef.current;
      if (!list) return false;
      const all = list.allTracks();
      // Tracklist may mount empty before fetch resolves — keep pending.
      if (!all.length) return false;
      const ctx = list.findTrackContext(req.trackPath);
      let track = ctx?.track ?? null;
      if (!track && req.trackTitle) {
        const want = req.trackTitle.toLowerCase();
        track =
          all.find(
            (t) =>
              t.play_path === req.trackPath ||
              (t.title || "").toLowerCase() === want ||
              (t.title || "").toLowerCase().includes(want)
          ) ?? null;
      }
      if (!track) {
        // Path may differ slightly (stream vs library) — try basename match.
        const base = req.trackPath.replace(/\\/g, "/").split("/").pop() || "";
        if (base) {
          track =
            all.find((t) =>
              (t.play_path || "").replace(/\\/g, "/").endsWith(base)
            ) ?? null;
        }
      }
      if (!track) return false;
      if (appliedKey === key) return true;
      if (req.action === "lyrics") list.openLyrics(track);
      else list.openVersions(track);
      appliedKey = key;
      consumeReleasePlayerAction(bandId, releaseId);
      return true;
    };

    const schedule = () => {
      if (cancelled) return;
      if (tryApply()) return;
      timer = window.setTimeout(schedule, 80);
    };

    schedule();
    const unsub = subscribeReleasePlayerAction(() => {
      appliedKey = null;
      window.clearTimeout(timer);
      schedule();
    });
    const stop = window.setTimeout(() => {
      window.clearTimeout(timer);
    }, 12000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(stop);
      unsub();
    };
  }, [bandId, releaseId, onTab, stacked, bannerLayout, tab]);

  const handleGalleryTabsMeta = useCallback(
    (tabs: { id: ReleaseGalleryTab; label: string; count: number }[]) => {
      setGalleryTabsMeta((prev) => {
        if (
          prev.length === tabs.length &&
          prev.every(
            (item, i) =>
              item.id === tabs[i].id &&
              item.label === tabs[i].label &&
              item.count === tabs[i].count
          )
        ) {
          return prev;
        }
        return tabs;
      });
      setShowGalleryTab(tabs.length > 0);
    },
    []
  );

  const syncGalleryTabVisibility = useCallback(
    (payload: { artwork: unknown[]; photos: unknown[]; extras: unknown[] }) => {
      setShowGalleryTab(
        Boolean(
          payload.artwork.length > 0 ||
            payload.photos.length > 0 ||
            payload.extras.length > 0
        )
      );
    },
    []
  );

  useEffect(() => {
    void prefetchReleaseGallery(bandId, releaseId).then(syncGalleryTabVisibility);
  }, [bandId, releaseId, syncGalleryTabVisibility]);

  useEffect(() => {
    if (playingPath) {
      void fetchTrackSourceArt(bandId, releaseId, playingPath).then((res) => {
        if ((res.artwork?.length ?? 0) > 0) setShowGalleryTab(true);
      });
      return;
    }
    const cached = getCachedReleaseGallery(bandId, releaseId);
    if (cached) syncGalleryTabVisibility(cached);
  }, [playingPath, bandId, releaseId, syncGalleryTabVisibility]);

  /* Show Tracklist with Overview as soon as overview hints tracks (or cache). */
  useEffect(() => {
    if (data?.has_tracklist) {
      setShowTracklistTab(true);
    }
  }, [data?.has_tracklist, bandId, releaseId]);

  useEffect(() => {
    let cancelled = false;
    const cachedTl = getCachedReleaseTracklist(bandId, releaseId);
    if (releaseTracklistHasTracks(cachedTl)) {
      setShowTracklistTab(true);
      setTracklistVisibilityReady(true);
    } else if (data?.has_tracklist) {
      setShowTracklistTab(true);
      setTracklistVisibilityReady(cachedTl != null);
    } else {
      setTracklistVisibilityReady(cachedTl != null);
    }
    void prefetchReleaseTracklist(bandId, releaseId)
      .then((payload) => {
        if (cancelled) return;
        setShowTracklistTab(releaseTracklistHasTracks(payload));
        setTracklistVisibilityReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        // Keep overview hint until we know the fetch failed with no cache.
        if (!data?.has_tracklist) setShowTracklistTab(false);
        setTracklistVisibilityReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bandId, releaseId, data?.has_tracklist]);

  useEffect(() => {
    if (!showGalleryTab && tab === "gallery") {
      onTab("overview");
    }
  }, [showGalleryTab, tab, onTab]);

  useEffect(() => {
    if (tracklistVisibilityReady && !showTracklistTab && tab === "tracklist") {
      onTab("overview");
    }
  }, [tracklistVisibilityReady, showTracklistTab, tab, onTab]);

  const pageTabs = useMemo(
    () =>
      (embedded ? EMBEDDED_TABS : TABS).filter((t) => {
        if (t.id === "gallery") return showGalleryTab;
        if (t.id === "tracklist") return showTracklistTab;
        return true;
      }),
    [embedded, showGalleryTab, showTracklistTab]
  );
  /* Parent leaf page hosts the tab bar when embedded. */
  const showPageTabBar = !embedded && pageTabs.length > 1;
  const releaseTabsReveal = useFirstLoadIntro(
    showPageTabBar,
    `release-tabs:${bandId}:${resolvedReleaseId}`
  );

  const handleRefreshMetadata = async () => {
    setBusy("Refreshing metadata…");
    try {
      const res = await refreshReleaseMetadata(bandId, releaseId, refreshWiki);
      if (!res.ok) {
        setError(res.error ?? "Metadata refresh failed");
        return;
      }
      if (res.overview) {
        setData(res.overview);
      } else {
        await load();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    if (!embedded || !onEmbedChromeChange) return;
    const admin: EmbeddedReleaseAdmin | null = isAdmin
      ? {
          onEditAbout: () => setAboutEditOpen(true),
          onAddMember: () => {
            setEditingStaff(null);
            setStaffName("");
            setStaffPhoto("");
            setStaffRolesText("");
            setStaffRoleMenuOpen(false);
            setAddStaffOpen(true);
          },
          onRefreshMetadata: () => void handleRefreshMetadata(),
          onFetchLyrics: () => void handleFetchLyrics(),
          onSetLyrics: () => setLyricsSetOpen(true),
          onFetchVideos: () => void handleFetchVideos(),
          onSetVideo: () => setVideoSetOpen(true),
          onWriteFileTags: !isPhone
            ? () => setFileTagsOpen(true)
            : undefined,
          onRefreshTracklist: () => handleRefreshTracklist(),
          refreshIncludeBio: refreshWiki,
          onRefreshIncludeBioChange: setRefreshWiki,
        }
      : null;
    onEmbedChromeChange({
      tabs: pageTabs,
      tab,
      onTab,
      admin,
    });
  }, [
    embedded,
    onEmbedChromeChange,
    pageTabs,
    tab,
    onTab,
    isAdmin,
    isPhone,
    refreshWiki,
    handleRefreshTracklist,
  ]);

  useEffect(() => {
    if (!embedded || !onEmbedChromeChange) return;
    return () => onEmbedChromeChange(null);
  }, [embedded, onEmbedChromeChange]);

  const warmAdjacentStreams = useCallback((currentPath: string) => {
    const tracks = (tracklistRef.current?.allTracks() ?? []).filter(
      (t) => !t.is_video
    );
    if (!tracks.length) return;
    const idx = tracks.findIndex((t) => t.play_path === currentPath);
    if (idx < 0) return;
    const next = tracks[(idx + 1) % tracks.length];
    const prev = tracks[(idx - 1 + tracks.length) % tracks.length];
    if (next?.play_path) warmMusicStreamForPath(next.play_path, "next");
    if (prev?.play_path && prev.play_path !== next?.play_path) {
      warmMusicStreamForPath(prev.play_path, "prev");
    }
  }, []);

  const handlePlayTrack = useCallback(
    (
      path: string,
      title: string,
      _art?: ReleasePlaybackArt,
      _editionLabel?: string | null,
      queueOverride?: GlobalMusicTrack[] | null
    ) => {
      const snap = getGlobalMusicSnapshot();
      if (playingPath === path && snap.hasTrack && !queueOverride?.length) {
        globalMusicToggle();
        return;
      }

      if (queueOverride && queueOverride.length) {
        const start = Math.max(
          0,
          queueOverride.findIndex((t) => t.path === path)
        );
        globalMusicPlayFrom(queueOverride, start < 0 ? 0 : start);
      } else {
        const list = (tracklistRef.current?.allTracks() ?? []).filter(
          (t) => !t.is_video && Boolean(t.play_path)
        );
        const globalTracks: GlobalMusicTrack[] = list.map((t) => ({
          id: t.play_path!,
          path: t.play_path!,
          title: t.title || "Track",
          artist: data?.artist_name ?? null,
          artistId: bandId,
          releaseId: data?.navigate_release_id ?? releaseId,
          releaseTitle: data?.title ?? null,
          releaseDate: t.source_date_iso ?? data?.date_iso ?? null,
          coverUrl: t.cover_url ?? data?.cover_url ?? null,
        }));
        const start = globalTracks.findIndex((t) => t.path === path);
        if (start < 0) {
          globalMusicPlayFrom(
            [
              {
                id: path,
                path,
                title,
                artist: data?.artist_name ?? null,
                artistId: bandId,
                releaseId: data?.navigate_release_id ?? releaseId,
                releaseTitle: data?.title ?? null,
                releaseDate: data?.date_iso ?? null,
                coverUrl: _art?.cover_url ?? data?.cover_url ?? null,
              },
            ],
            0
          );
        } else {
          globalMusicPlayFrom(globalTracks, start);
        }
      }

      setPlayingPath(path);
      setNowPlayingTitle(title);
      setVersionSource(null);
      setPanelDateIso(null);
      if (_art) {
        setPlaybackArt(normalizePlaybackArt(_art));
      } else if (data) {
        // Optimistic album art until track source art resolves.
        setPlaybackArt({
          cover_url: data.cover_url,
          cover_back_url: data.cover_back_url,
          cover_animation_url: data.cover_animation_url,
          canvas_url: data.canvas_url,
          disc_url: data.disc_url,
          background_layers: data.background_layers,
        });
      }

      // Prefetch neighbors after play starts so we don't contend for bandwidth.
      window.setTimeout(() => warmAdjacentStreams(path), 750);

      void resolveTrackSource(path).then((resolved) => {
        if (resolved?.playback) {
          setPlaybackArt(resolved.playback);
          setTrackPhotocards(resolved.photocards);
        } else if (!_art && data) {
          setPlaybackArt({
            cover_url: data.cover_url,
            cover_back_url: data.cover_back_url,
            cover_animation_url: data.cover_animation_url,
            canvas_url: data.canvas_url,
            disc_url: data.disc_url,
            background_layers: data.background_layers,
          });
          setTrackPhotocards(null);
        }
      });

      const cachedCredits = getCachedTrackCredits(bandId, releaseId, title);
      if (cachedCredits) {
        setTrackWriters(cachedCredits.writers ?? []);
      }
      void prefetchTrackCredits(bandId, releaseId, title).then((res) => {
        setTrackWriters(res.writers ?? []);
      });

      if (embedded) {
        setSharedPlaybackMeta({
          path,
          title,
          bandId,
          releaseId: data?.navigate_release_id ?? releaseId,
          coverUrl: data?.cover_url ?? null,
          artist: data?.artist_name ?? null,
          source: "release",
        });
      }
    },
    [
      bandId,
      data,
      embedded,
      playingPath,
      releaseId,
      resolveTrackSource,
      warmAdjacentStreams,
    ]
  ); // sync handler — keep play() inside the tap gesture

  useEffect(() => {
    if (!playingPath) return;
    void resolvePlaybackArt(playingPath).then((resolved) => {
      if (resolved) setPlaybackArt(resolved);
    });
  }, [playingPath, resolvePlaybackArt]);

  useEffect(() => {
    if (tab !== "tracklist") {
      setMobileTrackView("tracks");
    }
    if (tab !== "gallery") {
      setGalleryTabsMeta([]);
    }
    if (tab !== "overview" && !bannerLayout) {
      setOverviewDescExpanded(false);
      setMoreInfoOpen(false);
    }
    if (tab !== "overview") {
      setOverviewDescExpanded(false);
    }
  }, [tab, bannerLayout]);

  useEffect(() => {
    setMoreInfoOpen(false);
    setBottomTab("singles");
    setPanelBgRevealed(false);
  }, [releaseId]);

  // Open info when the active track changes so track meta is visible; user can still collapse.
  useEffect(() => {
    if (bannerLayout && playingPath) {
      setMoreInfoOpen(true);
    }
  }, [playingPath, bannerLayout]);

  const tabletLayout = isTabletLayout(layout);

  const showTrackPanel = Boolean(hasActiveTrack && nowPlayingTitle);
  const canRevealPanelBg =
    !bannerLayout &&
    Boolean(
      showPanelCanvas || (showTrackPanel && (displayCover || data?.cover_url))
    );
  const panelFadedCover = displayCover ?? data?.cover_url ?? null;

  useEffect(() => {
    if (!canRevealPanelBg) {
      setPanelBgRevealed(false);
      setPanelRevealLinger(false);
      setPanelRevealHoverSuppressed(false);
    }
  }, [canRevealPanelBg]);

  useEffect(() => {
    return () => {
      if (panelRevealLingerTimer.current != null) {
        window.clearTimeout(panelRevealLingerTimer.current);
      }
    };
  }, []);

  const onPanelRevealEnter = () => {
    if (panelRevealLingerTimer.current != null) {
      window.clearTimeout(panelRevealLingerTimer.current);
      panelRevealLingerTimer.current = null;
    }
    setPanelRevealLinger(true);
  };

  const onPanelRevealLeave = () => {
    if (panelRevealLingerTimer.current != null) {
      window.clearTimeout(panelRevealLingerTimer.current);
      panelRevealLingerTimer.current = null;
    }
    // Hide as soon as the pointer leaves the panel (no linger).
    setPanelRevealLinger(false);
    setPanelRevealHoverSuppressed(false);
  };

  const togglePanelBgReveal = () => {
    setPanelBgRevealed((v) => {
      const next = !v;
      // When hiding chrome, ignore hover peek until the pointer leaves.
      setPanelRevealHoverSuppressed(next);
      return next;
    });
  };

  useEffect(() => {
    if (!canRevealPanelBg) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.isContentEditable)
      ) {
        return;
      }
      if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        togglePanelBgReveal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canRevealPanelBg]);

  const trackPanelReleaseDate =
    versionSource?.display_date ??
    (versionSource?.date_iso ? formatTrackDate(versionSource.date_iso) : null) ??
    (panelDateIso ? formatTrackDate(panelDateIso) : null) ??
    data?.display_date ??
    null;

  const trackPanelMeta = nowPlayingTitle ? parseTrackPanelMeta(nowPlayingTitle) : null;
  const labelLogoSrc = data?.label_logo_url || DEFAULT_LABEL_URL;
  const showMobilePlayerMeta = false;
  const showPanelReleaseMeta = !showTrackPanel;
  /* Label logo / Distributed by / Spotify codes: Overview + Gallery only when embedded. */
  const showPanelLabel =
    showPanelReleaseMeta &&
    (!embedded || tab === "overview" || tab === "gallery");
  /* Spotify / QR codes: Overview only (not tracklist / gallery). */
  const showPanelCodes = showPanelReleaseMeta && tab === "overview";
  const showEmbeddedReleaseHead = embedded;
  /** Banner: info body is toggleable; player + neighbors stay mounted separately. */
  const pageCanvasActive = bannerLayout && showPanelCanvas;
  const scenicBannerUrl =
    data?.banner_url ||
    data?.gallery_photo_url ||
    data?.photocards?.landscape_front ||
    albumCover ||
    null;
  const coverBannerUrl = data?.cover_banner_url || null;
  const canFlipBanner = Boolean(scenicBannerUrl && coverBannerUrl);

  const pageClass = [
    "release-page",
    embedded ? "release-page--embedded" : "",
    stacked ? "release-page--stacked" : "",
    bannerLayout ? "release-page--banner-layout" : "",
    mobileLandscape ? "release-page--mobile-landscape" : "",
    tabletLayout ? "release-page--tablet" : "",
    layout === "tablet-portrait" ? "release-page--tablet-portrait" : "",
    layout === "tablet-landscape" ? "release-page--tablet-landscape" : "",
    tab === "overview" ? "release-page--overview" : "",
    scrollBody ? "release-page--scroll" : "",
    tab === "gallery" && (stacked || mobileLandscape)
      ? "release-page--tab-gallery"
      : "",
    beatActive ? "release-page--beat-ready" : "",
    isPlaying ? "release-page--playing" : "",
    hasGlobalCurrent && isTapePlayback ? "release-page--tape" : "",
    hasGlobalCurrent && isVinylPlayback ? "release-page--vinyl" : "",
    pageCanvasActive ? "release-page--canvas" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const mountTracklist = tab === "tracklist" || Boolean(playingPath);
  const cachedTracklist = getCachedReleaseTracklist(bandId, releaseId);
  const cachedGallery = getCachedReleaseGallery(bandId, releaseId);
  const showPageBody = Boolean(
    data ||
      (tab === "tracklist" && cachedTracklist) ||
      (tab === "gallery" && (data || cachedGallery))
  );
  const tracklistMeta = {
    releaseNavigateId: data?.navigate_release_id ?? releaseId,
    artistName: data?.artist_name ?? cachedTracklist?.artist_name ?? "",
    releaseTitle: data?.title ?? cachedTracklist?.title ?? "",
  };

  /** Banner (mobile portrait tracklist): viz lives on the more-info row, not floating over the dock. */
  const bannerVizOnMoreInfo = bannerLayout && globalMusic.hasTrack;
  const panelTools =
    canRevealPanelBg || (globalMusic.hasTrack && !bannerVizOnMoreInfo) ? (
      <div className="release-page__panel-tools">
        {globalMusic.hasTrack && !bannerVizOnMoreInfo ? (
          <button
            type="button"
            className={`release-page__panel-viz${
              globalMusic.visualizerOpen ? " is-active" : ""
            }${panelRevealLinger ? " is-lingering" : ""}`}
            aria-label={
              globalMusic.visualizerOpen ? "Exit visualizer" : "Visualizer"
            }
            aria-pressed={globalMusic.visualizerOpen}
            title="Visualizer"
            onClick={() => globalMusicToggleVisualizer()}
          >
            <IconVisualizer className="release-page__panel-viz-icon" />
          </button>
        ) : null}
        {canRevealPanelBg ? (
          <button
            type="button"
            className={`release-page__panel-reveal${
              panelBgRevealed ? " is-active" : ""
            }${panelRevealLinger ? " is-lingering" : ""}`}
            aria-label={panelBgRevealed ? "Exit Canvas" : "Canvas"}
            aria-pressed={panelBgRevealed}
            title="Canvas"
            onClick={togglePanelBgReveal}
          >
            <IconPanelArt className="release-page__panel-reveal-icon" />
          </button>
        ) : null}
      </div>
    ) : null;

  const panelAside = data ? (
    <aside
      className={`release-page__panel${showTrackPanel ? " release-page__panel--track" : ""}${
        showPanelCanvas && !pageCanvasActive ? " release-page__panel--canvas" : ""
      }${bannerLayout ? " release-page__panel--banner" : ""}${
        showMobilePlayerMeta ? " release-page__panel--mobile-player" : ""
      }${panelBgRevealed && canRevealPanelBg ? " is-bg-revealed" : ""}${
        panelRevealHoverSuppressed ? " is-reveal-hover-suppressed" : ""
      }`}
      style={
        showTrackPanel && panelFadedCover
          ? ({ ["--panel-fade" as string]: `url("${panelFadedCover}")` } as CSSProperties)
          : undefined
      }
      onMouseEnter={onPanelRevealEnter}
      onMouseLeave={onPanelRevealLeave}
    >
      {showPanelCanvas && !pageCanvasActive && (
        <div className="release-page__panel-canvas-layer" aria-hidden>
          <video
            key={displayCanvas}
            ref={canvasVideoRef}
            className="release-page__panel-canvas"
            src={displayCanvas!}
            autoPlay
            loop
            muted
            playsInline
          />
          <div className="release-page__panel-canvas-shade" />
        </div>
      )}
      <div className="release-page__panel-content">
      <div className="release-page__art">
        <div className={`release-page__art-stage${
          bannerLayout
            ? " release-page__art-stage--banner"
            : !effectivePanelCover && panelDiscSrc
              ? " release-page__art-stage--disc-only"
              : ""
        }`}>
          {bannerLayout ? (
            canFlipBanner ? (
              <button
                type="button"
                className={`release-page__banner-flip${
                  bannerFlipped ? " release-page__banner-flip--flipped" : ""
                }`}
                onClick={() => setBannerFlipped((f) => !f)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  void openCoverArtworkViewer();
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === "touch" || e.pointerType === "pen") {
                    const timer = window.setTimeout(() => {
                      void openCoverArtworkViewer();
                    }, 550);
                    const clear = () => {
                      window.clearTimeout(timer);
                      e.currentTarget.releasePointerCapture?.(e.pointerId);
                      e.currentTarget.removeEventListener("pointerup", clear);
                      e.currentTarget.removeEventListener("pointercancel", clear);
                    };
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    e.currentTarget.addEventListener("pointerup", clear);
                    e.currentTarget.addEventListener("pointercancel", clear);
                  }
                }}
                aria-label={bannerFlipped ? "Show photo banner" : "Show cover banner"}
              >
                <span className="release-page__banner-flip-scene">
                  <span
                    className="release-page__banner-flip-face release-page__banner-flip-face--front"
                    style={{ backgroundImage: `url("${scenicBannerUrl}")` }}
                  />
                  <span
                    className="release-page__banner-flip-face release-page__banner-flip-face--back"
                    style={{ backgroundImage: `url("${coverBannerUrl}")` }}
                  />
                </span>
              </button>
            ) : (
              <button
                type="button"
                className="release-page__banner-bg"
                style={{
                  backgroundImage: scenicBannerUrl
                    ? `url("${scenicBannerUrl}")`
                    : undefined,
                }}
                onClick={() => void openCoverArtworkViewer()}
                onContextMenu={(e) => {
                  e.preventDefault();
                  void openCoverArtworkViewer();
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === "touch" || e.pointerType === "pen") {
                    const timer = window.setTimeout(() => {
                      void openCoverArtworkViewer();
                    }, 550);
                    const clear = () => {
                      window.clearTimeout(timer);
                      e.currentTarget.releasePointerCapture?.(e.pointerId);
                      e.currentTarget.removeEventListener("pointerup", clear);
                      e.currentTarget.removeEventListener("pointercancel", clear);
                    };
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    e.currentTarget.addEventListener("pointerup", clear);
                    e.currentTarget.addEventListener("pointercancel", clear);
                  }
                }}
                aria-label="Browse release artwork"
              />
            )
          ) : canFlipBanner ? (
            <button
              type="button"
              className={`release-page__banner-flip release-page__banner-flip--desktop${
                bannerFlipped ? " release-page__banner-flip--flipped" : ""
              }`}
              onClick={() => setBannerFlipped((f) => !f)}
              aria-label={bannerFlipped ? "Show photo banner" : "Show cover banner"}
            >
              <span className="release-page__banner-flip-scene">
                <span
                  className="release-page__banner-flip-face release-page__banner-flip-face--front"
                  style={{ backgroundImage: `url("${scenicBannerUrl}")` }}
                />
                <span
                  className="release-page__banner-flip-face release-page__banner-flip-face--back"
                  style={{ backgroundImage: `url("${coverBannerUrl}")` }}
                />
              </span>
            </button>
          ) : null}
          {effectivePanelCover && !(bannerLayout && bannerFlipped) && (
            <div
              className={`release-page__cover-wrap${
                bannerLayout ? " release-page__cover-wrap--banner-cover" : ""
              }${canFlipCover ? " release-page__cover-wrap--flippable" : ""}${
                coverFlipped ? " release-page__cover-wrap--flipped" : ""
              }`}
            >
              <button
                type="button"
                className="release-page__cover-flip"
                onClick={(e) => {
                  if (canFlipCover) setCoverFlipped((f) => !f);
                  e.currentTarget.blur();
                }}
                aria-label={canFlipCover ? "Flip cover" : undefined}
                disabled={!canFlipCover}
              >
                <span className="release-page__cover-scene">
                  <span className="release-page__cover-face release-page__cover-face--front">
                    {coverFadeFrom ? (
                      coverFadeFrom.video ? (
                        <video
                          src={coverFadeFrom.url}
                          className="release-page__cover release-page__cover--video release-page__cover--fade-out"
                          autoPlay
                          loop
                          muted
                          playsInline
                          draggable={false}
                        />
                      ) : (
                        <img
                          src={coverFadeFrom.url}
                          alt=""
                          className="release-page__cover release-page__cover--fade-out"
                          draggable={false}
                        />
                      )
                    ) : null}
                    {panelCoverIsVideo ? (
                      <video
                        src={effectivePanelCover!}
                        className={`release-page__cover release-page__cover--video${
                          coverFadeFrom ? " release-page__cover--fade-in" : ""
                        }`}
                        autoPlay
                        loop
                        muted
                        playsInline
                        draggable={false}
                        onError={() => setCoverFailed(true)}
                      />
                    ) : (
                      <img
                        src={effectivePanelCover}
                        alt=""
                        className={`release-page__cover${
                          coverFadeFrom ? " release-page__cover--fade-in" : ""
                        }`}
                        draggable={false}
                        onError={() => setCoverFailed(true)}
                      />
                    )}
                  </span>
                  {canFlipCover && displayCoverBack ? (
                    <span className="release-page__cover-face release-page__cover-face--back">
                      <img
                        src={displayCoverBack}
                        alt=""
                        className="release-page__cover release-page__cover--back"
                        draggable={false}
                      />
                    </span>
                  ) : null}
                </span>
              </button>
              {!coverFlipped ? (
                <button
                  type="button"
                  className="release-page__cover-zoom"
                  onClick={(e) => {
                    e.stopPropagation();
                    void openCoverArtworkViewer();
                  }}
                  aria-label="Browse release artwork"
                >
                  <IconZoom />
                </button>
              ) : null}
            </div>
          )}
          {(!hasActiveTrack ? data.playback_kind !== "tape" : !isTapePlayback) &&
            !(bannerLayout && bannerFlipped) && (
            <img
              key={panelDiscSrc}
              src={panelDiscSrc}
              alt=""
              className={[
                "release-page__disc",
                bannerLayout ? "release-page__disc--banner" : "",
                hasActiveTrack ? "release-page__disc--spin" : "",
                hasActiveTrack && !isPlaying ? "release-page__disc--spin-paused" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              draggable={false}
            />
          )}
        </div>
        {(hasActiveTrack ? isTapePlayback : data.playback_kind === "tape") && isPlaying && (
          <span className="release-page__tape-badge">TAPE</span>
        )}
      </div>

      {embedded ? (
        <div className="release-page__embed-under-cover">
          {topLogoUrl ? (
            <MediaBeatFrame variant="logo">
              <img
                src={topLogoUrl}
                alt=""
                className="release-page__brand-logo release-page__brand-logo--embed"
                draggable={false}
              />
            </MediaBeatFrame>
          ) : (
            <h2 className="release-page__embed-title">{data.title}</h2>
          )}
        </div>
      ) : null}

      {bannerLayout ? (
        <div className="release-page__more-info-row">
          <button
            type="button"
            className={`release-page__more-info${moreInfoOpen ? " is-open" : ""}${
              showTrackPanel && trackPanelMeta
                ? " release-page__more-info--track"
                : " release-page__more-info--release"
            }`}
            onClick={() => setMoreInfoOpen((o) => !o)}
            aria-expanded={moreInfoOpen}
          >
            <span className="release-page__more-info-label">
              {showTrackPanel && trackPanelMeta
                ? trackPanelMeta.mainTitle
                : data.title}
            </span>
          </button>
          {bannerVizOnMoreInfo ? (
            <button
              type="button"
              className={`release-page__panel-viz release-page__panel-viz--more-info${
                globalMusic.visualizerOpen ? " is-active" : ""
              }`}
              aria-label={
                globalMusic.visualizerOpen ? "Exit visualizer" : "Visualizer"
              }
              aria-pressed={globalMusic.visualizerOpen}
              title="Visualizer"
              onClick={(e) => {
                e.stopPropagation();
                globalMusicToggleVisualizer();
              }}
            >
              <IconVisualizer className="release-page__panel-viz-icon" />
            </button>
          ) : null}
        </div>
      ) : null}

      <MsDisclosure open={!bannerLayout || moreInfoOpen}>
      <div
        className={`release-page__panel-meta${
          bannerLayout ? " release-page__panel-meta--glass" : ""
        }`}
        ref={panelMetaRef}
      >
        <div className="release-page__panel-fit" ref={panelFitRef}>
          <div className="release-page__panel-fit-inner" ref={panelFitInnerRef}>
        <div className="release-page__panel-body">
          <div className="release-page__brand-row">
            {panelArtistIcon || panelArtistLogo ? (
              <button
                type="button"
                className="release-page__artist-link release-page__brand-row-btn"
                onClick={() => onOpenArtist(bandId)}
                aria-label={`Open ${data.artist_name}`}
              >
                {panelArtistIcon && (
                  <MediaBeatFrame variant="logo">
                    <img
                      src={panelArtistIcon}
                      alt=""
                      className="release-page__meta-icon"
                    />
                  </MediaBeatFrame>
                )}
                {panelArtistLogo && (
                  <MediaBeatFrame variant="logo">
                    <img
                      src={panelArtistLogo}
                      alt=""
                      className="release-page__meta-logo"
                    />
                  </MediaBeatFrame>
                )}
              </button>
            ) : (
              <button
                type="button"
                className="release-page__artist-link release-page__artist-link--text"
                onClick={() => onOpenArtist(bandId)}
              >
                {data.artist_name}
              </button>
            )}
          </div>

          {showTrackPanel && trackPanelMeta ? (
              <div className="release-page__track-panel">
                <h2 className="release-page__track-panel-title">
                  {trackPanelMeta.mainTitle}
                </h2>
                {trackPanelMeta.lines
                  .filter((line) => line.kind === "cover")
                  .map((line, i) =>
                    line.kind === "cover" ? (
                      <p
                        key={`cover-${i}`}
                        className="release-page__track-panel-cover"
                      >
                        <button
                          type="button"
                          className="release-page__person-link"
                          onClick={() => void openPersonName(line.artist)}
                        >
                          {line.artist}
                        </button>{" "}
                        cover
                      </p>
                    ) : null
                  )}
                {trackPanelReleaseDate && (
                  <p className="release-page__track-panel-date">
                    Released on {trackPanelReleaseDate}
                  </p>
                )}
                {panelActionTrack?.version_label ? (
                  <p className="release-page__track-panel-format">
                    {/version$/i.test(panelActionTrack.version_label.trim())
                      ? panelActionTrack.version_label
                      : `${panelActionTrack.version_label} version`}
                  </p>
                ) : null}
                {trackPanelMeta.versionLabel && (
                  <p className="release-page__track-panel-version">
                    {trackPanelMeta.versionLabel}
                  </p>
                )}
                {trackPanelMeta.lines
                  .filter(isAdaptationLine)
                  .map((line, i) => (
                    <p key={`adapt-${i}`} className="release-page__track-panel-line">
                      {line.text}
                    </p>
                  ))}
                {versionSource && (
                  <p className="release-page__track-panel-source">
                    Taken from{versionSource.is_single ? " the " : " "}
                    <button
                      type="button"
                      className="release-page__release-link"
                      onClick={() =>
                        onOpenRelease(
                          versionSource.navigate_band_id ?? bandId,
                          versionSource.navigate_release_id
                        )
                      }
                    >
                      {versionSource.album_title}
                    </button>
                    {versionSource.is_single ? " single" : ""}
                  </p>
                )}
                {trackPanelMeta.lines
                  .filter(
                    (line) =>
                      !isAdaptationLine(line) && line.kind !== "cover"
                  )
                  .map((line, i) => {
                  if (line.kind === "cover") {
                    return null;
                  }
                  if (line.kind === "featuring") {
                    return (
                      <p key={i} className="release-page__track-panel-line">
                        Featuring{" "}
                        {line.artists.map((name, j) => (
                          <span key={name}>
                            {j > 0 && (j === line.artists.length - 1 ? " and " : ", ")}
                            <button
                              type="button"
                              className="release-page__person-link"
                              onClick={() => void openPersonName(name)}
                            >
                              {name}
                            </button>
                          </span>
                        ))}
                      </p>
                    );
                  }
                  if (line.kind === "performer") {
                    return (
                      <p key={i} className="release-page__track-panel-line">
                        Performed by{" "}
                        <button
                          type="button"
                          className="release-page__person-link"
                          onClick={() => void openPersonName(line.artist)}
                        >
                          {line.artist}
                        </button>
                      </p>
                    );
                  }
                  if (line.kind === "other") {
                    return (
                      <p key={i} className="release-page__track-panel-line">
                        {line.text}
                      </p>
                    );
                  }
                  return null;
                })}
                {trackWriters.length > 0 && (
                  <p className="release-page__track-panel-writers">
                    Written by{" "}
                    {trackWriters.map((name, i) => (
                      <span key={name}>
                        {i > 0 && (i === trackWriters.length - 1 ? " and " : ", ")}
                        <button
                          type="button"
                          className="release-page__person-link"
                          onClick={() => void openPersonName(name)}
                        >
                          {name}
                        </button>
                      </span>
                    ))}
                  </p>
                )}
              </div>
          ) : (
            <>
              <div className="release-page__panel-head">
                {!showEmbeddedReleaseHead ? (
                  <h1 className="release-page__album-title">{data.title}</h1>
                ) : null}
                {data.display_date && (
                  <p className="release-page__date">{data.display_date}</p>
                )}
                {!showEmbeddedReleaseHead ? (
                  <p className="release-page__type-line">
                    {data.category ? (
                      <button
                        type="button"
                        className="release-page__type-link"
                        onClick={() =>
                          onBrowseArtistAudio(bandId, data.category, {
                            compilationBoxSetsOnly:
                              data.category === "compilations" &&
                              data.release_type === "Box set",
                          })
                        }
                      >
                        {data.release_type}
                      </button>
                    ) : (
                      data.release_type
                    )}{" "}
                    by{" "}
                    <button
                      type="button"
                      className="release-page__artist-link release-page__artist-link--inline"
                      onClick={() => onOpenArtist(bandId)}
                    >
                      {data.artist_name}
                    </button>
                  </p>
                ) : null}
                {data.source_artist && (
                  <p className="release-page__source">Source: {data.source_artist}</p>
                )}
                {data.taken_from && (
                  <p className="release-page__track-panel-source">
                    Taken from{data.taken_from.is_single ? " the " : " "}
                    <button
                      type="button"
                      className="release-page__release-link"
                      onClick={() =>
                        onOpenRelease(
                          data.taken_from!.navigate_band_id ?? bandId,
                          data.taken_from!.navigate_release_id
                        )
                      }
                    >
                      {data.taken_from.album_title}
                    </button>
                    {data.taken_from.is_single ? " single" : ""}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
          </div>

          {showPanelReleaseMeta && (data.subgenres.length > 0 || data.producer) && (
            <div className="release-page__panel-credits" ref={panelCreditsRef}>
              {data.subgenres.length > 0 && (
                <p className="release-page__subgenres">
                  {data.subgenres.map((s, i) => (
                    <span key={s.id} className="release-page__subgenre-item">
                      {i > 0 && i % 2 === 0 ? <br /> : null}
                      {i > 0 && i % 2 !== 0 ? " · " : null}
                      <button
                        type="button"
                        className="release-page__genre-link"
                        onClick={() => onOpenCatalogSubgenre?.(s.id, s.name)}
                      >
                        {s.name}
                      </button>
                    </span>
                  ))}
                </p>
              )}
              {data.producer && (
                <p className="release-page__producer">
                  Produced by{" "}
                  {data.producer.split(/[;,]/).map((name, i) => {
                    const trimmed = name.trim();
                    if (!trimmed) return null;
                    return (
                      <span key={`${trimmed}-${i}`}>
                        {i > 0 && ", "}
                        <button
                          type="button"
                          className="release-page__person-link"
                          onClick={() => onOpenCatalogProducer?.(trimmed)}
                        >
                          {trimmed}
                        </button>
                      </span>
                    );
                  })}
                </p>
              )}
            </div>
          )}

        </div>

          {!bannerLayout ? (
          <div className="release-page__panel-bottom" ref={panelBottomRef}>
          {showPanelLabel && data.label && (
            <div className="release-page__label" ref={panelLabelRef}>
              <button
                type="button"
                className="release-page__label-logo-btn"
                onClick={() => onOpenCatalogLabel?.(data.label!)}
                aria-label={
                  isSelfReleasedLabel(data.label)
                    ? data.label!
                    : `Distributed by ${data.label}`
                }
                title={
                  isSelfReleasedLabel(data.label)
                    ? data.label!
                    : `Distributed by ${data.label}`
                }
              >
                <img
                  src={labelLogoSrc}
                  alt={data.label}
                  className="release-page__label-logo"
                />
              </button>
            </div>
          )}

          {showPanelCodes && (data.spotify_url || data.qr_url) && (
            <div className="release-page__extras">
              {data.spotify_url && (
                <img src={data.spotify_url} alt="Spotify" className="release-page__spotify" />
              )}
              {data.qr_url && (
                <img src={data.qr_url} alt="QR" className="release-page__qr" />
              )}
            </div>
          )}

          <div className="release-page__panel-footer">
          {panelTools}
          {data.prev || data.next ? (
            <div className="release-page__panel-bottom-bar">
              {data.prev ? (
                <ReleaseNeighborLink
                  neighbor={data.prev}
                  direction="prev"
                  onClick={() =>
                    onOpenRelease(
                      data.prev!.navigate_band_id ?? bandId,
                      data.prev!.navigate_release_id || data.prev!.id
                    )
                  }
                />
              ) : (
                <span className="release-page__neighbor-spacer" />
              )}
              {data.next ? (
                <ReleaseNeighborLink
                  neighbor={data.next}
                  direction="next"
                  onClick={() =>
                    onOpenRelease(
                      data.next!.navigate_band_id ?? bandId,
                      data.next!.navigate_release_id || data.next!.id
                    )
                  }
                />
              ) : (
                <span className="release-page__neighbor-spacer" />
              )}
            </div>
          ) : null}
        </div>
        </div>
          ) : showPanelLabel || showPanelCodes ? (
            <>
              {showPanelLabel && data.label && (
                <div className="release-page__label" ref={panelLabelRef}>
                  <button
                    type="button"
                    className="release-page__label-logo-btn"
                    onClick={() => onOpenCatalogLabel?.(data.label!)}
                    aria-label={
                      isSelfReleasedLabel(data.label)
                        ? data.label!
                        : `Distributed by ${data.label}`
                    }
                    title={
                      isSelfReleasedLabel(data.label)
                        ? data.label!
                        : `Distributed by ${data.label}`
                    }
                  >
                    <img
                      src={labelLogoSrc}
                      alt={data.label}
                      className="release-page__label-logo"
                    />
                  </button>
                </div>
              )}
              {showPanelCodes && (data.spotify_url || data.qr_url) && (
                <div className="release-page__extras">
                  {data.spotify_url && (
                    <img src={data.spotify_url} alt="Spotify" className="release-page__spotify" />
                  )}
                  {data.qr_url && (
                    <img src={data.qr_url} alt="QR" className="release-page__qr" />
                  )}
                </div>
              )}
            </>
          ) : null}
      </div>
      </MsDisclosure>

      {bannerLayout ? (
        <div className="release-page__panel-dock" ref={panelBottomRef}>
            <div className="release-page__panel-footer">
            {panelTools}
            {data.prev || data.next ? (
              <div className="release-page__panel-bottom-bar">
                {data.prev ? (
                  <ReleaseNeighborLink
                    neighbor={data.prev}
                    direction="prev"
                    onClick={() =>
                      onOpenRelease(
                        data.prev!.navigate_band_id ?? bandId,
                        data.prev!.navigate_release_id || data.prev!.id
                      )
                    }
                  />
                ) : (
                  <span className="release-page__neighbor-spacer" />
                )}
                {data.next ? (
                  <ReleaseNeighborLink
                    neighbor={data.next}
                    direction="next"
                    onClick={() =>
                      onOpenRelease(
                        data.next!.navigate_band_id ?? bandId,
                        data.next!.navigate_release_id || data.next!.id
                      )
                    }
                  />
                ) : (
                  <span className="release-page__neighbor-spacer" />
                )}
              </div>
            ) : null}
            </div>
        </div>
      ) : null}
      </div>
    </aside>
  ) : null;

  return (
    <div className={pageClass}>
      <div className="release-page__bg-stack" aria-hidden>
        {bgLayers.outgoing && (
          <div
            className="release-page__bg release-page__bg--visible release-page__bg--out"
            style={{ backgroundImage: `url("${bgLayers.outgoing}")` }}
          />
        )}
        {bgLayers.current && (
          <div
            className={`release-page__bg release-page__bg--visible${bgLayers.outgoing ? " release-page__bg--in" : ""}`}
            style={{ backgroundImage: `url("${bgLayers.current}")` }}
          />
        )}
        {pageCanvasActive && displayCanvas ? (
          <div className="release-page__bg-canvas" aria-hidden>
            <video
              key={displayCanvas}
              ref={canvasVideoRef}
              className="release-page__bg-canvas-video"
              src={displayCanvas}
              autoPlay
              loop
              muted
              playsInline
            />
            <div className="release-page__bg-canvas-shade" />
          </div>
        ) : null}
        <MediaBeatFx />
      </div>

      {!embedded ? (
        <div className="release-page__chrome">
          <header className="release-page__top">
            <div className="release-page__top-left">
              <button
                type="button"
                className="release-page__back"
                onClick={handleBack}
                aria-label={backAriaLabel}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M15 6l-6 6 6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {seriesBackUsesIcon ? (
                  <img
                    src={franchiseReferrer!.franchiseIconUrl!}
                    alt=""
                    className="series-subseries-page__back-icon"
                  />
                ) : backLabel ? (
                  <span
                    className={
                      backLabel === "Back"
                        ? "series-subseries-page__back-label series-subseries-page__back-label--short"
                        : undefined
                    }
                  >
                    {backLabel}
                  </span>
                ) : null}
              </button>
            </div>
            <div className="release-page__top-center">
              {topLogo}
              {!topLogo && data && (
                <TopBarTitle
                  text={data.title}
                  className="release-page__title-center"
                />
              )}
            </div>
            <div className="release-page__top-right">
              <MediaInlineSearch
                mode="artist-releases"
                bandId={bandId}
                onSelectRelease={(rid) => onOpenRelease(bandId, rid)}
                onSelectTrack={(path, title) => {
                  onTab("tracklist");
                  void handlePlayTrack(path, title);
                }}
              />
              <AppMenu
                onImport={onImport}
                onSync={onSync}
                onChooseSource={onChooseSource}
                isAdmin={isAdmin}
                userId={userId}
                adaptiveThemeActive
                onSwitchProfile={onSwitchProfile}
                onEditProfile={onEditProfile}
                menuVariant="release"
                onEditAbout={isAdmin ? () => setAboutEditOpen(true) : undefined}
                onAddMember={
                  isAdmin
                    ? () => {
                        setEditingStaff(null);
                        setStaffName("");
                        setStaffPhoto("");
                        setStaffRolesText("");
                        setStaffRoleMenuOpen(false);
                        setAddStaffOpen(true);
                      }
                    : undefined
                }
                onRefreshMetadata={
                  isAdmin ? () => void handleRefreshMetadata() : undefined
                }
                onFetchLyrics={
                  isAdmin ? () => void handleFetchLyrics() : undefined
                }
                onSetLyrics={isAdmin ? () => setLyricsSetOpen(true) : undefined}
                onFetchVideos={
                  isAdmin ? () => void handleFetchVideos() : undefined
                }
                onSetVideo={isAdmin ? () => setVideoSetOpen(true) : undefined}
                onWriteFileTags={
                  isAdmin && !isPhone ? () => setFileTagsOpen(true) : undefined
                }
                onRefreshTracklist={() => handleRefreshTracklist()}
                refreshIncludeBio={refreshWiki}
                onRefreshIncludeBioChange={setRefreshWiki}
                refreshIncludeLabel="Include description"
              />
            </div>
          </header>

          <FirstLoadNavSlot
            open={releaseTabsReveal.show}
            intro={releaseTabsReveal.intro}
          >
            <nav className="release-page__tabs">
              {pageTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={tab === t.id ? "active" : ""}
                  onClick={() => onTab(t.id)}
                >
                  <span>{t.label}</span>
                </button>
              ))}
            </nav>
          </FirstLoadNavSlot>

          {stacked && tab === "tracklist" && !bannerLayout && (
            <nav className="release-page__subtabs" aria-label="Tracklist views">
              <button
                type="button"
                className={mobileTrackView === "player" ? "active" : ""}
                onClick={() => setMobileTrackView("player")}
              >
                <span>PLAYER</span>
              </button>
              <button
                type="button"
                className={mobileTrackView === "tracks" ? "active" : ""}
                onClick={() => setMobileTrackView("tracks")}
              >
                <span>TRACKS</span>
              </button>
            </nav>
          )}

          {tab === "gallery" && galleryTabsMeta.length > 1 && (
            <nav
              className="release-page__subtabs release-page__subtabs--gallery"
              aria-label="Gallery sections"
            >
              {galleryTabsMeta.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={galleryTab === t.id ? "active" : ""}
                  onClick={() => setGalleryTab(t.id)}
                >
                  <span>{t.label}</span>
                </button>
              ))}
            </nav>
          )}
        </div>
      ) : null}

      {busy && (
        <p className="release-page__status release-page__status--loading" role="status">
          {busy}
        </p>
      )}
      {error && (
        <p className="release-page__status release-page__status--error" role="alert">
          {error}
        </p>
      )}

      {showPageBody && (
        <div className="release-page__body">
          {panelAside}

          <main className="release-page__main">
            {tab === "overview" && data && (
              <div
                className={[
                  "release-page__overview",
                  isVaRelease ? "release-page__overview--va" : "",
                  isVaRelease && vaOverviewNoSingles
                    ? "release-page__overview--no-singles"
                    : "",
                  hasOverviewBottomSection ? "" : "release-page__overview--compact-lineup",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className="release-page__overview-top" ref={overviewTopRef}>
                  {(data.description ||
                    data.needs_metadata_fetch ||
                    data.needs_description_fetch) && (
                    <div className="release-page__desc-block">
                      <div
                        className={`release-page__desc-scroll${
                          stacked
                            ? overviewDescExpanded
                              ? " release-page__desc-scroll--expanded"
                              : " release-page__desc-scroll--collapsed"
                            : ""
                        }`}
                        ref={overviewDescRef}
                      >
                        {data.description ? (
                          <>
                            {data.description.split(/\n+/).map((p, i) => (
                              <p key={i} className="release-page__desc-para">
                                {p}
                              </p>
                            ))}
                          </>
                        ) : data.needs_metadata_fetch ||
                          data.needs_description_fetch ? (
                          <p className="muted">Loading description…</p>
                        ) : null}
                      </div>
                      {stacked && data.description && (
                        <button
                          type="button"
                          className="release-page__desc-toggle"
                          onClick={() => setOverviewDescExpanded((o) => !o)}
                        >
                          {overviewDescExpanded ? "Show less" : "Read more"}
                        </button>
                      )}
                    </div>
                  )}

                  {showOverviewSide && (
                    <div className="release-page__overview-side">
                      {showOverviewPhotocards &&
                        (!isVaRelease || vaHasDescription) && (
                        <div
                          className={`release-page__photocards${
                            photocardsCoverOnly
                              ? " release-page__photocards--cover-only"
                              : ""
                          }`}
                          ref={overviewPhotocardsRef}
                        >
                          <ReleasePhotocardGroup cards={overviewPhotocards} />
                        </div>
                      )}

                    </div>
                  )}
                </div>

                {showOverviewBottom && (
                  <div className="release-page__overview-bottom">
                {showVaPhotocardsInStack && showVaFeaturedArtists && (
                  <div className="release-page__va-stack">
                    <div
                      className={`release-page__va-photocards-row release-page__va-photocards-row--inline${
                        photocardsCoverOnly
                          ? " release-page__va-photocards-row--cover-only"
                          : ""
                      }`}
                      ref={overviewPhotocardsRef}
                    >
                      <ReleasePhotocardGroup cards={overviewPhotocards} />
                    </div>

                    <section className="release-page__section-glass release-page__lineup release-page__featured-artists release-page__va-panel">
                      <div className="release-page__featured-artists-rows">
                        <div
                          className="release-page__featured-artists-grid"
                          data-count={String(vaFeaturedRow1.length)}
                        >
                          {vaFeaturedRow1.map((artist) => (
                            <FeaturedArtistCard
                              key={artist.band_id ?? artist.name}
                              artist={artist}
                              onSelect={() => openFeaturedArtist(artist)}
                            />
                          ))}
                        </div>
                        {vaFeaturedRow2.length > 0 && (
                          <div
                            className="release-page__featured-artists-grid"
                            data-count={String(vaFeaturedRow2.length)}
                          >
                            {vaFeaturedRow2.map((artist) => (
                              <FeaturedArtistCard
                                key={artist.band_id ?? artist.name}
                                artist={artist}
                                onSelect={() => openFeaturedArtist(artist)}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {showVaFeaturedArtists && !showVaPhotocardsInStack && (
                  <section className="release-page__section-glass release-page__lineup release-page__featured-artists release-page__va-panel">
                    <div className="release-page__featured-artists-rows">
                      <div
                        className="release-page__featured-artists-grid"
                        data-count={String(vaFeaturedRow1.length)}
                      >
                        {vaFeaturedRow1.map((artist) => (
                          <FeaturedArtistCard
                            key={artist.band_id ?? artist.name}
                            artist={artist}
                            onSelect={() => openFeaturedArtist(artist)}
                          />
                        ))}
                      </div>
                      {vaFeaturedRow2.length > 0 && (
                        <div
                          className="release-page__featured-artists-grid"
                          data-count={String(vaFeaturedRow2.length)}
                        >
                          {vaFeaturedRow2.map((artist) => (
                            <FeaturedArtistCard
                              key={artist.band_id ?? artist.name}
                              artist={artist}
                              onSelect={() => openFeaturedArtist(artist)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {showTabbedBottom && data ? (
                  <div className="series-subseries-overview__cast">
                    <div className="series-subseries-overview__cast-tabs">
                      {showSinglesTab ? (
                        <button
                          type="button"
                          className={bottomTab === "singles" ? "active" : ""}
                          onClick={() => setBottomTab("singles")}
                        >
                          Singles
                        </button>
                      ) : null}
                      {showOverviewLineup ? (
                        <button
                          type="button"
                          className={bottomTab === "lineup" ? "active" : ""}
                          onClick={() => setBottomTab("lineup")}
                        >
                          Lineup
                        </button>
                      ) : null}
                      {showReleaseStaff ? (
                        <button
                          type="button"
                          className={bottomTab === "staff" ? "active" : ""}
                          onClick={() => setBottomTab("staff")}
                        >
                          Staff
                        </button>
                      ) : null}
                    </div>

                    {bottomTab === "lineup" && showBandLineup ? (
                      <section className="release-page__section-glass release-page__lineup">
                        <div className="release-page__lineup-grid">
                          {data.lineup.map((m) => (
                            <LineupMiniCard
                              key={m.participation_id ?? m.id}
                              member={m}
                              onSelect={() => setLineupMemberId(m.id)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {bottomTab === "lineup" && showSoloLineup ? (
                      <section className="release-page__section-glass release-page__lineup">
                        <div className="release-page__lineup-grid">
                          <LineupMiniCard
                            member={data.lineup[0]}
                            onSelect={() => setLineupMemberId(data.lineup[0].id)}
                          />
                        </div>
                      </section>
                    ) : null}

                    {bottomTab === "staff" ? (
                      <section className="release-page__section-glass release-page__lineup release-page__staff">
                        {releaseStaff.length > 0 ? (
                          <div className="release-page__lineup-grid">
                            {releaseStaff.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                className="release-lineup-card"
                                onClick={() => {
                                  if (!isAdmin) return;
                                  setEditingStaff(m);
                                  setStaffName(m.name || "");
                                  setStaffPhoto(m.photo_url || "");
                                  setStaffRolesText((m.roles || [])[0] || "");
                                  setStaffRoleMenuOpen(false);
                                  setAddStaffOpen(true);
                                }}
                              >
                                <span className="release-lineup-card__photo">
                                  {m.photo_url ? (
                                    <img src={m.photo_url} alt="" draggable={false} />
                                  ) : (
                                    <span className="release-lineup-card__initials">
                                      {(m.name || "?").slice(0, 2).toUpperCase()}
                                    </span>
                                  )}
                                </span>
                                <span className="release-lineup-card__name">
                                  {m.name}
                                </span>
                                {(m.roles || []).length ? (
                                  <span className="release-lineup-card__roles">
                                    {(m.roles || []).join(" · ")}
                                  </span>
                                ) : null}
                              </button>
                            ))}
                          </div>
                        ) : isAdmin ? (
                          <div className="release-page__staff-empty">
                            <button
                              type="button"
                              className="release-page__staff-add-link"
                              onClick={() => {
                                setEditingStaff(null);
                                setStaffName("");
                                setStaffPhoto("");
                                setStaffRolesText("");
                                setStaffRoleMenuOpen(false);
                                setAddStaffOpen(true);
                              }}
                            >
                              + Add Staff
                            </button>
                          </div>
                        ) : null}
                      </section>
                    ) : null}

                    {bottomTab === "singles" && data.singles.length > 0 ? (
                      <section className="release-page__section-glass release-page__singles">
                        <div className="release-page__singles-grid">
                          {data.singles.map((s) => {
                            const dateLabel = formatTrackDate(
                              s.date_iso ?? s.display_date
                            );
                            const targetId = s.navigate_release_id ?? s.id;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                className="release-page__single"
                                onClick={() => onOpenRelease(bandId, targetId)}
                              >
                                {s.cover_url && (
                                  <span className="release-page__single-cover">
                                    <img src={s.cover_url} alt="" draggable={false} />
                                  </span>
                                )}
                                <span className="release-page__single-title">
                                  {s.title}
                                </span>
                                {dateLabel && (
                                  <span className="release-page__single-date">
                                    {dateLabel}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ) : null}

                    {bottomTab === "singles" &&
                    (data.appears_on?.length ?? 0) > 0 ? (
                      <section className="release-page__section-glass release-page__singles release-page__appears-on">
                        <div className="release-page__singles-grid">
                          {data.appears_on!.map((s) => {
                            const dateLabel = formatTrackDate(
                              s.date_iso ?? s.display_date
                            );
                            const targetId = s.navigate_release_id ?? s.id;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                className="release-page__single"
                                onClick={() => onOpenRelease(bandId, targetId)}
                              >
                                {s.cover_url && (
                                  <span className="release-page__single-cover">
                                    <img src={s.cover_url} alt="" draggable={false} />
                                  </span>
                                )}
                                <span className="release-page__single-title">
                                  {s.title}
                                </span>
                                {dateLabel && (
                                  <span className="release-page__single-date">
                                    {dateLabel}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ) : null}
                  </div>
                ) : null}

                  </div>
                )}

              </div>
            )}

            {(data || cachedTracklist) && mountTracklist && (
              <div
                className={
                  tab === "tracklist"
                    ? "release-page__tracklist-pane"
                    : "release-page__tab-pane--hidden"
                }
              >
                <ReleaseTracklist
                  ref={tracklistRef}
                  bandId={bandId}
                  releaseId={releaseId}
                  releaseNavigateId={tracklistMeta.releaseNavigateId}
                  artistName={tracklistMeta.artistName}
                  releaseTitle={tracklistMeta.releaseTitle}
                  releaseDate={data?.date_iso ?? null}
                  stacked={stacked}
                  compactLyricsHead={stacked || tabletPortrait}
                  playingPath={playingPath}
                  playbackProgress={
                    tab === "tracklist" && hasGlobalCurrent
                      ? globalMusic.progress
                      : 0
                  }
                  mobileView={mobileTrackView}
                  onMobileViewChange={setMobileTrackView}
                  mobileBackdropUrl={displayCover}
                  onActiveTrackChange={setActiveTrack}
                  onPanelActionsChange={handlePanelActionsChange}
                  onResumeTrack={(path) => {
                    setVersionSource(null);
                    const ctx = tracklistRef.current?.findTrackContext(path);
                    void handlePlayTrack(path, ctx?.track.title ?? "", ctx?.art);
                  }}
                  onPlay={(path, title, art, editionLabel, queueOverride) =>
                    void handlePlayTrack(
                      path,
                      title,
                      art,
                      editionLabel,
                      queueOverride
                    )
                  }
                  reloadKey={tracklistKey}
                  isAdmin={isAdmin}
                  onOpenLyricsSet={isAdmin ? () => setLyricsSetOpen(true) : undefined}
                  onPausePlayback={() => globalMusicPause()}
                  onOpenRelease={(bid, rid) => {
                    const currentId =
                      data?.navigate_release_id?.trim() || releaseId;
                    if (currentId && (bid !== bandId || rid !== currentId)) {
                      pushReleaseNavStack({
                        bandId,
                        releaseId: currentId,
                        tab,
                      });
                    }
                    onOpenRelease(bid, rid);
                  }}
                />
              </div>
            )}

            {tab === "gallery" && (
              <ReleaseGallery
                bandId={bandId}
                releaseId={releaseId}
                playingPath={playingPath}
                galleryTab={galleryTabsMeta.length > 1 ? galleryTab : undefined}
                onGalleryTabChange={galleryTabsMeta.length > 1 ? setGalleryTab : undefined}
                hideTabs={galleryTabsMeta.length > 1}
                onTabsMeta={handleGalleryTabsMeta}
              />
            )}
          </main>
        </div>
      )}

      {aboutEditOpen && data && (
        <ReleaseAboutEditModal
          bandId={bandId}
          releaseId={releaseId}
          data={data}
          onClose={() => setAboutEditOpen(false)}
          onSaved={() => void load()}
        />
      )}

      {addStaffOpen ? (
        <ModalPortal
          onClose={() => {
            setAddStaffOpen(false);
            setEditingStaff(null);
            setStaffRoleMenuOpen(false);
          }}
        >
          <div
            className="modal-panel artist-admin-modal"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-panel-header">
              <h3>{editingStaff ? "Edit staff member" : "Add staff member"}</h3>
              <button
                type="button"
                className="modal-close-x"
                onClick={() => {
                  setAddStaffOpen(false);
                  setEditingStaff(null);
                  setStaffRoleMenuOpen(false);
                }}
              >
                ×
              </button>
            </div>
            <div className="artist-admin-form">
              <label>
                Name
                <input
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  autoFocus
                />
              </label>
              <label>
                Photo URL (optional)
                <input
                  value={staffPhoto}
                  onChange={(e) => setStaffPhoto(e.target.value)}
                />
              </label>
              <label className="release-staff-role-field">
                Roles
                <button
                  type="button"
                  className="release-staff-role-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={staffRoleMenuOpen}
                  onClick={() => setStaffRoleMenuOpen((o) => !o)}
                >
                  {staffRolesText || "Select a role…"}
                </button>
                {staffRoleMenuOpen ? (
                  <ul className="release-staff-role-menu" role="listbox">
                    {staffRoleOpts.map((r) => (
                      <li key={r.name}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={staffRolesText === r.name}
                          className={
                            staffRolesText === r.name
                              ? "is-selected"
                              : undefined
                          }
                          onClick={() => {
                            setStaffRolesText(r.name);
                            setStaffRoleMenuOpen(false);
                          }}
                        >
                          {r.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </label>
            </div>
            <div className="modal-panel-actions modal-panel-actions--end">
              {editingStaff ? (
                <button
                  type="button"
                  className="btn"
                  disabled={staffBusy}
                  onClick={() => {
                    void (async () => {
                      if (!editingStaff) return;
                      setStaffBusy(true);
                      try {
                        await removeReleaseStaffMember(
                          bandId,
                          releaseId,
                          editingStaff.id
                        );
                        const ov = await fetchReleaseOverview(bandId, releaseId);
                        setData(ov);
                        setCachedReleaseOverview(
                          bandId,
                          releaseId,
                          "landscape",
                          ov
                        );
                        setAddStaffOpen(false);
                        setEditingStaff(null);
                      } finally {
                        setStaffBusy(false);
                      }
                    })();
                  }}
                >
                  Remove
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn--primary"
                disabled={staffBusy || !staffName.trim()}
                onClick={() => {
                  void (async () => {
                    setStaffBusy(true);
                    try {
                      const roles = staffRolesText.trim()
                        ? [staffRolesText.trim()]
                        : [];
                      if (editingStaff) {
                        await patchReleaseStaffMember(
                          bandId,
                          releaseId,
                          editingStaff.id,
                          {
                            name: staffName.trim(),
                            photo_url: staffPhoto.trim() || null,
                            roles,
                          }
                        );
                      } else {
                        await addReleaseStaffMember(bandId, releaseId, {
                          name: staffName.trim(),
                          photo_url: staffPhoto.trim() || null,
                          roles,
                        });
                      }
                      const ov = await fetchReleaseOverview(bandId, releaseId);
                      setData(ov);
                      setCachedReleaseOverview(
                        bandId,
                        releaseId,
                        "landscape",
                        ov
                      );
                      setStaffName("");
                      setStaffPhoto("");
                      setStaffRolesText("");
                      setStaffRoleMenuOpen(false);
                      setAddStaffOpen(false);
                      setEditingStaff(null);
                      setBottomTab("staff");
                    } finally {
                      setStaffBusy(false);
                    }
                  })();
                }}
              >
                {staffBusy
                  ? editingStaff
                    ? "Saving…"
                    : "Adding…"
                  : editingStaff
                    ? "Save"
                    : "Add"}
              </button>
            </div>
          </div>
        </ModalPortal>
      ) : null}

      {videoSetOpen && data && (
        <ReleaseVideoSetModal
          bandId={bandId}
          releaseId={releaseId}
          artistName={data.artist_name}
          onClose={() => setVideoSetOpen(false)}
          onSaved={handleVideoSaved}
        />
      )}

      {coverViewerIndex != null && coverViewerItems.length > 0 ? (
        <GalleryViewerModal
          items={coverViewerItems}
          index={coverViewerIndex}
          onIndexChange={setCoverViewerIndex}
          onClose={() => setCoverViewerIndex(null)}
        />
      ) : null}

      {lyricsFetchConfirmOpen ? (
        <ConfirmDialog
          title="Fetch lyrics?"
          message="This release already has lyrics for one or more tracks. Fetching again can overwrite existing lyrics files. Continue?"
          confirmLabel="Fetch & overwrite"
          destructive
          onClose={() => setLyricsFetchConfirmOpen(false)}
          onConfirm={() => {
            setLyricsFetchConfirmOpen(false);
            void runFetchLyrics(true);
          }}
        />
      ) : null}

      {lyricsSetOpen && data && (
        <ReleaseLyricsSetModal
          bandId={bandId}
          releaseId={releaseId}
          artistName={data.artist_name}
          onClose={() => setLyricsSetOpen(false)}
          onSaved={() => {
            clearReleaseTracklistCache(bandId, releaseId);
            setTracklistKey((k) => k + 1);
            invalidateWordCloud(bandId);
          }}
        />
      )}

      {fileTagsOpen && data && (
        <ReleaseFileTagsModal
          bandId={bandId}
          releaseId={releaseId}
          releaseTitle={data.title}
          onClose={() => setFileTagsOpen(false)}
          onDone={(message) => {
            setBusy(message);
            window.setTimeout(() => setBusy(""), 4000);
          }}
        />
      )}

      {videoFetchOpen && data && (
        <ReleaseVideoFetchModal
          bandId={bandId}
          artistName={data.artist_name}
          items={videoFetchItems}
          onClose={() => setVideoFetchOpen(false)}
          onApplied={() => setTracklistKey((k) => k + 1)}
        />
      )}

      {lineupMemberId != null && data && (
        <ArtistMemberModal
          artistId={lineupMemberId}
          bandId={bandId}
          bandName={data.artist_name}
          isAdmin={isAdmin}
          onClose={() => setLineupMemberId(null)}
          onOpenArtist={onOpenArtist}
          onDataChanged={() => void load()}
        />
      )}

      {externalArtist && (
        <NotInLibraryDialog
          name={externalArtist.name}
          urls={externalArtist.urls}
          onClose={() => setExternalArtist(null)}
        />
      )}

    </div>
  );
}
