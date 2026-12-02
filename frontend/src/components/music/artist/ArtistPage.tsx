import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  addExternalRelease,
  deleteBand,
  fetchBandOverview,
  fetchBandRelated,
  fetchQuizAvailability,
  importBandLineup,
  refreshBandLineup,
  refreshBandLinks,
  refreshBandMetadata,
  refreshBandPhotos,
  refreshBandRelatedParticipations,
  refreshBandRelatedSimilar,
  updateBandFoldersFromMb,
  fetchArtistFolderIconStatus,
  ensureArtistDesktopIni,
  generateArtistFolderIcons,
} from "../../../api";
import FirstLoadNavSlot from "../../FirstLoadNavSlot";
import { useFirstLoadIntro } from "../../../useFirstLoadIntro";
import {
  getGlobalMusicAudioElement,
  getGlobalMusicSnapshot,
  globalMusicPause,
  globalMusicPlayFrom,
  globalMusicToggle,
  subscribeGlobalMusic,
  type GlobalMusicTrack,
} from "../../../globalMusicPlayer";
import { getStoredProfile } from "../../../auth";
import { getCachedOverview, setCachedOverview } from "../../../overviewCache";
import {
  readSessionEntry,
  sessionCacheKey,
  writeSessionEntry,
} from "../../../sessionCache";
import {
  clearArtistAudioCache,
  getCachedArtistAudio,
  prefetchArtistAudio,
} from "../../../artistAudioCache";
import {
  getCachedArtistGallery,
  clearArtistGalleryCache,
  prefetchArtistGallery,
} from "../../../artistGalleryCache";
import {
  getCachedArtistMediaTab,
  clearArtistMediaTabCache,
  prefetchArtistMediaTab,
} from "../../../artistMediaTabCache";
import {
  pushArtistRoute,
  type ArtistOverviewTab,
  type ArtistSection,
} from "../../../musicRoute";
import { saveSeriesEntryReferrer } from "../../../seriesRoute";
import { moviesLeafFromFolderPath } from "../../../openMediaFromPath";
import {
  applyMediaTheme,
  beginArtistPageSession,
  colorsFromImageUrl,
  endPlaybackThemeSession,
  isPlaybackThemeActive,
} from "../../../mediaTheme";
import {
  isMobilePortraitLayout,
  isStackedArtistLayout,
  useDeviceLayout,
} from "../../../usePhoneLayout";
import type {
  ArtistCard,
  BandOverview,
  CardOrientation,
  LinkCategory,
  RelatedTab,
} from "../../../types";
import AppMenu from "../../AppMenu";
import TopBarTitle from "../../TopBarTitle";
import ConfirmDialog from "../../ConfirmDialog";
import MediaInlineSearch from "../MediaInlineSearch";
import CardOrientationPicker from "../../CardOrientationPicker";
import ReleaseCardLayoutPicker from "../../ReleaseCardLayoutPicker";
import {
  CardOrientationMenu,
  ReleaseCardLayoutMenu,
} from "../../ViewModeMenu";
import { useReleaseCardLayout } from "../../../releaseCardLayoutStore";
import ArtistAbout from "./ArtistAbout";
import ArtistVariousAbout from "./ArtistVariousAbout";
import ArtistContributors from "./ArtistContributors";
import ArtistAudio, {
  ArtistAudioBars,
  useArtistAudio,
} from "./ArtistAudio";
import ArtistGallery, {
  ArtistGalleryBars,
  useArtistGallery,
} from "./ArtistGallery";
import ArtistAboutEditModal from "./ArtistAboutEditModal";
import ArtistLineup, { type LineupTab } from "./ArtistLineup";
import ArtistLinks from "./ArtistLinks";
import ArtistMediaGrid from "./ArtistMediaGrid";
import ArtistTours from "./ArtistTours";
import OfficialUnofficialBar from "../../OfficialUnofficialBar";
import type { TourCard, TourShowTab } from "../../../types";
import MediaBeatFx from "../MediaBeatFx";
import MediaBeatFrame from "../MediaBeatFrame";
import { defaultArtistBgUrl } from "../release/releaseTrackPanelMeta";
import ArtistQuiz, { QUIZ_MODES, type QuizMode } from "./ArtistQuiz";
import ArtistRelated from "./ArtistRelated";
import ArtistRelatedMedia from "./ArtistRelatedMedia";
import AddSimilarModal from "./AddSimilarModal";
import AddProjectModal from "./AddProjectModal";
import ArtistMemberModal from "./ArtistMemberModal";
import MemberFormModal from "./MemberFormModal";
import PlaylistBoot from "../../PlaylistBoot";
import { useBeatPulse } from "../../../useBeatPulse";

const SECTIONS: { id: ArtistSection; label: string }[] = [
  { id: "overview", label: "OVERVIEW" },
  { id: "audio", label: "AUDIO" },
  { id: "video", label: "MOVIES" },
  { id: "series", label: "SERIES" },
  { id: "library", label: "BOOKS" },
  { id: "tours", label: "TOURS" },
  { id: "gallery", label: "GALLERY" },
  { id: "quiz", label: "QUIZ" },
];

const OVERVIEW_TABS: { id: ArtistOverviewTab; label: string }[] = [
  { id: "about", label: "ABOUT" },
  { id: "lineup", label: "LINEUP" },
  { id: "links", label: "LINKS" },
  { id: "related", label: "RELATED" },
];

const LINEUP_TABS: { id: LineupTab; label: string }[] = [
  { id: "official", label: "OFFICIAL" },
  { id: "original", label: "ORIGINAL" },
  { id: "touring", label: "TOURING" },
  { id: "former", label: "FORMER" },
];

const SOLO_LINEUP_TABS: { id: LineupTab; label: string }[] = [
  { id: "official", label: "PERFORMER" },
  { id: "touring", label: "TOURING" },
];

const LINK_TAB_SHORT: Record<LinkCategory, string> = {
  social: "SOCIAL",
  streaming: "STREAM",
  shopping: "SHOP",
  downloads: "DL",
  databases: "DATA",
  lyrics: "LYRICS",
};

const RELATED_TABS: { id: RelatedTab; label: string; short: string }[] = [
  { id: "similar", label: "SIMILAR", short: "SIMILAR" },
  { id: "participations", label: "PROJECTS", short: "PROJECTS" },
];

type Props = {
  bandId: number;
  shell?: ArtistCard | null;
  section: ArtistSection;
  overviewTab: ArtistOverviewTab;
  cardOrientation: CardOrientation;
  isAdmin: boolean;
  userId?: number;
  tourSlug?: string;
  showSlug?: string;
  showTab?: TourShowTab;
  onBack: () => void;
  /** Top-left back label — HOME when opened from home panes, else CATALOG. */
  backLabel?: string;
  onNavigate: (
    section: ArtistSection,
    overviewTab?: ArtistOverviewTab
  ) => void;
  onOpenArtist: (id: number) => void;
  onCountry: (id: number) => void;
  onSubgenre: (id: number) => void;
  onLabel: (label: string) => void;
  onSwitchProfile?: () => void;
  onEditProfile?: () => void;
  onImport: () => void;
  onSync: () => void;
  onChooseSource?: () => void;
  onSetOrientation?: (next: CardOrientation) => void;
  onOpenReleaseNavigate?: (targetBandId: number, releaseId: string) => void;
  onOpenPlaylist?: (slug: string) => void;
  onOpenMediaItem?: (kind: "video" | "library", itemId: string) => void;
  /** Open a Movies leaf from artist VIDEO tab (same entity as MovieStack). */
  onOpenMoviesLeaf?: (
    franchiseId: string,
    filmId: string,
    opts?: { franchiseName?: string; filmTitle?: string }
  ) => void;
  /** Open a Series leaf from artist SERIES tab (folder under Series/…). */
  onOpenSeriesFolder?: (folderPath: string) => void;
  onOpenBooksLeaf?: (
    franchiseId: string,
    bookId?: string,
    opts?: { franchiseName?: string; bookTitle?: string }
  ) => void;
  onOpenGamesLeaf?: (
    franchiseId: string,
    gameId?: string,
    opts?: { franchiseName?: string; gameTitle?: string }
  ) => void;
  onOpenTour?: (tour: TourCard) => void;
};

