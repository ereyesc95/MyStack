import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchSeriesCatalog,
  fetchSeriesFilterOptions,
  resolveBooksPath,
  resolveGamesPath,
  resolveMoviesPath,
} from "../../api";
import { useMediaCollectionsChrome } from "../../useMediaCollectionsChrome";
import {
  getCachedUniverses,
  prefetchUniverses,
  subscribeUniversesChanged,
} from "../../universesCache";
import {
  defaultSectionForSource,
  saveArtistEntryReferrer,
} from "../../artistEntry";
import {
  artworkHomeModule,
  clearFranchiseHomeReferrer,
  getFranchiseHomeReferrer,
  isArtworkHomeElsewhere,
  preferredSectionForSource,
  saveFranchiseHomeReferrer,
} from "../../franchiseHome";
import { getDirectSeriesFromHome, getMediaEntrySource, getUniverseReturnTarget, setDirectSeriesFromHome, setMediaEntrySource, takePendingCatalogBrowse, takePendingCollectionsTab } from "../../mediaEntry";
import { shouldReturnToPhotosExclusive } from "../../photosExclusiveReturn";
import {
  getCachedSeriesDashboard,
  prefetchSeriesDashboard,
} from "../../seriesDashboardCache";
import {
  catalogBackgroundIso,
  catalogBackgroundUrl,
} from "../../catalogBackdrop";
import { resolveSubgenreId, vibeBrowseName } from "../../catalogBrowse";
import {
  loadOwnershipIndex,
  markFranchiseOwnership,
  type OwnershipIndex,
} from "../../leafOwnership";
import { clearMediaTheme } from "../../mediaTheme";
import { wrappedSeasonYear } from "../../moduleWrappedCache";
import {
  clearSeriesEntryReferrer,
  getSeriesEntryReferrer,
  pushSeriesCatalogRoute,
  pushSeriesRootRoute,
  parseSeriesCatalogPath,
  parseSeriesRootPath,
} from "../../seriesRoute";
import {
  moduleHomePlaybackClassNames,
  PlaybackCoverAtmosphere,
  useModuleHomeBeatPulse,
} from "../../usePlaybackCoverBg";
import type {
  CardOrientation,
  ModuleWrappedItem,
  SeriesDashboard,
  SeriesFilterMode,
  SeriesFilterOptions,
  SeriesFranchiseCard,
  SeriesOverviewTab,
  SeriesSection,
  Universe,
} from "../../types";
import {
  isMobilePortraitLayout,
  useDeviceLayout,
} from "../../usePhoneLayout";
import AddToUniverseModal from "../AddToUniverseModal";
import AppMenu from "../AppMenu";
import MyStackIcon from "../MyStackIcon";
import ManageCatalogModal from "../ManageCatalogModal";
import CardOrientationPicker from "../CardOrientationPicker";
import { IconMediaSeries, IconSeriesScope, IconUniverse } from "../MenuIcons";
import ModuleHomeAudioPlayer from "../ModuleHomeAudioPlayer";
import ModuleWrapped, {
  type ModuleWrappedBrowseTarget,
} from "../ModuleWrapped";
import ModuleTopBar, { type MediaOption } from "../ModuleTopBar";
import CatalogScopeToggle from "./CatalogScopeToggle";
import SeriesBrowse from "./SeriesBrowse";
import SeriesFranchisePage, {
  type SeriesFranchiseShell,
} from "./SeriesFranchisePage";
import SeriesHome from "./SeriesHome";
import SeriesSubseriesPage, {
  type SeriesCatalogBrowseTarget,
} from "./SeriesSubseriesPage";
import PhysicalCollectionBrowse, {
  type PhysicalCollectionBrowseApi,
} from "../PhysicalCollectionBrowse";

type SeriesTab = "home" | "catalog" | "collections";

type Props = {
  mediaOptions: MediaOption[];
  busy?: string;
  syncTick?: number;
  onImport: () => void;
  onSync: () => void;
  onChooseSource?: () => void;
  isAdmin?: boolean;
  userId?: number;
  onSwitchProfile?: () => void;
  onEditProfile?: () => void;
  onSelectMedia: (opt: MediaOption) => void;
  cardOrientation?: CardOrientation;
  onSetOrientation?: (next: CardOrientation) => void;
  franchiseId?: string;
  subseriesId?: string;
  seasonId?: string;
  section?: SeriesSection;
  overviewTab?: SeriesOverviewTab;
  universeId?: number;
  onNavigate: (patch: {
    franchiseId?: string;
    franchiseName?: string;
    subseriesId?: string;
    subseriesTitle?: string;
    seasonId?: string;
    seasonTitle?: string;
    section?: SeriesSection;
    overviewTab?: SeriesOverviewTab;
    universeId?: number;
  }) => void;
  onOpenMusicRelease?: (
    bandId: number,
    releaseId: string,
    seriesCtx?: {
      franchiseId?: string;
      subseriesId?: string;
      franchiseName?: string;
      franchiseIconUrl?: string | null;
      fromTab?: "home" | "catalog";
      catalogLetter?: string;
    }
  ) => void;
  onOpenArtist?: (
    bandId: number,
    section?: import("../../types").ArtistSection
  ) => void;
  onOpenMoviesFranchise?: (
    franchiseId: string,
    filmId?: string,
    section?: string,
    universeId?: number
  ) => void;
  onOpenBooksFranchise?: (
    franchiseId: string,
    bookId?: string,
    section?: string,
    universeId?: number
  ) => void;
  onOpenGamesFranchise?: (
    franchiseId: string,
    gameId?: string,
    section?: string,
    universeId?: number
  ) => void;
  /** Return to Games/Movies/Books when franchise was opened from that stack. */
  onOpenGamesHome?: (restore?: {
    fromTab?: "home" | "catalog";
    catalogLetter?: string;
  }) => void;
  onOpenMoviesHome?: (restore?: {
    fromTab?: "home" | "catalog";
    catalogLetter?: string;
  }) => void;
  onOpenBooksHome?: (restore?: {
    fromTab?: "home" | "catalog";
    catalogLetter?: string;
  }) => void;
  onOpenUniversePage?: (
    universeId: number,
    from: "home" | "catalog",
    universeName?: string
  ) => void;
  onBackToPhotos?: () => void;
};

export default function SeriesModule({
  mediaOptions,
  busy,
  syncTick = 0,
  onImport,
  onSync,
  onChooseSource,
  isAdmin = false,
  userId,
  onSwitchProfile,
  onEditProfile,
  onSelectMedia,
  cardOrientation = "portrait",
  onSetOrientation,
  franchiseId,
  subseriesId,
  seasonId,
  section = "overview",
  overviewTab = "about",
  universeId,
  onNavigate,
  onOpenMusicRelease,
  onOpenArtist,
  onOpenMoviesFranchise,
  onOpenBooksFranchise,
  onOpenGamesFranchise,
  onOpenGamesHome,
  onOpenMoviesHome,
  onOpenBooksHome,
  onOpenUniversePage,
  onBackToPhotos,
}: Props) {
  const [tab, setTab] = useState<SeriesTab>(() => {
    if (franchiseId) return "catalog";
    if (typeof window !== "undefined" && parseSeriesCatalogPath(window.location.pathname)) {
      return "catalog";
    }
    return "home";
  });
  useEffect(() => {
    if (!franchiseId && takePendingCollectionsTab("series")) {
      setTab("collections");
    }
  }, [franchiseId, syncTick]);
  const [franchises, setFranchises] = useState<SeriesFranchiseCard[]>([]);
  const [catalogLetters, setCatalogLetters] = useState<string[]>([]);
  const [dashboard, setDashboard] = useState<SeriesDashboard | null>(
    () => getCachedSeriesDashboard()
  );
  const [filterOptions, setFilterOptions] = useState<SeriesFilterOptions | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [dashLoading, setDashLoading] = useState(
    () => !getCachedSeriesDashboard()
  );
  const [error, setError] = useState<string | null>(null);
  const [manageCatalogOpen, setManageCatalogOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<SeriesFilterMode>("name");
  const [catalogScope, setCatalogScope] = useState<
    "franchises" | "shows" | "universes" | "platforms"
  >(
    "shows"
  );
  const [universes, setUniverses] = useState<Universe[]>(
    () => getCachedUniverses("series") ?? []
  );
  const [addUniverseOpen, setAddUniverseOpen] = useState(false);
  const [universeReloadKey, setUniverseReloadKey] = useState(0);
  const [franchiseShell, setFranchiseShell] =
    useState<SeriesFranchiseShell | null>(null);
  const [search, setSearch] = useState("");
  const [letter, setLetter] = useState("A");
  const [continentId, setContinentId] = useState<number | "">("");
  const [countryId, setCountryId] = useState<number | "">("");
  const [startDecade, setStartDecade] = useState<number | "">("");
  const [endDecade, setEndDecade] = useState<number | "">("");
  const [subgenreId, setSubgenreId] = useState<number | "">("");
  const [publisher, setPublisher] = useState("");
  const [writer, setWriter] = useState("");
  /** Where the user entered the franchise/subseries from. */
  const [entrySource, setEntrySource] = useState<"home" | "catalog">("catalog");
  /** True when a leaf/show was opened directly from Home (Best Series), not via franchise hub. */
  const directLeafFromHomeRef = useRef(false);
  const [ownership, setOwnership] = useState<OwnershipIndex | null>(null);
  const physicalManageRef = useRef<PhysicalCollectionBrowseApi | null>(null);
  const mediaChrome = useMediaCollectionsChrome("series", userId, syncTick);

  useEffect(() => {
    if (!userId) {
      setOwnership(null);
      return;
    }
    let cancelled = false;
    const load = () => {
      void loadOwnershipIndex("series")
        .then((idx) => {
          if (!cancelled) setOwnership(idx);
        })
        .catch(() => {
          if (!cancelled) setOwnership(null);
        });
    };
    load();
    const onChanged = (e: Event) => {
      const mod = (e as CustomEvent<{ module?: string }>).detail?.module;
      if (mod && mod !== "series") return;
      load();
    };
    window.addEventListener("leaf-ownership-changed", onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("leaf-ownership-changed", onChanged);
    };
  }, [userId, syncTick]);

  // HobbyStack owns Physical media cards; Series only surfaces what exists there.
  const showCollectionsTab =
    mediaChrome.collections.length > 0 || tab === "collections";

  const ownedFranchises = useMemo(
    () => markFranchiseOwnership(franchises, ownership),
    [franchises, ownership]
  );

  const seriesLeafFilterModes = useMemo(() => {
    const modes: { id: SeriesFilterMode; label: string }[] = [
      { id: "name", label: "NAME" },
      { id: "continent", label: "CONTINENT" },
      { id: "country", label: "COUNTRY" },
      { id: "start", label: "START DATE" },
      { id: "end", label: "END DATE" },
      { id: "genre", label: "GENRE" },
      { id: "publisher", label: "PUBLISHER" },
      { id: "writer", label: "WRITER" },
      { id: "most_played", label: "MOST PLAYED" },
    ];
    if (catalogScope === "shows" && (ownership?.counts.owned ?? 0) > 0) {
      modes.push({ id: "owned", label: "OWNED" });
    }
    return modes;
  }, [catalogScope, ownership]);

  useEffect(() => {
    if (catalogScope !== "shows" && filterMode === "owned") {
      setFilterMode("name");
    }
  }, [catalogScope, filterMode]);

  const backgroundIso = useMemo(
    () => catalogBackgroundIso(filterMode, countryId, filterOptions),
    [filterMode, countryId, filterOptions]
  );
  const backgroundUrl = useMemo(
    () =>
      catalogBackgroundUrl(filterMode, {
        continentId,
        subgenreId,
        startDecade,
        endDecade,
        filterOptions,
      }),
    [
      filterMode,
      continentId,
      subgenreId,
      startDecade,
      endDecade,
      filterOptions,
    ]
  );
  const moduleBackdrop =
    tab === "catalog" &&
    !franchiseId &&
    Boolean(backgroundUrl || backgroundIso);

  const showModuleChrome = !franchiseId;
  const deviceLayout = useDeviceLayout();
  const portraitMenuChrome =
    isMobilePortraitLayout(deviceLayout) ||
    deviceLayout === "tablet-portrait";
  const [homeAudioPlaying, setHomeAudioPlaying] = useState(false);
  const [homeAudioHasSrc, setHomeAudioHasSrc] = useState(false);
  useModuleHomeBeatPulse({
    enabled:
      !franchiseId && (homeAudioHasSrc || homeAudioPlaying || tab === "home"),
    playing: homeAudioPlaying,
  });
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const wrappedYear = wrappedSeasonYear();
  const showHomeWrapped = tab === "home" && wrappedYear != null;
  const [homeAudioCover, setHomeAudioCover] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Name+letter is the common path — page that letter server-side.
      // Other filter modes need the full enriched set (warm cache keeps this cheap).
      const letterScoped = filterMode === "name" && Boolean(letter);
      const data = await fetchSeriesCatalog(
        letterScoped ? { letter } : undefined
      );
      setFranchises(data.franchises);
      const letters = (data as { letters?: string[] }).letters;
      if (Array.isArray(letters) && letters.length) {
        setCatalogLetters(letters);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [filterMode, letter]);

  const loadDashboard = useCallback(async (force = false) => {
    const cached = force ? null : getCachedSeriesDashboard();
    if (cached) {
      setDashboard(cached);
      setDashLoading(false);
    } else {
      setDashLoading(true);
    }
    try {
        const [dash, uni] = await Promise.all([
          prefetchSeriesDashboard({ force }),
          prefetchUniverses("series"),
        ]);
      setDashboard(dash);
      setUniverses(uni);
    } catch {
      if (!cached) setDashboard(null);
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(
    () =>
      subscribeUniversesChanged(() => {
        void prefetchUniverses("series", { force: true }).then(setUniverses);
      }),
    []
  );

  const loadFilters = useCallback(async () => {
    try {
      setFilterOptions(await fetchSeriesFilterOptions());
    } catch {
      setFilterOptions(null);
    }
  }, []);

  useEffect(() => {
    if (universeId != null) {
      setEntrySource(getMediaEntrySource());
    }
  }, [universeId]);

  useEffect(() => {
    const pending = takePendingCatalogBrowse("series");
    if (!pending) return;
    clearMediaTheme(userId);
    setEntrySource("catalog");
    setTab("catalog");
    pushSeriesCatalogRoute(true);
    onNavigate({
      franchiseId: undefined,
      subseriesId: undefined,
      seasonId: undefined,
      section: "overview",
      universeId: undefined,
    });
    setFilterMode(pending.mode);
    setSearch("");
    setLetter(
      pending.letter ||
        (pending.mode === "name" ? "A" : "")
    );
    setContinentId("");
    setCountryId(pending.countryId ?? "");
    setStartDecade("");
    setEndDecade("");
    setSubgenreId(pending.subgenreId ?? "");
    setPublisher(pending.publisher ?? "");
    setWriter(pending.writer ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot pending browse
  }, []);

  useEffect(() => {
    void loadDashboard(syncTick > 0);
  }, [loadDashboard, syncTick]);

  useEffect(() => {
    // Catalog + filters are heavy — only load when browsing catalog or a franchise.
    if (tab === "catalog" || franchiseId) {
      void loadCatalog();
      void loadFilters();
    }
  }, [tab, franchiseId, loadCatalog, loadFilters, syncTick]);

  const openUniverseLanding = useCallback(
    (id: number, from: "home" | "catalog" = "catalog") => {
      setMediaEntrySource(from);
      setEntrySource(from);
      const name = universes.find((u) => u.id === id)?.name;
      onOpenUniversePage?.(id, from, name);
    },
    [onOpenUniversePage, universes]
  );

  useEffect(() => {
    if (franchiseId) {
      setTab("catalog");
      return;
    }
    const syncTabFromPath = () => {
      if (parseSeriesCatalogPath(window.location.pathname)) setTab("catalog");
      else if (parseSeriesRootPath(window.location.pathname)) setTab("home");
    };
    syncTabFromPath();
    window.addEventListener("popstate", syncTabFromPath);
    return () => window.removeEventListener("popstate", syncTabFromPath);
  }, [franchiseId]);

  useEffect(() => {
    if (!franchiseId) {
      setFranchiseShell(null);
      return;
    }
    const card = franchises.find((f) => f.id === franchiseId);
    if (!card) return;
    if (subseriesId) {
      const show = card.subseries.find((s) => s.id === subseriesId);
      if (show) {
        setFranchiseShell((prev) => ({
          name: card.name,
          cover_url: show.cover_url || card.cover_url,
          logo_url: prev?.logo_url || card.logo_url || null,
          icon_url: prev?.icon_url || card.icon_url || null,
        }));
        return;
      }
    }
    setFranchiseShell((prev) => ({
      name: card.name,
      cover_url: card.cover_url,
      logo_url: prev?.logo_url || card.logo_url || null,
      icon_url: prev?.icon_url || card.icon_url || null,
    }));
  }, [franchiseId, subseriesId, franchises]);

  const media =
    mediaOptions.find((m) => m.kind === "series") ?? mediaOptions[0];

  const openFranchise = (
    id: string,
    nextSubseriesId?: string,
    shellHint?: SeriesFranchiseShell | null,
    from: "home" | "catalog" = "catalog"
  ) => {
    setMediaEntrySource(from);
    setEntrySource(from);
    if (shellHint) setFranchiseShell(shellHint);
    if (!nextSubseriesId) {
      directLeafFromHomeRef.current = false;
      setDirectSeriesFromHome(false);
    }
    setTab("catalog");
    const card = (
      franchises.find((f) => f.id === id) ||
      dashboard?.top_franchises?.find((f) => f.id === id) ||
      null
    ) as
      | (SeriesFranchiseCard & {
          is_standalone?: boolean;
          primary_subseries_id?: string | null;
        })
      | null;
    const standaloneId =
      nextSubseriesId == null &&
      card?.is_standalone &&
      card.primary_subseries_id
        ? card.primary_subseries_id
        : nextSubseriesId;
    saveFranchiseHomeReferrer({
      source: "series",
      home: "series",
      fromTab: from,
      catalogLetter: from === "catalog" ? letter || "A" : undefined,
      franchiseId: id,
      franchiseName: card?.name,
      preferredSection: preferredSectionForSource("series"),
      backLabel: "SERIES",
    });
    const subTitle =
      standaloneId && card
        ? (card.subseries || []).find((s) => s.id === standaloneId)?.title ||
          (card.is_standalone ? card.name : undefined)
        : undefined;
    onNavigate({
      franchiseId: id,
      franchiseName: card?.name || shellHint?.name,
      subseriesId: standaloneId,
      subseriesTitle: subTitle,
      seasonId: undefined,
      section: "overview",
    });
  };

  const resolveFranchiseCard = (id: string) =>
    franchises.find((f) => f.id === id) ||
    dashboard?.top_franchises?.find((f) => f.id === id) ||
    null;

  const franchiseShellHint = (
    card: { name: string; cover_url?: string | null; logo_url?: string | null; icon_url?: string | null } | null
  ): SeriesFranchiseShell | undefined =>
    card
      ? {
          name: card.name,
          cover_url: card.cover_url ?? null,
          logo_url: card.logo_url ?? null,
          icon_url: card.icon_url ?? null,
        }
      : undefined;

  const tryOpenMusicArtistFromFranchise = (
    id: string,
    fromTab: "home" | "catalog" = "catalog"
  ): boolean => {
    const card = resolveFranchiseCard(id);
    if (
      !card?.is_music_franchise ||
      card.music_band_id == null ||
      !onOpenArtist
    ) {
      return false;
    }
    const mediaSection = defaultSectionForSource("series");
    saveArtistEntryReferrer({
      source: "series",
      section: mediaSection,
      fromTab,
      catalogLetter: fromTab === "catalog" ? letter || "A" : undefined,
      // No franchiseId — Back restores Series home/catalog, not a hub.
      franchiseName: card.name,
      backLabel: "SERIES",
    });
    onOpenArtist(card.music_band_id, "overview");
    return true;
  };

  const tryOpenArtworkHomeFranchise = (
    id: string,
    fromTab: "home" | "catalog" = "catalog"
  ): boolean => {
    const card = resolveFranchiseCard(id);
    if (!card || !isArtworkHomeElsewhere(card, "series")) return false;
    const home = artworkHomeModule(card);
    if (!home) return false;
    saveFranchiseHomeReferrer({
      source: "series",
      home,
      fromTab,
      catalogLetter: fromTab === "catalog" ? letter || "A" : undefined,
      franchiseId: id,
      franchiseName: card.name,
      preferredSection: preferredSectionForSource("series"),
      backLabel: "SERIES",
    });
    if (home === "movies") {
      onOpenMoviesFranchise?.(id);
      return true;
    }
    if (home === "books") {
      onOpenBooksFranchise?.(id);
      return true;
    }
    return false;
  };

  const backToHome = () => {
    clearMediaTheme(userId);
    setFranchiseShell(null);
    setTab("home");
    pushSeriesRootRoute(true);
    onNavigate({
      franchiseId: undefined,
      subseriesId: undefined,
      seasonId: undefined,
      section: "overview",
    });
  };

  const backToCatalog = () => {
    clearMediaTheme(userId);
    setFranchiseShell(null);
    setTab("catalog");
    pushSeriesCatalogRoute(true);
    onNavigate({
      franchiseId: undefined,
      subseriesId: undefined,
      seasonId: undefined,
      section: "overview",
    });
  };

  const backFromFranchise = () => {
    const from = getMediaEntrySource() || entrySource;
    if (universeId != null) {
      onOpenUniversePage?.(
        universeId,
        from,
        getUniverseReturnTarget().universeName
      );
      return;
    }
    if (from === "home") {
      backToHome();
      return;
    }
    backToCatalog();
  };

  const backFromDeepLink = () => {
    if (shouldReturnToPhotosExclusive() && onBackToPhotos) {
      onBackToPhotos();
      return;
    }
    const homeRef = getFranchiseHomeReferrer();
    if (homeRef?.home === "series") {
      const restore = {
        fromTab: homeRef.fromTab,
        catalogLetter: homeRef.catalogLetter,
      };
      if (homeRef.source === "games" && onOpenGamesHome) {
        clearFranchiseHomeReferrer();
        onOpenGamesHome(restore);
        return;
      }
      if (homeRef.source === "movies" && onOpenMoviesHome) {
        clearFranchiseHomeReferrer();
        onOpenMoviesHome(restore);
        return;
      }
      if (homeRef.source === "books" && onOpenBooksHome) {
        clearFranchiseHomeReferrer();
        onOpenBooksHome(restore);
        return;
      }
    }
    const ref = getSeriesEntryReferrer();
    if (ref?.kind === "movies" && ref.franchiseId && onOpenMoviesFranchise) {
      clearSeriesEntryReferrer();
      onOpenMoviesFranchise(ref.franchiseId, ref.filmId, ref.section || "series");
      return;
    }
    if (ref?.kind === "books" && ref.franchiseId && onOpenBooksFranchise) {
      clearSeriesEntryReferrer();
      onOpenBooksFranchise(
        ref.franchiseId,
        ref.bookId,
        ref.section || "series",
        ref.universeId
      );
      return;
    }
    backFromFranchise();
  };

  const backFromSubseries = () => {
    if (shouldReturnToPhotosExclusive() && onBackToPhotos) {
      onBackToPhotos();
      return;
    }
    const ref = getSeriesEntryReferrer();
    if (ref?.kind === "music" && ref.bandId != null && onOpenArtist) {
      clearSeriesEntryReferrer();
      onOpenArtist(
        ref.bandId,
        (ref.artistSection as import("../../types").ArtistSection) || "series"
      );
      return;
    }
    if (ref?.kind === "movies" && ref.franchiseId && onOpenMoviesFranchise) {
      clearSeriesEntryReferrer();
      onOpenMoviesFranchise(ref.franchiseId, ref.filmId, ref.section || "series");
      return;
    }
    if (ref?.kind === "books" && ref.franchiseId && onOpenBooksFranchise) {
      clearSeriesEntryReferrer();
      onOpenBooksFranchise(
        ref.franchiseId,
        ref.bookId,
        ref.section || "series",
        ref.universeId
      );
      return;
    }
    const from = getMediaEntrySource() || entrySource;
    if (universeId != null) {
      onOpenUniversePage?.(
        universeId,
        from,
        getUniverseReturnTarget().universeName
      );
      return;
    }
    // Opened a show/leaf directly from Home (Best Series) → return to Home.
    const fromHome =
      directLeafFromHomeRef.current || getDirectSeriesFromHome();
    if (fromHome) {
      directLeafFromHomeRef.current = false;
      setDirectSeriesFromHome(false);
      if (from === "home") {
        backToHome();
        return;
      }
    }
    // Synthetics still have one subseries — use is_standalone, not empty subseries list.
    const card = (
      franchises.find((f) => f.id === franchiseId) ||
      dashboard?.top_franchises?.find((f) => f.id === franchiseId)
    ) as { is_standalone?: boolean } | undefined;
    const isStandaloneLeaf = Boolean(card?.is_standalone);
    if (isStandaloneLeaf) {
      if (from === "home") backToHome();
      else backToCatalog();
      return;
    }
    onNavigate({
      franchiseId,
      subseriesId: undefined,
      seasonId: undefined,
      section: "overview",
      overviewTab: "about",
    });
  };

  const browseCatalog = (target: SeriesCatalogBrowseTarget) => {
    clearMediaTheme(userId);
    setFranchiseShell(null);
    setTab("catalog");
    pushSeriesCatalogRoute(true);
    onNavigate({
      franchiseId: undefined,
      subseriesId: undefined,
      seasonId: undefined,
      section: "overview",
      universeId: undefined,
    });
    setFilterMode(target.mode);
    setSearch("");
    setLetter(target.mode === "name" ? "A" : "");
    setContinentId("");
    setCountryId(target.countryId ?? "");
    setStartDecade("");
    setEndDecade("");
    let nextSubgenre: number | "" = target.subgenreId ?? "";
    if (nextSubgenre === "" && target.genreName) {
      if (filterOptions) {
        nextSubgenre = resolveSubgenreId(filterOptions, target.genreName);
      } else {
        void (async () => {
          const opts = await fetchSeriesFilterOptions().catch(() => null);
          if (opts) setFilterOptions(opts);
          setSubgenreId(resolveSubgenreId(opts, target.genreName));
        })();
      }
    }
    setSubgenreId(nextSubgenre);
    setPublisher(target.publisher ?? "");
    setWriter(target.writer ?? "");
  };

  const openWrappedVibe = (item: ModuleWrappedItem) => {
    const name = vibeBrowseName(item);
    clearMediaTheme(userId);
    setFranchiseShell(null);
    setTab("catalog");
    pushSeriesCatalogRoute(true);
    onNavigate({
      franchiseId: undefined,
      subseriesId: undefined,
      seasonId: undefined,
      section: "overview",
      universeId: undefined,
    });
    setFilterMode("genre");
    setSearch("");
    setLetter("");
    setContinentId("");
    setCountryId("");
    setStartDecade("");
    setEndDecade("");
    setPublisher("");
    setWriter("");
    if (filterOptions) {
      setSubgenreId(resolveSubgenreId(filterOptions, name));
      return;
    }
    void (async () => {
      const opts = await fetchSeriesFilterOptions().catch(() => null);
      if (opts) setFilterOptions(opts);
      setSubgenreId(resolveSubgenreId(opts, name));
    })();
  };

  const openMusicRelease = (bandId: number, releaseId: string) => {
    if (!onOpenMusicRelease) return;
    onOpenMusicRelease(bandId, releaseId, {
      franchiseId: franchiseId || undefined,
      subseriesId,
      franchiseName: franchiseShell?.name,
      franchiseIconUrl: franchiseShell?.icon_url,
      fromTab: !franchiseId ? tab : undefined,
      catalogLetter:
        !franchiseId && tab === "catalog" ? letter || "A" : undefined,
    });
  };

  if (!showModuleChrome && franchiseId && subseriesId) {
    return (
      <div className="series-module">
        <SeriesSubseriesPage
          franchiseId={franchiseId}
          franchiseName={franchiseShell?.name}
          franchiseLogoUrl={franchiseShell?.logo_url}
          franchiseIconUrl={franchiseShell?.icon_url}
          subseriesId={subseriesId}
          seasonId={seasonId}
          section={section}
          overviewTab={overviewTab}
          universeId={universeId}
          busy={busy}
          isAdmin={isAdmin}
          userId={userId}
          cardOrientation={cardOrientation}
          onSetOrientation={onSetOrientation}
          onOpenRelatedLocal={(it) => {
            const title = (it.title || it.name || "").trim().toLowerCase();
            if (!title) return false;
            for (const f of franchises) {
              if ((f.name || "").trim().toLowerCase() === title) {
                onNavigate({
                  franchiseId: f.id,
                  subseriesId: undefined,
                  seasonId: undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return true;
              }
              const hit = (f.subseries || []).find(
                (s) => (s.title || "").trim().toLowerCase() === title
              );
              if (hit) {
                onNavigate({
                  franchiseId: f.id,
                  subseriesId: hit.id,
                  seasonId: undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return true;
              }
            }
            return false;
          }}
          onImport={onImport}
          onSync={onSync}
          onChooseSource={onChooseSource}
          onSwitchProfile={onSwitchProfile}
          onEditProfile={onEditProfile}
          onBack={() => {
            const from = getMediaEntrySource() || entrySource;
            if (universeId != null) {
              onOpenUniversePage?.(
                universeId,
                from,
                getUniverseReturnTarget().universeName
              );
              return;
            }
            backFromSubseries();
          }}
          backLabelOverride={
            universeId != null
              ? getUniverseReturnTarget().universeName || "UNIVERSE"
              : shouldReturnToPhotosExclusive()
                ? "EXCLUSIVE"
                : (() => {
                  const ref = getSeriesEntryReferrer();
                  if (ref?.kind === "music" && (ref.title || ref.bandId)) {
                    return (ref.title || "ARTIST").toLocaleUpperCase();
                  }
                  if (ref?.kind === "books" && (ref.title || ref.franchiseId)) {
                    return (ref.title || "BOOKS").toLocaleUpperCase();
                  }
                  if (ref?.kind === "movies" && (ref.title || ref.franchiseId)) {
                    return (ref.title || "MOVIES").toLocaleUpperCase();
                  }
                  return directLeafFromHomeRef.current ||
                    getDirectSeriesFromHome() ||
                    Boolean(
                      franchises.find((f) => f.id === franchiseId)?.is_standalone
                    )
                    ? (getMediaEntrySource() || entrySource) === "home"
                      ? "HOME"
                      : "CATALOG"
                    : undefined;
                })()
          }
          onBrowseCatalog={browseCatalog}
          onOpenMusicRelease={openMusicRelease}
          onOpenArtist={
            onOpenArtist
              ? (bandId) => {
                  saveArtistEntryReferrer({
                    source: "series",
                    section: defaultSectionForSource("series"),
                    fromTab: entrySource,
                    franchiseId,
                    franchiseName:
                      franchises.find((f) => f.id === franchiseId)?.name,
                    backLabel: (
                      franchises.find((f) => f.id === franchiseId)?.name ||
                      "SERIES"
                    ).toLocaleUpperCase(),
                  });
                  onOpenArtist(bandId);
                }
              : undefined
          }
          onOpenMoviesPath={(path) => {
            void resolveMoviesPath(path)
              .then((hit) => {
                onOpenMoviesFranchise?.(hit.work_id, hit.film_id ?? undefined);
              })
              .catch(() => {
                /* fall through — keep series movies tab usable offline */
              });
          }}
          onOpenBooksPath={(path) => {
            void resolveBooksPath(path)
              .then((hit) => {
                onOpenBooksFranchise?.(hit.work_id, hit.book_id ?? undefined);
              })
              .catch(() => {});
          }}
          onOpenGamesPath={(path) => {
            void resolveGamesPath(path)
              .then((hit) => {
                onOpenGamesFranchise?.(
                  hit.franchise_id,
                  hit.game_id ?? undefined
                );
              })
              .catch(() => {});
          }}
          onOpenUniverseLeaf={(leaf) => {
            if (leaf.module === "movies") {
              onOpenMoviesFranchise?.(
                leaf.franchiseId,
                leaf.leafId,
                "overview",
                universeId
              );
              return;
            }
            if (leaf.module === "books") {
              onOpenBooksFranchise?.(
                leaf.franchiseId,
                leaf.leafId,
                "overview",
                universeId
              );
              return;
            }
            onNavigate({
              franchiseId: leaf.franchiseId,
              subseriesId:
                leaf.leafId === leaf.franchiseId ? undefined : leaf.leafId,
              seasonId: undefined,
              section: "overview",
              overviewTab: "about",
              universeId,
            });
          }}
          onOpenUniverseParent={(id, name) => {
            onOpenUniversePage?.(
              id,
              getMediaEntrySource() || entrySource,
              name || getUniverseReturnTarget().universeName
            );
          }}
          onNavigate={(patch) => {
            const nextSub =
              "subseriesId" in patch ? patch.subseriesId : subseriesId;
            if ("subseriesId" in patch && patch.subseriesId) {
              // Drilling from franchise hub into a show — back should return to hub.
              directLeafFromHomeRef.current = false;
            }
            const nextUniverse =
              "universeId" in patch ? patch.universeId : universeId;
            onNavigate({
              franchiseId:
                "franchiseId" in patch && patch.franchiseId
                  ? patch.franchiseId
                  : franchiseId,
              subseriesId: nextSub,
              seasonId: "seasonId" in patch ? patch.seasonId : seasonId,
              section: patch.section ?? section,
              overviewTab:
                "overviewTab" in patch && patch.overviewTab != null
                  ? patch.overviewTab
                  : nextUniverse != null && !nextSub
                    ? "related"
                    : overviewTab,
              universeId: nextUniverse,
            });
          }}
        />
      </div>
    );
  }

  if (!showModuleChrome && franchiseId) {
    return (
      <div className="series-module">
        <SeriesFranchisePage
          key={`series-franchise-${franchiseId}-${universeReloadKey}`}
          franchiseId={franchiseId}
          subseriesId={subseriesId}
          seasonId={seasonId}
          section={section}
          overviewTab={overviewTab}
          universeId={universeId}
          shell={franchiseShell}
          franchises={franchises}
          busy={busy}
          isAdmin={isAdmin}
          userId={userId}
          cardOrientation={cardOrientation}
          onSetOrientation={onSetOrientation}
          onImport={onImport}
          onSync={onSync}
          onChooseSource={onChooseSource}
          onSwitchProfile={onSwitchProfile}
          onEditProfile={onEditProfile}
          onBack={backFromDeepLink}
          backLabel={
            universeId != null
              ? getUniverseReturnTarget().universeName || "UNIVERSE"
              : shouldReturnToPhotosExclusive()
                ? "EXCLUSIVE"
                : (() => {
                  const homeRef = getFranchiseHomeReferrer();
                  if (
                    homeRef?.source === "games" &&
                    homeRef.home === "series"
                  ) {
                    return homeRef.backLabel || "GAMES";
                  }
                  if (
                    homeRef?.source === "movies" &&
                    homeRef.home === "series"
                  ) {
                    return homeRef.backLabel || "MOVIES";
                  }
                  if (
                    homeRef?.source === "books" &&
                    homeRef.home === "series"
                  ) {
                    return homeRef.backLabel || "BOOKS";
                  }
                  const ref = getSeriesEntryReferrer();
                  if (ref?.kind === "books" && (ref.title || ref.franchiseId)) {
                    return (ref.title || "BOOKS").toLocaleUpperCase();
                  }
                  if (ref?.kind === "movies" && (ref.title || ref.franchiseId)) {
                    return (ref.title || "MOVIES").toLocaleUpperCase();
                  }
                  return entrySource === "home" ? "HOME" : "CATALOG";
                })()
          }
          onAddToUniverse={
            isAdmin ? () => setAddUniverseOpen(true) : undefined
          }
          onOpenFranchise={(id) => {
            if (tryOpenMusicArtistFromFranchise(id, "catalog")) return;
            if (tryOpenArtworkHomeFranchise(id, "catalog")) return;
            const card = resolveFranchiseCard(id);
            openFranchise(id, undefined, franchiseShellHint(card), "catalog");
          }}
          onBrowseCatalog={browseCatalog}
          onOpenMusicRelease={openMusicRelease}
          onOpenArtist={onOpenArtist}
          onOpenMoviesPath={(path) => {
            void resolveMoviesPath(path)
              .then((hit) => {
                onOpenMoviesFranchise?.(hit.work_id, hit.film_id ?? undefined);
              })
              .catch(() => {
                /* fall through — keep series movies tab usable offline */
              });
          }}
          onOpenBooksPath={(path) => {
            void resolveBooksPath(path)
              .then((hit) => {
                onOpenBooksFranchise?.(hit.work_id, hit.book_id ?? undefined);
              })
              .catch(() => {});
          }}
          onOpenGamesPath={(path) => {
            void resolveGamesPath(path)
              .then((hit) => {
                onOpenGamesFranchise?.(
                  hit.franchise_id,
                  hit.game_id ?? undefined
                );
              })
              .catch(() => {});
          }}
          onOpenMoviesFranchise={(fid, filmId, uid) => {
            onOpenMoviesFranchise?.(fid, filmId, "overview", uid);
          }}
          onShellUpdate={(next) => {
            setFranchiseShell((prev) => {
              if (
                prev?.name === next.name &&
                prev?.cover_url === next.cover_url &&
                prev?.logo_url === next.logo_url &&
                prev?.icon_url === next.icon_url
              ) {
                return prev;
              }
              return next;
            });
          }}
          onNavigate={(patch) => {
            if ("subseriesId" in patch && patch.subseriesId) {
              directLeafFromHomeRef.current = false;
            }
            onNavigate({
              franchiseId:
                "franchiseId" in patch && patch.franchiseId
                  ? patch.franchiseId
                  : franchiseId,
              subseriesId:
                "subseriesId" in patch ? patch.subseriesId : subseriesId,
              seasonId: "seasonId" in patch ? patch.seasonId : seasonId,
              section: patch.section ?? section,
              overviewTab: patch.overviewTab ?? overviewTab,
              universeId:
                "universeId" in patch ? patch.universeId : universeId,
            });
          }}
        />
        {addUniverseOpen && isAdmin ? (
          <AddToUniverseModal
            module="series"
            franchiseId={franchiseId}
            onClose={() => setAddUniverseOpen(false)}
            onSaved={() => {
              setAddUniverseOpen(false);
              setUniverseReloadKey((k) => k + 1);
            }}
          />
        ) : null}
      </div>
    );
  }

  const showHomePlaybackBg = Boolean(homeAudioPlaying && homeAudioCover);

  return (
    <div
      className={`series-module${moduleHomePlaybackClassNames({
        backdrop: moduleBackdrop && !showHomePlaybackBg,
        showPlaybackBg: showHomePlaybackBg,
        hasSrc:
          !franchiseId &&
          (homeAudioHasSrc || homeAudioPlaying || tab === "home" || tab === "catalog"),
        playing: homeAudioPlaying,
      })}`}
    >
      {showHomePlaybackBg ||
      homeAudioPlaying ||
      homeAudioHasSrc ||
      (!franchiseId && (tab === "home" || tab === "catalog")) ? (
        <PlaybackCoverAtmosphere
          playing={homeAudioPlaying}
          hasSrc={homeAudioHasSrc || !franchiseId}
          coverUrl={homeAudioCover}
        />
      ) : moduleBackdrop ? (
        <div className="music-module__backdrop" aria-hidden>
          {backgroundIso ? (
            <span
              className={`music-module__backdrop-flag fi fi-${backgroundIso}`}
            />
          ) : backgroundUrl ? (
            <div
              className="music-module__backdrop-image"
              style={{ backgroundImage: `url(${backgroundUrl})` }}
            />
          ) : null}
          <div className="music-module__backdrop-overlay" />
        </div>
      ) : null}
      <ModuleTopBar
        media={media}
        mediaOptions={mediaOptions}
        onSelectMedia={onSelectMedia}
        tabsReady={mediaChrome.ready}
        tabs={
          mediaChrome.ready
            ? [
                {
                  id: "home",
                  label: "HOME",
                  active: tab === "home",
                  onClick: () => {
                    setTab("home");
                    pushSeriesRootRoute();
                    onNavigate({
                      franchiseId: undefined,
                      subseriesId: undefined,
                      seasonId: undefined,
                      section: "overview",
                    });
                  },
                },
                {
                  id: "catalog",
                  label: "SERIES",
                  active: tab === "catalog",
                  onClick: () => {
                    setTab("catalog");
                    pushSeriesCatalogRoute();
                    onNavigate({
                      franchiseId: undefined,
                      subseriesId: undefined,
                      seasonId: undefined,
                      section: "overview",
                    });
                  },
                },
                ...(showCollectionsTab
                  ? [
                      {
                        id: "collections" as const,
                        label: "COLLECTIONS",
                        active: tab === "collections",
                        onClick: () => setTab("collections"),
                      },
                    ]
                  : []),
              ]
            : []
        }
        menu={
          <>
            {busy ? (
              <span className="status-bar module-top-bar__status">{busy}</span>
            ) : null}
            {tab === "catalog" && !portraitMenuChrome ? (
              <CatalogScopeToggle
                value={catalogScope}
                onChange={setCatalogScope}
                hasUniverses={universes.length > 0}
              />
            ) : null}
            {tab === "catalog" && onSetOrientation ? (
              <CardOrientationPicker
                value={cardOrientation}
                onChange={onSetOrientation}
                includeBadge
              />
            ) : null}
            {showModuleChrome ? (
              <ModuleHomeAudioPlayer
                module="series"
                userId={userId}
                hideToggle={portraitMenuChrome}
                onPlayingChange={setHomeAudioPlaying}
                onCoverChange={setHomeAudioCover}
                onHasSrcChange={setHomeAudioHasSrc}
                onOpenMusicRelease={(bandId, releaseId) =>
                  openMusicRelease(bandId, releaseId)
                }
                onOpenMusicArtist={
                  onOpenArtist
                    ? (bandId) => {
                        saveArtistEntryReferrer({
                          source: "series",
                          section: defaultSectionForSource("series"),
                          fromTab: tab,
                          catalogLetter:
                            tab === "catalog" ? letter || "A" : undefined,
                          backLabel: "SERIES",
                        });
                        onOpenArtist(bandId, "overview");
                      }
                    : undefined
                }
                onOpenSourceLeaf={(src) => {
                  setMediaEntrySource("home");
                  setDirectSeriesFromHome(true);
                  onNavigate({
                    franchiseId: src.franchiseId,
                    subseriesId: src.leafId || undefined,
                    section: "overview",
                    overviewTab: "about",
                  });
                }}
              />
            ) : null}
            {showHomeWrapped && !portraitMenuChrome ? (
              <button
                type="button"
                className="music-home-wrapped-btn"
                title={`${wrappedYear} Wrapped`}
                aria-label={`${wrappedYear} Wrapped`}
                onClick={() => setWrappedOpen(true)}
              >
                <MyStackIcon
                  className="music-home-wrapped-btn__mark"
                  size={13}
                />
                {`${wrappedYear} Wrapped`}
              </button>
            ) : null}
            <AppMenu
              onImport={onImport}
              onSync={onSync}
              onChooseSource={onChooseSource}
              isAdmin={isAdmin}
              userId={userId}
              onSwitchProfile={onSwitchProfile}
              onEditProfile={onEditProfile}
              onManageCatalog={
                tab === "catalog"
                  ? () => setManageCatalogOpen(true)
                  : undefined
              }
              manageCatalogLabel="My series"
              showManageCollection={tab === "collections"}
              manageCollectionLabel="Physical"
              onCollectionImport={() =>
                physicalManageRef.current?.importExcel()
              }
              onCollectionExport={() =>
                physicalManageRef.current?.exportExcel()
              }
              menuChrome={
                portraitMenuChrome &&
                (showHomeWrapped ||
                  showModuleChrome ||
                  tab === "catalog") ? (
                  <>
                    {showHomeWrapped ? (
                      <button
                        type="button"
                        className="music-home-wrapped-btn music-home-wrapped-btn--menu"
                        title={`${wrappedYear} Wrapped`}
                        aria-label={`${wrappedYear} Wrapped`}
                        onClick={() => setWrappedOpen(true)}
                      >
                        <MyStackIcon
                          className="music-home-wrapped-btn__mark menu-item-icon"
                          size={15}
                        />
                        {`${wrappedYear} Wrapped`}
                      </button>
                    ) : null}
                    {tab === "catalog" ? (
                      <button
                        type="button"
                        onClick={() => {
                          const order: Array<
                            "franchises" | "shows" | "universes"
                          > =
                            universes.length > 0
                              ? ["franchises", "shows", "universes"]
                              : ["franchises", "shows"];
                          const current: "franchises" | "shows" | "universes" =
                            catalogScope === "universes" && universes.length > 0
                              ? "universes"
                              : catalogScope === "shows"
                                ? "shows"
                                : "franchises";
                          const i = Math.max(0, order.indexOf(current));
                          setCatalogScope(order[(i + 1) % order.length]!);
                        }}
                      >
                        {catalogScope === "franchises" ? (
                          <IconSeriesScope className="menu-item-icon" />
                        ) : catalogScope === "universes" ? (
                          <IconUniverse className="menu-item-icon" />
                        ) : (
                          <IconMediaSeries className="menu-item-icon" />
                        )}
                        {catalogScope === "franchises"
                          ? "Franchises"
                          : catalogScope === "universes"
                            ? "Universes"
                            : "Shows"}
                      </button>
                    ) : null}
                  </>
                ) : null
              }
            />
          </>
        }
      />

      {error ? <div className="error">{error}</div> : null}

      {tab === "home" ? (
        <div className="music-module__body music-module__body--home">
          <SeriesHome
            data={dashboard}
            loading={dashLoading}
            universes={universes}
            onOpenFranchise={(id) => {
              if (tryOpenMusicArtistFromFranchise(id, "home")) return;
              if (tryOpenArtworkHomeFranchise(id, "home")) return;
              directLeafFromHomeRef.current = false;
              setDirectSeriesFromHome(false);
              const card = resolveFranchiseCard(id);
              openFranchise(id, undefined, franchiseShellHint(card), "home");
            }}
            onOpenShow={(franchiseId, subseriesId) => {
              // Best Series / show leaves open in Series — never hijack to music artist.
              directLeafFromHomeRef.current = true;
              setDirectSeriesFromHome(true);
              const card = resolveFranchiseCard(franchiseId);
              openFranchise(
                franchiseId,
                subseriesId || undefined,
                franchiseShellHint(card),
                "home"
              );
            }}
            onOpenUniverse={(id) => openUniverseLanding(id, "home")}
            onGenre={(id) => {
              setTab("catalog");
              pushSeriesCatalogRoute();
              setFilterMode("genre");
              setContinentId("");
              setCountryId("");
              setStartDecade("");
              setEndDecade("");
              const numeric =
                typeof id === "number"
                  ? id
                  : typeof id === "string" && /^\d+$/.test(id)
                    ? Number(id)
                    : "";
              setSubgenreId(numeric === "" || Number.isNaN(numeric) ? "" : numeric);
            }}
            onCountry={(c) => {
              setTab("catalog");
              pushSeriesCatalogRoute();
              setFilterMode("country");
              setContinentId("");
              setSubgenreId("");
              setStartDecade("");
              setEndDecade("");
              setCountryId(c.id ?? "");
            }}
          />
        </div>
      ) : tab === "collections" ? (
        <PhysicalCollectionBrowse
          module="series"
          unitNoun="show"
          manageApiRef={physicalManageRef}
          onOpenItem={(item) => {
            const franchise =
              item.franchise ||
              (item.folder_path || "").split("/").filter(Boolean)[2];
            if (!franchise) return;
            openFranchise(
              franchise,
              item.leaf_id || undefined,
              undefined,
              "catalog"
            );
          }}
        />
      ) : (
        <SeriesBrowse
          franchises={ownedFranchises}
          universes={universes}
          catalogLetters={catalogLetters}
          orientation={cardOrientation}
          filterMode={filterMode}
          filterOptions={filterOptions}
          filterModes={seriesLeafFilterModes}
          catalogScope={catalogScope}
          search={search}
          letter={letter}
          continentId={continentId}
          countryId={countryId}
          startDecade={startDecade}
          endDecade={endDecade}
          subgenreId={subgenreId}
          publisher={publisher}
          writer={writer}
          loading={loading}
          onSearchChange={setSearch}
          onLetterChange={setLetter}
          onFilterModeChange={(m) => {
            setFilterMode(m);
            setSearch("");
            // Reset other filters; SeriesBrowse auto-selects the first subbar option.
            setLetter(m === "name" ? "A" : "");
            setContinentId("");
            setCountryId("");
            setStartDecade("");
            setEndDecade("");
            setSubgenreId("");
            setPublisher("");
            setWriter("");
          }}
          onContinentIdChange={setContinentId}
          onCountryIdChange={setCountryId}
          onStartDecadeChange={setStartDecade}
          onEndDecadeChange={setEndDecade}
          onSubgenreIdChange={setSubgenreId}
          onPublisherChange={setPublisher}
          onWriterChange={setWriter}
          onOpenUniverse={(id) => openUniverseLanding(id, "catalog")}
          onOpen={(id, nextSubseriesId, shell) => {
            if (tryOpenMusicArtistFromFranchise(id, "catalog")) return;
            if (tryOpenArtworkHomeFranchise(id, "catalog")) return;
            openFranchise(id, nextSubseriesId, shell);
          }}
        />
      )}
      {manageCatalogOpen ? (
        <ManageCatalogModal
          module="series"
          onClose={() => setManageCatalogOpen(false)}
          onChanged={() => {
            void loadCatalog();
            void prefetchSeriesDashboard({ force: true }).then(
              setDashboard,
              () => undefined
            );
          }}
        />
      ) : null}
      {wrappedOpen && wrappedYear != null ? (
        <ModuleWrapped
          module="series"
          year={wrappedYear}
          onClose={() => setWrappedOpen(false)}
          onOpenItem={(item: ModuleWrappedItem) => {
            const fid = item.franchise_id || undefined;
            if (!fid) return;
            // Episodes open their show leaf (not franchise hub). Prefer leaf_id
            // — item.id is often the episode path, not a subseries id.
            const leaf = item.leaf_id || item.group_id || undefined;
            // Same as Best Series: leaf opens skip the franchise hub on Back
            // so Wrapped (still open in state) returns on home.
            if (leaf) {
              directLeafFromHomeRef.current = true;
              setDirectSeriesFromHome(true);
            } else {
              directLeafFromHomeRef.current = false;
              setDirectSeriesFromHome(false);
            }
            openFranchise(fid, leaf, undefined, "home");
          }}
          onBrowseTop={(target: ModuleWrappedBrowseTarget) => {
            const fid = target.franchiseId || target.id;
            if (!fid) return;
            const leaf = target.groupId || undefined;
            if (leaf) {
              directLeafFromHomeRef.current = true;
              setDirectSeriesFromHome(true);
            } else {
              directLeafFromHomeRef.current = false;
              setDirectSeriesFromHome(false);
            }
            openFranchise(fid, leaf, undefined, "home");
          }}
          onOpenVibe={openWrappedVibe}
        />
      ) : null}
    </div>
  );
}