function pageBgUrl(
  era: BandOverview["eras"][number] | null,
  stacked: boolean
): string | undefined {
  if (!era) return undefined;
  if (stacked) return era.portrait_url ?? era.slide_url ?? undefined;
  return era.landscape_url ?? era.slide_url ?? undefined;
}

export default function ArtistPage({
  bandId,
  shell,
  section,
  overviewTab,
  cardOrientation,
  isAdmin,
  userId,
  tourSlug,
  showSlug,
  showTab,
  onBack,
  backLabel = "CATALOG",
  onNavigate,
  onOpenArtist,
  onCountry,
  onSubgenre,
  onLabel,
  onSwitchProfile,
  onEditProfile,
  onImport,
  onSync,
  onChooseSource,
  onSetOrientation,
  onOpenReleaseNavigate,
  onOpenPlaylist,
  onOpenMediaItem,
  onOpenMoviesLeaf,
  onOpenSeriesFolder,
  onOpenBooksLeaf,
  onOpenGamesLeaf,
  onOpenTour,
}: Props) {
  const [data, setData] = useState<BandOverview | null>(() =>
    getCachedOverview(bandId, cardOrientation)
  );
  const [loading, setLoading] = useState(
    () => !getCachedOverview(bandId, cardOrientation)
  );
  const [error, setError] = useState<string | null>(null);
  const globalMusic = useSyncExternalStore(
    subscribeGlobalMusic,
    getGlobalMusicSnapshot,
    getGlobalMusicSnapshot
  );
  const playingPath = globalMusic.current?.path ?? null;
  const playing = globalMusic.playing;
  const audioSrc = globalMusic.hasTrack ? "global" : null;
  const globalAudioRef = useRef<HTMLAudioElement | null>(null);
  globalAudioRef.current = getGlobalMusicAudioElement();
  const audioRef = globalAudioRef;
  const [refreshBio, setRefreshBio] = useState(false);
  const [busy, setBusy] = useState("");
  const [memberModalId, setMemberModalId] = useState<number | null>(null);
  const [lineupTab, setLineupTab] = useState<LineupTab>("official");
  useEffect(() => {
    if (!data?.show_lineup || !data.lineup) return;
    const tabs = data.is_solo ? SOLO_LINEUP_TABS : LINEUP_TABS;
    const counts: Record<LineupTab, number> = {
      official: data.is_solo
        ? data.solo_performer
          ? 1
          : 0
        : data.lineup.current.length,
      original: data.lineup.founding.length,
      touring: data.lineup.touring?.length ?? 0,
      former: data.lineup.former.length,
    };
    if (counts[lineupTab] > 0) return;
    const next = tabs.find((t) => counts[t.id] > 0);
    if (next) setLineupTab(next.id);
  }, [data, lineupTab]);
  const [linkTab, setLinkTab] = useState<LinkCategory>("social");
  const [addLinkOpen, setAddLinkOpen] = useState(false);
  const [relatedTab, setRelatedTab] = useState<RelatedTab>("similar");
  const [addSubjectMediaOpen, setAddSubjectMediaOpen] = useState(false);
  const [quizMode, setQuizMode] = useState<QuizMode>("discography");
  const [quizAvailability, setQuizAvailability] = useState<Record<
    QuizMode,
    boolean
  > | null>(() =>
    readSessionEntry<Record<QuizMode, boolean>>(
      sessionCacheKey("artist-quiz", String(bandId))
    )
  );
  const [quizAvailabilityReady, setQuizAvailabilityReady] = useState(() =>
    Boolean(
      readSessionEntry<Record<QuizMode, boolean>>(
        sessionCacheKey("artist-quiz", String(bandId))
      )
    )
  );
  const [addSimilarOpen, setAddSimilarOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [audioRefreshKey, setAudioRefreshKey] = useState(0);
  const [mediaRefreshKey, setMediaRefreshKey] = useState(0);
  const [mediaOfficialOnly, setMediaOfficialOnly] = useState(true);
  const [showMediaOfficialBar, setShowMediaOfficialBar] = useState(false);
  useEffect(() => {
    setMediaOfficialOnly(true);
    setShowMediaOfficialBar(false);
  }, [section, bandId]);
  const relatedFetchStarted = useRef(false);
  const lineupImportStarted = useRef(false);
  const loadSeq = useRef(0);
  const [relatedFetchInProgress, setRelatedFetchInProgress] = useState(false);
  const [lineupImporting, setLineupImporting] = useState(false);
  const [topStatus, setTopStatus] = useState("");
  const [aboutEditOpen, setAboutEditOpen] = useState(false);
  const [removeArtistOpen, setRemoveArtistOpen] = useState(false);
  const [removeArtistBusy, setRemoveArtistBusy] = useState(false);
  const [iconOverwriteOpen, setIconOverwriteOpen] = useState(false);
  const [iconOverwriteCount, setIconOverwriteCount] = useState(0);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [vaContributorSort, setVaContributorSort] = useState<
    "tracks" | "compilations" | "name"
  >("tracks");
  const [eraIndex, setEraIndex] = useState(0);
  const [releaseCardLayout, setReleaseCardLayoutPersisted] =
    useReleaseCardLayout(userId);
  const deviceLayout = useDeviceLayout();
  const stacked = isStackedArtistLayout(deviceLayout);
  const mobilePortrait = isMobilePortraitLayout(deviceLayout);
  const portraitMenuChrome = stacked;
  const cachedAudio = getCachedArtistAudio(bandId);
  const cachedGallery = getCachedArtistGallery(bandId);
  const cachedGalleryHasContent = Boolean(
    cachedGallery &&
      (cachedGallery.photos.length ||
        cachedGallery.branding.length ||
        (cachedGallery.animations?.covers.length ?? 0) ||
        (cachedGallery.animations?.canvas.length ?? 0) ||
        cachedGallery.has_exclusive_gallery)
  );
  const nsfwUnlocked = Boolean(getStoredProfile()?.nsfw_unlocked);
  const galleryTabVisible = useCallback(
    (m: BandOverview["media"] | undefined) =>
      Boolean(
        m?.has_gallery ||
          (nsfwUnlocked && m?.has_exclusive_gallery) ||
          cachedGalleryHasContent
      ),
    [nsfwUnlocked, cachedGalleryHasContent]
  );
  const cachedVideo = getCachedArtistMediaTab(bandId, "video");
  const cachedSeries = getCachedArtistMediaTab(bandId, "series");
  const cachedLibrary = getCachedArtistMediaTab(bandId, "library");
  const sectionHasCache = Boolean(
    (section === "audio" && cachedAudio) ||
      (section === "gallery" && cachedGallery) ||
      (section === "video" && cachedVideo) ||
      (section === "series" && cachedSeries) ||
      (section === "library" && cachedLibrary)
  );
  // Start the audio index as soon as the Audio tab is selected — don't wait
  // for overview to confirm has_audio (first-load waterfall).
  const audioEnabled =
    section === "audio" &&
    (Boolean(cachedAudio) || data?.media?.has_audio !== false);
  const audioState = useArtistAudio(bandId, audioRefreshKey, audioEnabled, {
    hidePlaylists: Boolean(data?.is_various_artists),
  });
  const galleryEnabled =
    section === "gallery" && galleryTabVisible(data?.media);
  const galleryState = useArtistGallery(bandId, galleryEnabled, mediaRefreshKey);

  const sectionsReady =
    Boolean(data?.media) &&
    (Boolean(data?.is_various_artists) || quizAvailabilityReady);
  const sectionsReveal = useFirstLoadIntro(
    sectionsReady,
    `artist-sections:${bandId}`
  );
  const overviewTabsReveal = useFirstLoadIntro(
    sectionsReady && section === "overview",
    `artist-overview-tabs:${bandId}`
  );
  const quizTabsReveal = useFirstLoadIntro(
    sectionsReady && section === "quiz" && !data?.is_various_artists,
    `artist-quiz-tabs:${bandId}`
  );

  const visibleSections = useMemo(() => {
    const m = data?.media;
    // Wait for overview media + quiz availability, then paint every tab at once
    // (no Overview-alone flash, no late QUIZ insert).
    if (!sectionsReady) return [];
    const base = SECTIONS.filter((s) => {
          if (s.id === "overview") return true;
          if (s.id === "quiz") {
            return Boolean(
              !data?.is_various_artists &&
                quizAvailability &&
                Object.values(quizAvailability).some(Boolean)
            );
          }
          if (s.id === "audio") return m!.has_audio;
          if (s.id === "video") return m!.has_video;
          if (s.id === "series") return Boolean(m!.has_series);
          if (s.id === "library") return m!.has_library;
          if (s.id === "tours") return Boolean(m!.has_tours);
          if (s.id === "gallery") {
            return (
              m!.has_gallery ||
              (nsfwUnlocked && Boolean(m!.has_exclusive_gallery))
            );
          }
          return false;
        });
    // Entry module tab sits directly next to Overview.
    let prefer: ArtistSection | null = null;
    try {
      const raw = sessionStorage.getItem("mystack_artist_entry_referrer");
      if (raw) {
        const parsed = JSON.parse(raw) as { section?: ArtistSection };
        if (parsed?.section && parsed.section !== "overview") {
          prefer = parsed.section;
        }
      }
    } catch {
      /* ignore */
    }
    if (!prefer) return base;
    const overview = base.find((s) => s.id === "overview");
    const preferred = base.find((s) => s.id === prefer);
    const rest = base.filter(
      (s) => s.id !== "overview" && s.id !== prefer
    );
    const out: typeof base = [];
    if (overview) out.push(overview);
    if (preferred) out.push(preferred);
    out.push(...rest);
    return out;
  }, [
    data?.media,
    data?.is_various_artists,
    nsfwUnlocked,
    quizAvailability,
    sectionsReady,
  ]);

  useEffect(() => {
    if (!data) return;
    // Wait for the final tab set before correcting an invalid section —
    // otherwise Audio/Video deep-links bounce to Overview while QUIZ loads.
    if (!data.is_various_artists && !quizAvailabilityReady) return;
    if (visibleSections.some((item) => item.id === section)) return;
    onNavigate("overview", "about");
  }, [data, visibleSections, section, onNavigate, quizAvailabilityReady]);

  useEffect(() => {
    let cancelled = false;
    const cached = readSessionEntry<Record<QuizMode, boolean>>(
      sessionCacheKey("artist-quiz", String(bandId))
    );
    if (cached) {
      setQuizAvailability(cached);
      setQuizAvailabilityReady(true);
    } else {
      setQuizAvailability(null);
      setQuizAvailabilityReady(false);
    }
    fetchQuizAvailability(bandId)
      .then((value) => {
        if (cancelled) return;
        setQuizAvailability(value);
        writeSessionEntry(sessionCacheKey("artist-quiz", String(bandId)), value);
      })
      .catch(() => {
        if (cancelled) return;
        const empty = {
          discography: false,
          songs: false,
          lineup: false,
        } as Record<QuizMode, boolean>;
        setQuizAvailability(empty);
        writeSessionEntry(sessionCacheKey("artist-quiz", String(bandId)), empty);
      })
      .finally(() => {
        if (!cancelled) setQuizAvailabilityReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bandId]);

  useEffect(() => {
    if (section !== "quiz" || !data || !quizAvailabilityReady) return;
    if (
      data.is_various_artists ||
      (quizAvailability &&
        !Object.values(quizAvailability).some(Boolean))
    ) {
      onNavigate("overview", "about");
    }
  }, [section, data, quizAvailability, quizAvailabilityReady, onNavigate]);

  const availableQuizModes = useMemo(
    () =>
      QUIZ_MODES.filter(
        (mode) =>
          !(mode.soloHidden && data?.is_solo) &&
          Boolean(quizAvailability?.[mode.id])
      ),
    [data?.is_solo, quizAvailability]
  );

  useEffect(() => {
    if (section !== "quiz" || !availableQuizModes.length) return;
    if (!availableQuizModes.some((mode) => mode.id === quizMode)) {
      setQuizMode(availableQuizModes[0].id);
    }
  }, [section, availableQuizModes, quizMode]);

  const visibleOverviewTabs = useMemo<
    { id: ArtistOverviewTab; label: string }[]
  >(() => {
    // Same rule as section tabs: wait for overview so LINEUP (and VA tabs)
    // do not insert after ABOUT/LINKS/RELATED already painted.
    if (!data) return [];
    if (data.is_various_artists) {
      return [
        { id: "about", label: "ABOUT" },
        { id: "artists", label: "FEATURED ARTISTS" },
      ];
    }
    return OVERVIEW_TABS.filter((t) => t.id !== "lineup" || data.show_lineup);
  }, [data]);

  useEffect(() => {
    if (!data?.is_various_artists) return;
    if (
      overviewTab === "lineup" ||
      overviewTab === "links" ||
      overviewTab === "related"
    ) {
      onNavigate("overview", "about");
    }
  }, [data?.is_various_artists, overviewTab, onNavigate]);

  const load = useCallback(
    (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      const seq = ++loadSeq.current;
      const requestedBand = bandId;
      const requestedOrientation = cardOrientation;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      fetchBandOverview(requestedBand, requestedOrientation)
        .then((result) => {
          if (seq !== loadSeq.current) return;
          setCachedOverview(requestedBand, requestedOrientation, result);
          setData(result);
        })
        .catch((e) => {
          if (seq !== loadSeq.current) return;
          if (!silent) {
            setError(e instanceof Error ? e.message : String(e));
          }
        })
        .finally(() => {
          if (seq !== loadSeq.current) return;
          if (!silent) setLoading(false);
        });
    },
    [bandId, cardOrientation]
  );

  useEffect(() => {
    if (section === "audio") void prefetchArtistAudio(bandId);
    else if (section === "gallery") void prefetchArtistGallery(bandId);
    else if (section === "video") void prefetchArtistMediaTab(bandId, "video");
    else if (section === "series") void prefetchArtistMediaTab(bandId, "series");
    else if (section === "library") void prefetchArtistMediaTab(bandId, "library");
  }, [bandId, section]);

  useEffect(() => {
    lineupImportStarted.current = false;
    const cached = getCachedOverview(bandId, cardOrientation);
    setData(cached);
    setLoading(!cached);
    load({ silent: Boolean(cached) });
  }, [bandId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!data) return;
    load({ silent: true });
  }, [cardOrientation]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!data?.needs_lineup_import || data.is_solo) return;
    if (lineupImportStarted.current) return;
    lineupImportStarted.current = true;
    setLineupImporting(true);
    importBandLineup(bandId)
      .then(() => load({ silent: true }))
      .catch(() => {})
      .finally(() => setLineupImporting(false));
  }, [bandId, data?.needs_lineup_import, data?.is_solo, load]);

  useEffect(() => {
    if (!topStatus) return;
    const timer = window.setTimeout(() => setTopStatus(""), 4500);
    return () => window.clearTimeout(timer);
  }, [topStatus]);

  useEffect(() => {
    const cats = data?.links?.categories ?? [];
    if (!cats.some((c) => c.id === linkTab) && cats[0]) {
      setLinkTab(cats[0].id);
    }
  }, [data?.links?.categories, linkTab]);

  useEffect(() => {
    relatedFetchStarted.current = false;
  }, [bandId]);

  useEffect(() => {
    if (overviewTab !== "related" || !data?.related) return;
    const needs =
      data.related.needs_similar_fetch ||
      data.related.needs_participations_fetch;
    if (!needs || relatedFetchStarted.current) return;
    relatedFetchStarted.current = true;
    setRelatedFetchInProgress(true);
    fetchBandRelated(bandId)
      .then(() => load({ silent: true }))
      .catch(() => load({ silent: true }))
      .finally(() => setRelatedFetchInProgress(false));
  }, [
    overviewTab,
    bandId,
    data?.related?.needs_similar_fetch,
    data?.related?.needs_participations_fetch,
    load,
  ]);

  useEffect(() => {
    if (!data?.lineup?.all) return;
    for (const member of data.lineup.all) {
      if (!member.photo_url) continue;
      const img = new Image();
      img.decoding = "async";
      img.src = member.photo_url;
    }
  }, [data?.lineup]);

  useEffect(() => {
    setEraIndex(0);
  }, [bandId]);

  const carouselEras = useMemo(() => {
    if (!data?.eras.length) return [];
    if (stacked) {
      const withBanner = data.eras.filter(
        (e) =>
          e.orientation === "banner" ||
          Boolean(e.banner_url) ||
          (e.slide_url && /banner/i.test(e.slide_url)) ||
          (e.landscape_url && /banner/i.test(e.landscape_url))
      );
      if (withBanner.length) {
        const seen = new Set<string>();
        const unique: typeof withBanner = [];
        for (const e of withBanner) {
          const key =
            e.banner_url ||
            (e.orientation === "banner" ? e.slide_url : null) ||
            (e.slide_url && /banner/i.test(e.slide_url) ? e.slide_url : null) ||
            (e.landscape_url && /banner/i.test(e.landscape_url)
              ? e.landscape_url
              : null);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          unique.push(e);
        }
        if (unique.length) return unique;
      }
      const withLandscape = data.eras.filter((e) => e.landscape_url);
      if (withLandscape.length) return withLandscape;
      return data.eras.filter((e) => e.slide_url);
    }
    // Match ArtistAbout: every release with scenic Photo - * art (not only
    // orientation==="portrait"), so L/R advances portrait hero + landscape bg.
    return data.eras.filter(
      (e) => e.portrait_url || e.landscape_url || e.slide_url || e.banner_url
    );
  }, [data, stacked]);

  const era = useMemo(() => {
    if (!carouselEras.length) return null;
    return carouselEras[eraIndex % carouselEras.length];
  }, [carouselEras, eraIndex]);

  const playableTracks = useMemo(() => {
    if (data?.is_various_artists && data.various_artists_hub) {
      return data.various_artists_hub.featured_tracks
        .filter((t) => t.play_path)
        .map((t) => ({
          title: t.title,
          play_path: t.play_path,
          cover_url: t.cover_url,
          release_date: t.release_date,
          album_folder: null as string | null,
          navigate_band_id: (t as { navigate_band_id?: number }).navigate_band_id,
          navigate_release_id: (t as { navigate_release_id?: string })
            .navigate_release_id,
        }));
    }
    return (data?.top_tracks ?? []).filter((t) => t.play_path);
  }, [data?.is_various_artists, data?.various_artists_hub, data?.top_tracks]);

  const bgUrl = useMemo(() => {
    if (playing && playingPath) {
      const track = playableTracks.find((t) => t.play_path === playingPath);
      if (track?.cover_url) return track.cover_url;
    }

    if (data?.is_various_artists) {
      return defaultArtistBgUrl(stacked);
    }

    const eraBg = pageBgUrl(era, stacked);
    if (eraBg) return eraBg;

    // While overview is loading, avoid flashing catalog-card art (Square/Cover
    // from Round/Portrait toggles). Prefer neutral default until eras arrive.
    if (!data) return defaultArtistBgUrl(stacked);

    return shell?.photo_url ?? defaultArtistBgUrl(stacked);
  }, [
    data,
    data?.is_various_artists,
    playing,
    playingPath,
    playableTracks,
    era,
    stacked,
    shell?.photo_url,
  ]);
  const [bgLayers, setBgLayers] = useState<{
    current: string | undefined;
    outgoing: string | undefined;
  }>(() => ({ current: bgUrl, outgoing: undefined }));
  const prevBgRef = useRef<string | undefined>(bgUrl);

  useEffect(() => {
    prevBgRef.current = undefined;
  }, [bandId]);

  useEffect(() => {
    if (!bgUrl) {
      setBgLayers({ current: undefined, outgoing: undefined });
      prevBgRef.current = undefined;
      return;
    }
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
    beginArtistPageSession(userId);
  }, [userId]);

  const themeSampleUrl = useMemo(() => {
    const sampleUrl = stacked
      ? (era?.banner_url ?? era?.landscape_url ?? era?.slide_url)
      : (era?.portrait_url ?? era?.slide_url);
    return sampleUrl ?? shell?.photo_url ?? undefined;
  }, [era, stacked, shell?.photo_url]);

  useEffect(() => {
    if (!themeSampleUrl || isPlaybackThemeActive()) return;
    colorsFromImageUrl(themeSampleUrl).then((c) => {
      if (c && !isPlaybackThemeActive()) applyMediaTheme(c, userId);
    });
  }, [themeSampleUrl, userId]);

  useEffect(() => {
    const onPlaybackThemeEnded = () => {
      if (!themeSampleUrl) {
        beginArtistPageSession(userId);
        return;
      }
      void colorsFromImageUrl(themeSampleUrl).then((c) => {
        if (c) applyMediaTheme(c, userId);
      });
    };
    window.addEventListener("playback-theme-ended", onPlaybackThemeEnded);
    return () =>
      window.removeEventListener("playback-theme-ended", onPlaybackThemeEnded);
  }, [themeSampleUrl, userId]);

  useEffect(() => {
    pushArtistRoute(
      {
        bandId,
        artistName: shell?.name ?? undefined,
        section,
        overviewTab,
        tourSlug: section === "tours" ? tourSlug : undefined,
        showSlug: section === "tours" ? showSlug : undefined,
        showTab: section === "tours" ? showTab : undefined,
      },
      true
    );
  }, [bandId, section, overviewTab, shell?.name, tourSlug, showSlug, showTab]);

  const [quizSongsBeat, setQuizSongsBeat] = useState({
    active: false,
    playing: false,
  });

  const beatActive = Boolean(playingPath && audioSrc) || quizSongsBeat.active;
  const beatPlaying =
    (Boolean(playingPath && audioSrc) && playing) || quizSongsBeat.playing;
  useBeatPulse(audioRef, Boolean(playingPath && audioSrc), playing);

  const handleQuizSongsBeatChange = useCallback(
    (active: boolean, playing: boolean) => {
      setQuizSongsBeat({ active, playing });
    },
    []
  );

  const stopPageAudio = useCallback(() => {
    globalMusicPause();
    endPlaybackThemeSession(userId);
  }, [userId]);

  useEffect(() => {
    if (section === "quiz") {
      stopPageAudio();
    }
  }, [section, stopPageAudio]);

  const handlePlay = useCallback(
    (path: string, title: string) => {
      if (playingPath === path && audioSrc) {
        globalMusicToggle();
        return;
      }
      const tracks: GlobalMusicTrack[] = playableTracks
        .filter((t) => Boolean(t.play_path))
        .map((t) => ({
          id: t.play_path!,
          path: t.play_path!,
          title: t.title || "Track",
          artist:
            (t as { artist_name?: string | null }).artist_name ||
            data?.name ||
            null,
          artistId:
            (t as { navigate_band_id?: number }).navigate_band_id ?? bandId,
          releaseId:
            (t as { navigate_release_id?: string | null }).navigate_release_id ??
            null,
          releaseTitle:
            (t as { album_title?: string | null }).album_title ||
            (t as { album_folder?: string | null }).album_folder ||
            null,
          releaseDate:
            (t as { release_date?: string | null }).release_date ||
            (t as { source_date_iso?: string | null }).source_date_iso ||
            null,
          coverUrl: t.cover_url ?? null,
        }));
      const start = tracks.findIndex((t) => t.path === path);
      if (start < 0) {
        globalMusicPlayFrom(
          [
            {
              id: path,
              path,
              title,
              artist: data?.name ?? null,
              artistId: bandId,
              coverUrl:
                playableTracks.find((t) => t.play_path === path)?.cover_url ??
                null,
            },
          ],
          0
        );
        return;
      }
      globalMusicPlayFrom(tracks, start);
    },
    [bandId, data?.name, playingPath, audioSrc, playableTracks]
  );

  const handleRefreshMetadata = async () => {
    setBusy("Refreshing metadata…");
    try {
      const result = await refreshBandMetadata(bandId, refreshBio);
      if (result.ok) {
        load();
      } else {
        setTopStatus("No data found");
      }
    } catch {
      setTopStatus("No data found");
    } finally {
      setBusy("");
      setRefreshBio(false);
    }
  };

  const handleUpdateProviderFolders = async () => {
    setBusy("Fetching data, please wait...");
    try {
      await updateBandFoldersFromMb(bandId);
      // Drop the wait message when the provider pull returns; cache refresh
      // continues in the background without leaving chrome stuck.
      setBusy("");
      clearArtistMediaTabCache(bandId);
      clearArtistGalleryCache(bandId);
      setAudioRefreshKey((k) => k + 1);
      setMediaRefreshKey((k) => k + 1);
      await Promise.all([
        prefetchArtistAudio(bandId, { force: true }),
        prefetchArtistMediaTab(bandId, "series", { force: true }),
        prefetchArtistMediaTab(bandId, "video", { force: true }),
        prefetchArtistMediaTab(bandId, "library", { force: true }),
        prefetchArtistGallery(bandId, { force: true }),
      ]);
      load();
      setTopStatus("Fetching finished");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy("");
    }
  };

  const runGenerateFolderIcons = async (overwrite: boolean) => {
    setIconOverwriteOpen(false);
    setBusy(overwrite ? "Overwriting folder icons…" : "Generating folder icons…");
    try {
      const stats = await generateArtistFolderIcons(bandId, overwrite);
      setTopStatus(
        `Icons: ${stats.written ?? 0} written, ${stats.skipped_exists ?? 0} kept, ${stats.skipped_no_source ?? 0} no source`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const handleGenerateFolderIcons = async () => {
    setBusy("Checking folder icons…");
    try {
      const status = await fetchArtistFolderIconStatus(bandId);
      if ((status.existing_icos ?? 0) > 0) {
        setIconOverwriteCount(status.existing_icos ?? 0);
        setIconOverwriteOpen(true);
        setBusy("");
        return;
      }
      await runGenerateFolderIcons(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy("");
    }
  };

  const handleEnsureDesktopIni = async () => {
    setBusy("Writing desktop.ini…");
    try {
      const stats = await ensureArtistDesktopIni(bandId);
      setTopStatus(`desktop.ini: ${stats.ini_written ?? 0} written`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const handleRefreshLineup = async () => {
    setBusy("Refreshing lineup (may take a minute)…");
    try {
      await refreshBandLineup(bandId);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const handleRefreshPhotos = async () => {
    setBusy("Refreshing photos (may take a minute)…");
    try {
      await refreshBandPhotos(bandId, true);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const handleRefreshLinks = async () => {
    setBusy("Refreshing links from MusicBrainz…");
    try {
      await refreshBandLinks(bandId);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const handleRefreshRelatedSimilar = async () => {
    setBusy("Refreshing similar artists…");
    try {
      await refreshBandRelatedSimilar(bandId);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const handleRefreshRelatedParticipations = async () => {
    setBusy("Refreshing participations…");
    try {
      await refreshBandRelatedParticipations(bandId);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  const topBrand = era?.icon_url ? (
    <img src={era.icon_url} alt="" className="artist-page__brand-icon" />
  ) : shell?.icon_url ? (
    <img src={shell.icon_url} alt="" className="artist-page__brand-icon" />
  ) : null;
  const topLogo = era?.logo_url ? (
    <img src={era.logo_url} alt="" className="artist-page__brand-logo" />
  ) : shell?.logo_url ? (
    <img src={shell.logo_url} alt="" className="artist-page__brand-logo" />
  ) : null;

  const pageClass = [
    "artist-page",
    `artist-page--${deviceLayout}`,
    stacked ? "artist-page--stacked" : "",
    mobilePortrait ? "artist-page--mobile-portrait" : "",
    bgLayers.current ? "artist-page--has-bg" : "",
    beatActive ? "artist-page--beat-ready" : "",
    beatPlaying ? "artist-page--playing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={pageClass}>
      <div className="artist-page__bg-stack" aria-hidden="true">
        {bgLayers.outgoing && (
          <div
            className="artist-page__bg artist-page__bg--visible artist-page__bg--out"
            style={
              {
                backgroundImage: `url("${bgLayers.outgoing}")`,
              } as CSSProperties
            }
          />
        )}
        {bgLayers.current && (
          <div
            className={`artist-page__bg artist-page__bg--visible${
              bgLayers.outgoing ? " artist-page__bg--in" : ""
            }`}
            style={
              {
                backgroundImage: `url("${bgLayers.current}")`,
              } as CSSProperties
            }
          />
        )}
        <MediaBeatFx />
      </div>
      <div className="artist-page__chrome">
        <header className="artist-page__top">
          <div className="artist-page__top-left">
            <button
              type="button"
              className="artist-page__catalog-back"
              onClick={onBack}
              aria-label={`Back to ${backLabel.toLowerCase()}`}
            >
              <svg
                className="artist-page__catalog-chevron"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d="M15 6l-6 6 6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="artist-page__catalog-label">{backLabel}</span>
            </button>
          </div>
          <div className="artist-page__top-center">
            {topBrand && (
              <MediaBeatFrame variant="logo">{topBrand}</MediaBeatFrame>
            )}
            {topLogo && (
              <MediaBeatFrame variant="logo">{topLogo}</MediaBeatFrame>
            )}
            {!topBrand && !topLogo && (data?.name ?? shell?.name) && (
              <TopBarTitle
                text={data?.name ?? shell?.name ?? ""}
                className="artist-page__brand-name"
              />
            )}
          </div>
          <div className="artist-page__top-right">
            {lineupImporting && (
              <span className="muted">Fetching data, please wait...</span>
            )}
            {topStatus && <span className="muted">{topStatus}</span>}
            {busy && <span className="muted">{busy}</span>}
            {!portraitMenuChrome &&
              section === "overview" &&
              (overviewTab === "related" ||
                (data?.is_various_artists && overviewTab === "artists")) &&
              onSetOrientation && (
                <CardOrientationPicker
                  value={cardOrientation}
                  onChange={onSetOrientation}
                />
              )}
            <MediaInlineSearch
              mode="catalog"
              onSelectBand={(id) => onOpenArtist(id)}
            />
            {(section === "audio" ||
              section === "video" ||
              section === "series" ||
              section === "library" ||
              section === "tours") &&
              !portraitMenuChrome && (
                <ReleaseCardLayoutPicker
                  value={releaseCardLayout}
                  onChange={setReleaseCardLayoutPersisted}
                />
              )}
            <AppMenu
              onImport={onImport}
              onSync={onSync}
              onChooseSource={onChooseSource}
              isAdmin={isAdmin}
              userId={userId}
              adaptiveThemeActive
              onSwitchProfile={onSwitchProfile}
              onEditProfile={onEditProfile}
              editDataFlat
              editDataLabel="Artist data"
              menuChrome={
                portraitMenuChrome &&
                (section === "audio" ||
                  section === "video" ||
                  section === "series" ||
                  section === "library" ||
                  section === "tours" ||
                  (section === "overview" &&
                    (overviewTab === "related" ||
                      (data?.is_various_artists && overviewTab === "artists")) &&
                    Boolean(onSetOrientation))) ? (
                  <>
                    {(section === "audio" ||
                      section === "video" ||
                      section === "series" ||
                      section === "library" ||
                      section === "tours") && (
                      <ReleaseCardLayoutMenu
                        value={releaseCardLayout}
                        onChange={setReleaseCardLayoutPersisted}
                      />
                    )}
                    {section === "overview" &&
                      (overviewTab === "related" ||
                        (data?.is_various_artists &&
                          overviewTab === "artists")) &&
                      onSetOrientation && (
                        <CardOrientationMenu
                          value={cardOrientation}
                          onChange={onSetOrientation}
                        />
                      )}
                  </>
                ) : null
              }
              onRefreshMetadata={
                isAdmin && overviewTab === "about"
                  ? () => void handleRefreshMetadata()
                  : undefined
              }
              refreshMetadataLabel="Artist"
              onUpdateProviderFolders={
                isAdmin && overviewTab === "about"
                  ? () => void handleUpdateProviderFolders()
                  : undefined
              }
              updateProviderFoldersLabel="Pull missing"
              onGenerateFolderIcons={
                isAdmin ? () => void handleGenerateFolderIcons() : undefined
              }
              onEnsureDesktopIni={
                isAdmin ? () => void handleEnsureDesktopIni() : undefined
              }
              onRefreshLineup={
                isAdmin &&
                overviewTab === "lineup" &&
                data?.show_lineup
                  ? () => void handleRefreshLineup()
                  : undefined
              }
              onRefreshPhotos={
                isAdmin &&
                overviewTab === "lineup" &&
                data?.show_lineup
                  ? () => void handleRefreshPhotos()
                  : undefined
              }
              onRefreshLinks={
                isAdmin && overviewTab === "links"
                  ? () => void handleRefreshLinks()
                  : undefined
              }
              refreshIncludeBio={refreshBio}
              refreshIncludeLabel="+ bio"
              onRefreshIncludeBioChange={
                isAdmin && overviewTab === "about"
                  ? setRefreshBio
                  : undefined
              }
              onEditAbout={
                isAdmin && overviewTab === "about"
                  ? () => setAboutEditOpen(true)
                  : undefined
              }
              onAddExternalRelease={
                isAdmin &&
                section === "audio" &&
                Boolean(audioState.category) &&
                audioState.category !== "playlists"
                  ? () => {
                      const category = audioState.category;
                      void (async () => {
                        try {
                          const result = await addExternalRelease(
                            bandId,
                            category
                          );
                          if (result.created > 0) {
                            clearArtistAudioCache(bandId);
                            await prefetchArtistAudio(bandId, { force: true });
                            setAudioRefreshKey((k) => k + 1);
                            load({ silent: true });
                          }
                        } catch {
                          /* silent per product choice */
                        }
                      })();
                    }
                  : undefined
              }
              onRemoveArtist={
                isAdmin &&
                overviewTab === "about" &&
                data &&
                !data.is_various_artists &&
                data.has_local_folder !== true
                  ? () => setRemoveArtistOpen(true)
                  : undefined
              }
              onAddMember={
                isAdmin &&
                !data?.is_various_artists &&
                ((overviewTab === "lineup" && data?.show_lineup) ||
                  (data?.is_solo && overviewTab === "about"))
                  ? () => setAddMemberOpen(true)
                  : undefined
              }
              addMemberLabel="Add member"
              onAddLink={
                isAdmin && overviewTab === "links"
                  ? () => setAddLinkOpen(true)
                  : undefined
              }
              onAddSimilar={
                isAdmin && overviewTab === "related"
                  ? relatedTab === "similar"
                    ? () => setAddSimilarOpen(true)
                    : relatedTab === "participations"
                      ? () => setAddProjectOpen(true)
                      : ["movies", "series", "books", "games"].includes(
                            relatedTab
                          )
                        ? () => setAddSubjectMediaOpen(true)
                        : undefined
                  : undefined
              }
              addSimilarLabel={
                relatedTab === "participations"
                  ? "Add project"
                  : ["movies", "series", "books", "games"].includes(relatedTab)
                    ? "Add related media"
                    : "Add similar artist"
              }
              onRefreshRelatedSimilar={
                isAdmin && overviewTab === "related"
                  ? () => void handleRefreshRelatedSimilar()
                  : undefined
              }
              onRefreshRelatedParticipations={
                isAdmin && overviewTab === "related"
                  ? () => void handleRefreshRelatedParticipations()
                  : undefined
              }
            />
          </div>
        </header>

        <FirstLoadNavSlot
          open={sectionsReveal.show && visibleSections.length > 0}
          intro={sectionsReveal.intro}
        >
          <nav className="artist-page__sections">
            {visibleSections.map((s) => (
              <button
                key={s.id}
                type="button"
                className={section === s.id ? "active" : ""}
                onClick={() => onNavigate(s.id, overviewTab)}
              >
                <span>{s.label}</span>
              </button>
            ))}
          </nav>
        </FirstLoadNavSlot>

        <FirstLoadNavSlot
          open={
            overviewTabsReveal.show && visibleOverviewTabs.length > 0
          }
          intro={overviewTabsReveal.intro}
        >
          <nav className="artist-page__subtabs">
            {visibleOverviewTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={overviewTab === t.id ? "active" : ""}
                onClick={() => onNavigate("overview", t.id)}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </FirstLoadNavSlot>

        <FirstLoadNavSlot
          open={quizTabsReveal.show && availableQuizModes.length > 0}
          intro={quizTabsReveal.intro}
        >
          <nav className="artist-page__subtabs artist-page__quiz-subtabs">
            {availableQuizModes.map((m) => (
              <button
                key={m.id}
                type="button"
                className={quizMode === m.id ? "active" : ""}
                onClick={() => setQuizMode(m.id)}
              >
                <span>{m.label}</span>
              </button>
            ))}
          </nav>
        </FirstLoadNavSlot>

        {section === "overview" && overviewTab === "lineup" && data?.show_lineup && (
          <nav className="artist-page__subtabs artist-page__lineup-subtabs">
            {(data.is_solo ? SOLO_LINEUP_TABS : LINEUP_TABS)
              .map((t) => {
                const count =
                  t.id === "official"
                    ? data.is_solo
                      ? data.solo_performer
                        ? 1
                        : 0
                      : data.lineup.current.length
                    : t.id === "original"
                      ? data.lineup.founding.length
                      : t.id === "touring"
                        ? data.lineup.touring?.length ?? 0
                        : data.lineup.former.length;
                return { ...t, count };
              })
              .filter((t) => t.count > 0)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={lineupTab === t.id ? "active" : ""}
                  onClick={() => setLineupTab(t.id)}
                >
                  <span>
                    {t.label}
                    <span className="artist-page__lineup-count">{t.count}</span>
                  </span>
                </button>
              ))}
          </nav>
        )}

        {section === "overview" &&
          overviewTab === "links" &&
          data?.links &&
          data.links.categories.length > 0 && (
            <nav className="artist-page__subtabs artist-page__links-subtabs">
              {data.links.categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={linkTab === c.id ? "active" : ""}
                  onClick={() => setLinkTab(c.id)}
                >
                  <span>
                    {mobilePortrait
                      ? LINK_TAB_SHORT[c.id]
                      : c.label.toUpperCase()}
                    <span className="artist-page__lineup-count">{c.count}</span>
                  </span>
                </button>
              ))}
            </nav>
          )}

        {section === "overview" &&
          data?.is_various_artists &&
          overviewTab === "artists" && (
            <nav className="artist-page__subtabs artist-page__related-subtabs">
              {(
                [
                  ["tracks", "MOST TRACKS"],
                  ["compilations", "MOST RELEASES"],
                  ["name", "A–Z"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={vaContributorSort === key ? "active" : ""}
                  onClick={() => setVaContributorSort(key)}
                >
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          )}

        {section === "audio" && data?.media?.has_audio && (
          <ArtistAudioBars
            state={audioState}
            mobilePortrait={mobilePortrait}
          />
        )}

        {(section === "video" ||
          section === "series" ||
          section === "library") &&
        showMediaOfficialBar ? (
          <OfficialUnofficialBar
            officialOnly={mediaOfficialOnly}
            onChange={setMediaOfficialOnly}
          />
        ) : null}

        {section === "gallery" && galleryTabVisible(data?.media) && (
          <ArtistGalleryBars
            state={galleryState}
            mobilePortrait={mobilePortrait}
          />
        )}

        {section === "overview" && overviewTab === "related" && data?.related && (
          <nav className="artist-page__subtabs artist-page__related-subtabs">
            {[
              ...RELATED_TABS,
              ...(data.related_media?.movies
                ? [{ id: "movies" as const, label: "MOVIES", short: "MOVIES" }]
                : []),
              ...(data.related_media?.series
                ? [{ id: "series" as const, label: "SERIES", short: "SERIES" }]
                : []),
              ...(data.related_media?.books
                ? [{ id: "books" as const, label: "BOOKS", short: "BOOKS" }]
                : []),
              ...(data.related_media?.games
                ? [{ id: "games" as const, label: "GAMES", short: "GAMES" }]
                : []),
              ...(isAdmin &&
              !(
                data.related_media?.movies ||
                data.related_media?.series ||
                data.related_media?.books ||
                data.related_media?.games
              )
                ? (
                    [
                      { id: "movies" as const, label: "MOVIES", short: "MOVIES" },
                      { id: "series" as const, label: "SERIES", short: "SERIES" },
                      { id: "books" as const, label: "BOOKS", short: "BOOKS" },
                      { id: "games" as const, label: "GAMES", short: "GAMES" },
                    ] as const
                  )
                : []),
            ].map((t) => {
              const count =
                t.id === "similar"
                  ? data.related.similar_count
                  : t.id === "participations"
                    ? data.related.participations_count
                    : data.related_media?.[t.id] ?? 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={relatedTab === t.id ? "active" : ""}
                  onClick={() => setRelatedTab(t.id)}
                >
                  <span>
                    {mobilePortrait ? t.short : t.label}
                    <span className="artist-page__lineup-count">{count}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        )}

      </div>

      <div
        className={`artist-page__body${
          section === "overview" &&
          overviewTab === "lineup" &&
          data?.show_lineup
            ? " artist-page__body--lineup"
            : ""
        }`}
      >
        {error && <div className="error">{error}</div>}
        {loading && !data && !sectionHasCache && (
          <PlaylistBoot label="Loading…" />
        )}

        {data &&
          section === "overview" &&
          overviewTab === "about" &&
          data.is_various_artists &&
          data.various_artists_hub && (
            <ArtistVariousAbout
              data={data}
              hub={data.various_artists_hub}
              stacked={stacked}
              onOpenRelease={(targetBandId, releaseId) =>
                onOpenReleaseNavigate?.(targetBandId, releaseId)
              }
              onOpenArtist={onOpenArtist}
              onPlayTrack={(path, title) => void handlePlay(path, title)}
              playingPath={playingPath}
            />
          )}

        {data &&
          section === "overview" &&
          overviewTab === "about" &&
          !data.is_various_artists && (
          <ArtistAbout
            data={data}
            eraIndex={eraIndex}
            stacked={stacked}
            flatMeta={false}
            fetching={lineupImporting}
            onEraChange={setEraIndex}
            onCountry={onCountry}
            onSubgenre={onSubgenre}
            onLabel={onLabel}
            onPlayTrack={handlePlay}
            playingPath={playingPath}
            onOpenPerformer={setMemberModalId}
            onOpenRelease={(bid, rid) =>
              onOpenReleaseNavigate?.(bid, rid)
            }
          />
        )}

        {data?.is_various_artists &&
          data.various_artists_hub &&
          section === "overview" &&
          overviewTab === "artists" && (
            <ArtistContributors
              hub={data.various_artists_hub}
              bandId={bandId}
              orientation={cardOrientation}
              sort={vaContributorSort}
              onOpenArtist={onOpenArtist}
              onDataChanged={load}
            />
          )}

        {data && section === "overview" && data.show_lineup && (
          <ArtistLineup
            bandId={bandId}
            bandName={data.name}
            lineup={data.lineup}
            soloPerformer={data.is_solo ? data.solo_performer : null}
            tab={lineupTab}
            hidden={!(section === "overview" && overviewTab === "lineup")}
            isAdmin={isAdmin}
            loading={lineupImporting}
            onOpenArtist={onOpenArtist}
            onDataChanged={load}
          />
        )}

        {memberModalId !== null && data && (
          <ArtistMemberModal
            artistId={memberModalId}
            bandId={bandId}
            bandName={data.name}
            isAdmin={isAdmin}
            memberIds={[
              ...(data.solo_performer ? [data.solo_performer.id] : []),
              ...(data.lineup?.touring || []).map((m) => m.id),
            ]}
            onSelectMember={setMemberModalId}
            onClose={() => setMemberModalId(null)}
            onOpenArtist={onOpenArtist}
            onDataChanged={load}
          />
        )}

        {aboutEditOpen && data && (
          <ArtistAboutEditModal
            bandId={bandId}
            data={data}
            onClose={() => setAboutEditOpen(false)}
            onSaved={load}
          />
        )}

        {removeArtistOpen && data && (
          <ConfirmDialog
            title="Remove artist"
            message={`Remove “${data.name}” from your library? This deletes the artist record and related database entries. It cannot be undone.`}
            confirmLabel="Remove artist"
            destructive
            hideCancel
            busy={removeArtistBusy}
            onConfirm={() => {
              void (async () => {
                setRemoveArtistBusy(true);
                setError(null);
                try {
                  await deleteBand(bandId);
                  setRemoveArtistOpen(false);
                  onBack();
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                } finally {
                  setRemoveArtistBusy(false);
                }
              })();
            }}
            onClose={() => !removeArtistBusy && setRemoveArtistOpen(false)}
          />
        )}

        {iconOverwriteOpen && (
          <ConfirmDialog
            title="Overwrite folder icons?"
            message={`${iconOverwriteCount} folder.ico file${iconOverwriteCount === 1 ? "" : "s"} already exist under this artist. Overwrite them all, or only fill missing ones?`}
            confirmLabel="Overwrite all"
            cancelLabel="Fill missing only"
            onConfirm={() => void runGenerateFolderIcons(true)}
            onClose={() => void runGenerateFolderIcons(false)}
          />
        )}

        {addMemberOpen && data && (
          <MemberFormModal
            mode="add"
            bandId={bandId}
            bandName={data.name}
            stackLayer={1}
            onClose={() => setAddMemberOpen(false)}
            onSaved={load}
          />
        )}

        {data && (
          <ArtistLinks
            links={data.links}
            tab={linkTab}
            hidden={!(section === "overview" && overviewTab === "links")}
            isAdmin={isAdmin}
            addOpen={addLinkOpen}
            onAddClose={() => setAddLinkOpen(false)}
            onDataChanged={load}
          />
        )}

        {data?.related &&
          (relatedTab === "similar" || relatedTab === "participations") && (
          <ArtistRelated
            related={data.related}
            tab={relatedTab}
            hidden={!(section === "overview" && overviewTab === "related")}
            orientation={cardOrientation}
            bandId={bandId}
            isAdmin={isAdmin}
            fetchInProgress={relatedFetchInProgress}
            onOpenArtist={onOpenArtist}
            onDataChanged={load}
          />
        )}

        {section === "overview" &&
          overviewTab === "related" &&
          ["movies", "series", "books", "games"].includes(relatedTab) && (
            <ArtistRelatedMedia
              bandId={bandId}
              tab={relatedTab}
              orientation={cardOrientation}
              isAdmin={isAdmin}
              addOpen={addSubjectMediaOpen}
              onAddClose={() => setAddSubjectMediaOpen(false)}
              onDataChanged={() => load({ silent: true })}
              onOpenMoviesLeaf={onOpenMoviesLeaf}
              onOpenSeriesFolder={onOpenSeriesFolder}
              onOpenBooksLeaf={onOpenBooksLeaf}
              onOpenGamesLeaf={onOpenGamesLeaf}
            />
          )}

        {data && section === "quiz" && (
          <ArtistQuiz
            bandId={bandId}
            isSolo={data.is_solo}
            mode={quizMode}
            onModeChange={setQuizMode}
            onOpenRelease={onOpenReleaseNavigate}
            onStopPageAudio={stopPageAudio}
            onSongsBeatChange={handleQuizSongsBeatChange}
          />
        )}

        {addSimilarOpen && (
          <AddSimilarModal
            bandId={bandId}
            onClose={() => setAddSimilarOpen(false)}
            onSaved={() => {
              setAddSimilarOpen(false);
              load();
            }}
          />
        )}

        {addProjectOpen && (
          <AddProjectModal
            bandId={bandId}
            members={(data?.lineup?.all || [])
              .map((m) => ({
                id: m.id,
                name: m.name || "Member",
              }))
              .filter((m) => m.id > 0)}
            onClose={() => setAddProjectOpen(false)}
            onSaved={() => {
              setAddProjectOpen(false);
              load();
            }}
          />
        )}

        {section === "audio" && audioEnabled && (
          <ArtistAudio
            state={audioState}
            bandId={bandId}
            referrerArtistName={data?.name ?? shell?.name ?? undefined}
            artistName={data?.name ?? shell?.name ?? undefined}
            cardLayout={releaseCardLayout}
            onPlayTrack={(path, title) => void handlePlay(path, title)}
            onOpenReleaseNavigate={onOpenReleaseNavigate}
            onOpenPlaylist={onOpenPlaylist}
            onOpenArtist={(id) => onOpenArtist(id)}
          />
        )}
        {data && section === "audio" && !data.media?.has_audio && !cachedAudio && (
          <p className="muted artist-section-empty">No audio folders found.</p>
        )}

        {section === "video" && (data?.media?.has_video || cachedVideo) && (
          <ArtistMediaGrid
            bandId={bandId}
            kind="video"
            cardLayout={releaseCardLayout}
            artistName={data?.name ?? shell?.name ?? undefined}
            refreshKey={mediaRefreshKey}
            officialOnly={mediaOfficialOnly}
            onOfficialOnlyChange={setMediaOfficialOnly}
            onHasUnofficialChange={setShowMediaOfficialBar}
            onOpenItem={(id, item) => {
              if (onOpenMoviesLeaf && item?.folder_path) {
                void moviesLeafFromFolderPath(item.folder_path).then((leaf) => {
                  if (!leaf) return;
                  saveSeriesEntryReferrer({
                    kind: "music",
                    bandId,
                    artistSection: "video",
                    title: data?.name ?? shell?.name ?? undefined,
                  });
                  onOpenMoviesLeaf(leaf.franchiseId, leaf.filmId, {
                    franchiseName: leaf.franchiseName,
                    filmTitle: leaf.filmTitle,
                  });
                });
                return;
              }
              onOpenMediaItem?.("video", id);
            }}
          />
        )}
        {data && section === "video" && !data.media?.has_video && !cachedVideo && (
          <p className="muted artist-section-empty">No movies found.</p>
        )}
        {section === "series" && (data?.media?.has_series || cachedSeries) && (
          <ArtistMediaGrid
            bandId={bandId}
            kind="series"
            cardLayout={releaseCardLayout}
            artistName={data?.name ?? shell?.name ?? undefined}
            refreshKey={mediaRefreshKey}
            officialOnly={mediaOfficialOnly}
            onOfficialOnlyChange={setMediaOfficialOnly}
            onHasUnofficialChange={setShowMediaOfficialBar}
            onOpenItem={(_id, item) => {
              const path = item?.folder_path?.trim();
              if (path && onOpenSeriesFolder) {
                onOpenSeriesFolder(path);
                return;
              }
            }}
          />
        )}
        {data &&
          section === "series" &&
          !data.media?.has_series &&
          !cachedSeries && (
            <p className="muted artist-section-empty">No series found.</p>
          )}
        {section === "library" && (data?.media?.has_library || cachedLibrary) && (
          <ArtistMediaGrid
            bandId={bandId}
            kind="library"
            cardLayout={releaseCardLayout}
            artistName={data?.name ?? shell?.name ?? undefined}
            refreshKey={mediaRefreshKey}
            officialOnly={mediaOfficialOnly}
            onOfficialOnlyChange={setMediaOfficialOnly}
            onHasUnofficialChange={setShowMediaOfficialBar}
            onOpenItem={(id) => onOpenMediaItem?.("library", id)}
          />
        )}
        {data && section === "library" && !data.media?.has_library && !cachedLibrary && (
          <p className="muted artist-section-empty">No books found.</p>
        )}
        {section === "tours" && data?.media?.has_tours ? (
          <ArtistTours
            bandId={bandId}
            cardLayout={releaseCardLayout}
            artistName={data?.name ?? shell?.name ?? undefined}
            refreshKey={mediaRefreshKey}
            onOpenTour={(tour) => onOpenTour?.(tour)}
          />
        ) : null}
        {data &&
          section === "tours" &&
          !data.media?.has_tours && (
            <p className="muted artist-section-empty">No tours found.</p>
          )}
        {section === "gallery" && galleryTabVisible(data?.media) && (
          <ArtistGallery state={galleryState} />
        )}
      </div>
    </div>
  );
}
