import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchMoviesCatalog,
  fetchMoviesFilterOptions,
  resolveBooksPath,
  resolveGamesPath,
  resolveMoviesPath,
} from "../../api";
import { useMediaCollectionsChrome } from "../../useMediaCollectionsChrome";
import { filterAdultCards } from "../../adultContent";
import { getStoredProfile } from "../../auth";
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
  getFranchiseHomeReferrer,
  isArtworkHomeElsewhere,
  preferredSectionForSource,
  saveFranchiseHomeReferrer,
} from "../../franchiseHome";
import { getDirectFilmFromHome, getMediaEntrySource, getUniverseReturnTarget, setDirectFilmFromHome, setMediaEntrySource, takePendingCatalogBrowse, takePendingCollectionsTab } from "../../mediaEntry";
import { shouldReturnToPhotosExclusive } from "../../photosExclusiveReturn";
import {
  getCachedMoviesDashboard,
  prefetchMoviesDashboard,
} from "../../moviesDashboardCache";
import { prefetchFilmLeafPage } from "../../leafPageCache";
import {
  clearSeriesEntryReferrer,
  getSeriesEntryReferrer,
} from "../../seriesRoute";
import {
  catalogBackgroundIso,
  catalogBackgroundUrl,
} from "../../catalogBackdrop";
import { resolveSubgenreId, vibeBrowseName } from "../../catalogBrowse";
import {
  loadOwnershipIndex,
  markLeafCards,
  type OwnershipIndex,
} from "../../leafOwnership";
import { clearMediaTheme } from "../../mediaTheme";
import { useModuleHomeAdaptiveTheme } from "../../useModuleHomeAdaptiveTheme";
import { wrappedSeasonYear } from "../../moduleWrappedCache";
import {
  pushMoviesCatalogRoute,
  pushMoviesRootRoute,
  pushMoviesRoute,
  type MoviesOverviewTab,
  type MoviesSection,
} from "../../moviesRoute";
import {
  moduleHomePlaybackClassNames,
  PlaybackCoverAtmosphere,
  useModuleHomeBeatPulse,
} from "../../usePlaybackCoverBg";
import type {
  CardOrientation,
  ModuleWrappedItem,
  MoviesFilmCard,
  SeriesDashboard,
  SeriesFilterMode,
  SeriesFilterOptions,
  SeriesFranchiseCard,
  SeriesSection,
  Universe,
} from "../../types";
import {
  usePortraitMenuChrome,
} from "../../usePhoneLayout";
import ModuleWrappedButton from "../ModuleWrappedButton";
import AppMenu from "../AppMenu";
import ManageCatalogModal from "../ManageCatalogModal";
import CardOrientationPicker from "../CardOrientationPicker";
import CollectionLayoutPicker, {
  type CollectionLayout,
} from "../CollectionLayoutPicker";
import { CardOrientationMenu, CollectionLayoutMenu } from "../ViewModeMenu";
import { IconUniverse } from "../MenuIcons";
import ModuleHomeAudioPlayer from "../ModuleHomeAudioPlayer";
import ModuleWrapped, {
  type ModuleWrappedBrowseTarget,
} from "../ModuleWrapped";
import ModuleTopBar, { type MediaOption } from "../ModuleTopBar";
import CatalogScopeToggle from "../series/CatalogScopeToggle";
import SeriesBrowse, {
  type SeriesCatalogScope,
} from "../series/SeriesBrowse";
import SeriesSubseriesPage from "../series/SeriesSubseriesPage";
import PhysicalCollectionBrowse, {
  type PhysicalCollectionBrowseApi,
} from "../PhysicalCollectionBrowse";
import MoviesFranchisePage from "./MoviesFranchisePage";
import MoviesHome from "./MoviesHome";

type MoviesTab = "home" | "catalog" | "collections";

const MOVIES_FILTER_MODES_GROUPS: { id: SeriesFilterMode; label: string }[] = [
  { id: "name", label: "NAME" },
  { id: "continent", label: "CONTINENT" },
  { id: "country", label: "COUNTRY" },
  { id: "start", label: "START DATE" },
  { id: "end", label: "END DATE" },
  { id: "genre", label: "GENRE" },
  { id: "publisher", label: "PUBLISHER" },
  { id: "writer", label: "DIRECTOR" },
  { id: "most_played", label: "MOST PLAYED" },
];

const MOVIES_FILTER_MODES_FILMS: { id: SeriesFilterMode; label: string }[] = [
  { id: "name", label: "NAME" },
  { id: "continent", label: "CONTINENT" },
  { id: "country", label: "COUNTRY" },
  { id: "start", label: "RELEASE DATE" },
  { id: "genre", label: "GENRE" },
  { id: "publisher", label: "PUBLISHER" },
  { id: "writer", label: "DIRECTOR" },
  { id: "most_played", label: "MOST PLAYED" },
];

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
  filmId?: string;
  section?: MoviesSection;
  overviewTab?: MoviesOverviewTab;
  universeId?: number;
  onNavigate: (patch: {
    franchiseId?: string;
    filmId?: string;
    section?: MoviesSection;
    overviewTab?: MoviesOverviewTab;
    universeId?: number;
  }) => void;
  onOpenSeriesFranchise?: (
    franchiseId: string,
    subseriesId?: string,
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
  onOpenMusicRelease?: (
    bandId: number,
    releaseId: string,
    ctx?: {
      franchiseId?: string;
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
  onOpenUniversePage?: (
    universeId: number,
    from: "home" | "catalog",
    universeName?: string
  ) => void;
  onBackToPhotos?: () => void;
};

export default function MoviesModule({
  mediaOptions,
  busy,
  syncTick = 0,
  onImport,
  onSync,
  onChooseSource,
  isAdmin,
  userId,
  onSwitchProfile,
  onEditProfile,
  onSelectMedia,
  cardOrientation = "portrait",
  onSetOrientation,
  franchiseId,
  filmId,
  section = "overview",
  overviewTab = "about",
  universeId,
  onNavigate,
  onOpenSeriesFranchise,
  onOpenBooksFranchise,
  onOpenGamesFranchise,
  onOpenMusicRelease,
  onOpenArtist,
  onOpenUniversePage,
  onBackToPhotos,
}: Props) {
  const portraitMenuChrome = usePortraitMenuChrome();
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const wrappedYear = wrappedSeasonYear();
  const [homeAudioPlaying, setHomeAudioPlaying] = useState(false);
  const [homeAudioHasSrc, setHomeAudioHasSrc] = useState(false);
  const [homeAudioCover, setHomeAudioCover] = useState<string | null>(null);

  const [tab, setTab] = useState<MoviesTab>("home");
  useEffect(() => {
    if (!franchiseId && takePendingCollectionsTab("movies")) {
      setTab("collections");
    }
  }, [franchiseId, syncTick]);
  useModuleHomeBeatPulse({
    enabled:
      !franchiseId && (homeAudioHasSrc || homeAudioPlaying || tab === "home"),
    playing: homeAudioPlaying,
  });
  const showHomeWrapped = tab === "home" && wrappedYear != null;
  const [franchises, setFranchises] = useState<SeriesFranchiseCard[]>([]);
  const [catalogLetters, setCatalogLetters] = useState<string[]>([]);
  const [filmLetters, setFilmLetters] = useState<string[]>([]);
  const [films, setFilms] = useState<MoviesFilmCard[]>([]);
  const [dashLoading, setDashLoading] = useState(
    () => !getCachedMoviesDashboard()
  );
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manageCatalogOpen, setManageCatalogOpen] = useState(false);
  const [dashboard, setDashboard] = useState<
    | (SeriesDashboard & {
        franchise_count?: number;
        film_count?: number;
        top_franchises?: SeriesFranchiseCard[];
        top_films?: MoviesFilmCard[];
      })
    | null
  >(() => getCachedMoviesDashboard() as never);

  const [filterMode, setFilterMode] = useState<SeriesFilterMode>("name");
  const [filterOptions, setFilterOptions] =
    useState<SeriesFilterOptions | null>(null);
  const [catalogScope, setCatalogScope] =
    useState<SeriesCatalogScope>("shows");
  const [universes, setUniverses] = useState<Universe[]>(
    () => getCachedUniverses("movies") ?? []
  );
  const [search, setSearch] = useState("");
  const [letter, setLetter] = useState("");
  const [continentId, setContinentId] = useState<number | "">("");
  const [countryId, setCountryId] = useState<number | "">("");
  const [startDecade, setStartDecade] = useState<number | "">("");
  const [endDecade, setEndDecade] = useState<number | "">("");
  const [subgenreId, setSubgenreId] = useState<number | "">("");
  const [publisher, setPublisher] = useState("");
  const [writer, setWriter] = useState("");
  const [entrySource, setEntrySource] = useState<"home" | "catalog">("catalog");
  /** True when a film was opened directly from Home (Best Movies), not via franchise hub. */
  const directFilmFromHomeRef = useRef(false);
  const [ownership, setOwnership] = useState<OwnershipIndex | null>(null);
  const physicalManageRef = useRef<PhysicalCollectionBrowseApi | null>(null);
  const [collectionView, setCollectionView] = useState<CollectionLayout>(() => {
    try {
      const raw = localStorage.getItem(
        `mystack:movies-collection-layout:${userId ?? 0}`
      );
      if (raw === "cover" || raw === "banner" || raw === "list") return raw;
    } catch {
      /* ignore */
    }
    return "list";
  });
  const setCollectionViewPersisted = useCallback(
    (next: CollectionLayout) => {
      setCollectionView(next);
      try {
        localStorage.setItem(
          `mystack:movies-collection-layout:${userId ?? 0}`,
          next
        );
      } catch {
        /* ignore */
      }
    },
    [userId]
  );
  const mediaChrome = useMediaCollectionsChrome("movies", userId, syncTick);

  useEffect(() => {
    clearMediaTheme(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setOwnership(null);
      return;
    }
    let cancelled = false;
    const load = () => {
      void loadOwnershipIndex("movies")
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
      if (mod && mod !== "movies") return;
      load();
    };
    window.addEventListener("leaf-ownership-changed", onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("leaf-ownership-changed", onChanged);
    };
  }, [userId, syncTick]);

  // HobbyStack owns Physical media cards; Movies only surfaces what exists there.
  const showCollectionsTab =
    mediaChrome.collections.length > 0 || tab === "collections";

  const ownedFilms = useMemo(
    () => markLeafCards(films, ownership),
    [films, ownership]
  );

  const filmsLeafFilterModes = useMemo(() => {
    const modes = [...MOVIES_FILTER_MODES_FILMS];
    if ((ownership?.counts.owned ?? 0) > 0) {
      modes.push({ id: "owned", label: "OWNED" });
    }
    return modes;
  }, [ownership]);

  useEffect(() => {
    if (catalogScope !== "shows" && filterMode === "owned") {
      setFilterMode("name");
    }
  }, [catalogScope, filterMode]);

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedMoviesDashboard();
    if (cached) {
      setDashboard(cached as never);
      setDashLoading(false);
    } else {
      setDashLoading(true);
    }
    void (async () => {
      try {
        const [dash, uni] = await Promise.all([
          prefetchMoviesDashboard({ force: syncTick > 0 }),
          prefetchUniverses("movies"),
        ]);
        if (cancelled) return;
        setDashboard(dash as never);
        setUniverses(uni);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setDashLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [syncTick]);

  useEffect(
    () =>
      subscribeUniversesChanged(() => {
        void prefetchUniverses("movies", { force: true }).then(setUniverses);
      }),
    []
  );

  const catalogLoadSeq = useRef(0);
  const loadCatalog = useCallback(() => {
    const seq = ++catalogLoadSeq.current;
    setCatalogLoading(true);
    const letterScoped = filterMode === "name" && Boolean(letter);
    void fetchMoviesCatalog(letterScoped ? { letter } : undefined)
      .then((res) => {
        if (seq !== catalogLoadSeq.current) return;
        setFranchises(res.franchises || []);
        setFilms(res.films || []);
        if (res.letters?.length) setCatalogLetters(res.letters);
        if (res.films_letters?.length) {
          setFilmLetters(res.films_letters);
        } else if (!letterScoped && (res.films || []).length) {
          // Fallback: derive title letters from the flat film list.
          const set = new Set<string>();
          for (const f of res.films || []) {
            const ch = (f.title || "").trim().charAt(0).toUpperCase();
            set.add(ch && ch >= "A" && ch <= "Z" ? ch : "#");
          }
          setFilmLetters(
            [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter((c) => set.has(c)).concat(
              set.has("#") ? ["#"] : []
            )
          );
        }
      })
      .catch((e) => {
        if (seq !== catalogLoadSeq.current) return;
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (seq === catalogLoadSeq.current) setCatalogLoading(false);
      });
    void fetchMoviesFilterOptions()
      .then(setFilterOptions)
      .catch(() => setFilterOptions(null));
  }, [filterMode, letter]);

  useEffect(() => {
    // Catalog is heavy — only load when browsing catalog or a franchise.
    if (tab === "catalog" || franchiseId) loadCatalog();
  }, [tab, franchiseId, loadCatalog, syncTick]);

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
    if (universeId != null) {
      setEntrySource(getMediaEntrySource());
    }
  }, [universeId]);

  useEffect(() => {
    const pending = takePendingCatalogBrowse("movies");
    if (!pending) return;
    clearMediaTheme(userId);
    setEntrySource("catalog");
    setTab("catalog");
    // Directors apply to individual films.
    if (pending.mode === "writer" || pending.mode === "publisher") {
      setCatalogScope("shows");
    }
    pushMoviesCatalogRoute();
    onNavigate({
      franchiseId: undefined,
      filmId: undefined,
      section: undefined,
      overviewTab: undefined,
      universeId: undefined,
    });
    setFilterMode(pending.mode);
    setSearch("");
    setLetter(
      pending.letter ||
        (pending.mode === "name" ? "A" : "")
    );
    setContinentId("");
    if (pending.countryId != null) setCountryId(pending.countryId);
    else setCountryId("");
    setStartDecade("");
    setEndDecade("");
    if (pending.subgenreId != null) setSubgenreId(pending.subgenreId);
    else setSubgenreId("");
    setPublisher(pending.publisher ?? "");
    setWriter(pending.writer ?? "");
    loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot pending browse
  }, []);

  useEffect(() => {
    if (catalogScope === "shows" && filterMode === "end") {
      setFilterMode("start");
      setEndDecade("");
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

  useModuleHomeAdaptiveTheme(
    !franchiseId ? homeAudioCover || backgroundUrl : null,
    userId
  );

  const browseFranchises = useMemo((): SeriesFranchiseCard[] => {
    const nsfwUnlocked = Boolean(getStoredProfile()?.nsfw_unlocked);
    if (catalogScope === "franchises") {
      return filterAdultCards(
        franchises.filter(
          (f) =>
            !(f as SeriesFranchiseCard & { is_standalone?: boolean }).is_standalone
        ),
        nsfwUnlocked
      ).map((f) => {
        const workFilms = filterAdultCards(
          (
            (f as SeriesFranchiseCard & { films?: MoviesFilmCard[] }).films ||
            films.filter((film) => film.work_id === f.id)
          ).map((film) => ({
            ...film,
            genre_names:
              (film as MoviesFilmCard & { genre_names?: string[] }).genre_names ??
              [],
            parent_genre_names:
              (film as MoviesFilmCard & { parent_genre_names?: string[] })
                .parent_genre_names ?? [],
          })),
          nsfwUnlocked
        );
        return {
          ...f,
          subseries: workFilms.map((film) => ({
            id: film.id,
            title: film.title,
            date_iso: film.date_iso,
            display_date: film.display_date ?? null,
            folder_path: film.folder_path,
            cover_url: film.cover_url,
            logo_url: film.logo_url ?? null,
            icon_url: film.icon_url ?? null,
            badge_url: film.badge_url ?? null,
            season_count: film.version_count ?? 1,
          })),
          subseries_count: workFilms.length,
          season_count: workFilms.length || f.season_count || 0,
        };
      });
    }
    if (catalogScope === "universes") {
      // Work-level cards so universe member slugs resolve continent/date filters.
      return franchises.map((f) => {
        const workFilms = films.filter((film) => film.work_id === f.id);
        const enrichedFilms = workFilms as (MoviesFilmCard & {
          country_iso?: string | null;
          country_id?: number | null;
          continent_id?: number | null;
        })[];
        const first = enrichedFilms[0];
        return {
          ...f,
          country_iso: f.country_iso ?? first?.country_iso ?? null,
          country_id: f.country_id ?? first?.country_id ?? null,
          continent_id: f.continent_id ?? first?.continent_id ?? null,
          subseries: workFilms.map((film) => ({
            id: film.id,
            title: film.title,
            date_iso: film.date_iso,
            display_date: film.display_date ?? null,
            folder_path: film.folder_path,
            cover_url: film.cover_url,
            season_count: 1,
          })),
          subseries_count: workFilms.length,
          season_count: workFilms.length || 1,
        } as SeriesFranchiseCard;
      });
    }
    return filterAdultCards(
      ownedFilms.map((film) => {
        const enriched = film as MoviesFilmCard & {
          country_iso?: string | null;
          country_id?: number | null;
          continent_id?: number | null;
          genre_ids?: (number | string)[];
          genre_names?: string[];
          parent_genre_names?: string[];
          publishers?: string[];
          writers?: string[];
          open_url?: string | null;
          open_label?: string | null;
          open_mode?: "tab" | "local" | null;
          owned?: boolean;
          signed?: boolean;
        };
        const titleLetter = (() => {
          const ch = (film.title || "").trim().charAt(0).toUpperCase();
          return ch && ch >= "A" && ch <= "Z" ? ch : "#";
        })();
        const openUrl = enriched.open_url ?? null;
        const openMode =
          enriched.open_mode || (openUrl ? ("local" as const) : null);
        const openLabel = openUrl
          ? enriched.open_label || "Play video"
          : enriched.open_label || null;
        return {
          id: film.id,
          name: film.title,
          letter: titleLetter,
          slug: film.work_id || film.id,
          folder_path: film.folder_path,
          cover_url: film.cover_url,
          logo_url: film.logo_url ?? null,
          icon_url: film.icon_url ?? null,
          badge_url: film.badge_url ?? null,
          country_iso: enriched.country_iso ?? null,
          country_id: enriched.country_id ?? null,
          continent_id: enriched.continent_id ?? null,
          genre_ids: enriched.genre_ids ?? [],
          genre_names: enriched.genre_names ?? [],
          parent_genre_names: enriched.parent_genre_names ?? [],
          publishers: enriched.publishers ?? [],
          writers: enriched.writers ?? [],
          open_url: openUrl,
          open_mode: openMode,
          open_label: openLabel,
          owned: Boolean(enriched.owned),
          signed: Boolean(enriched.signed),
          subseries: [
            {
              id: film.id,
              title: film.title,
              date_iso: film.date_iso,
              display_date: film.display_date ?? null,
              folder_path: film.folder_path,
              cover_url: film.cover_url,
              season_count: 1,
              open_url: openUrl,
              open_mode: openMode,
              open_label: openLabel,
              owned: Boolean(enriched.owned),
              signed: Boolean(enriched.signed),
            },
          ],
          season_count: 1,
          subseries_count: 1,
        } as SeriesFranchiseCard;
      }),
      nsfwUnlocked
    );
  }, [catalogScope, franchises, ownedFilms]);

  const openWork = (
    workId: string,
    _sub?: string,
    shell?: { name: string; cover_url: string | null },
    from: "home" | "catalog" = "catalog"
  ) => {
    setMediaEntrySource(from);
    setEntrySource(from);
    directFilmFromHomeRef.current = false;
    setDirectFilmFromHome(false);
    const card = (
      franchises.find((f) => f.id === workId) ||
      dashboard?.top_franchises?.find((f) => f.id === workId)
    ) as
      | (SeriesFranchiseCard & {
          is_standalone?: boolean;
          primary_film_id?: string | null;
        })
      | undefined;
    if (card && isArtworkHomeElsewhere(card, "movies")) {
      const home = artworkHomeModule(card)!;
      saveFranchiseHomeReferrer({
        source: "movies",
        home,
        fromTab: from,
        catalogLetter: from === "catalog" ? letter || "A" : undefined,
        franchiseId: workId,
        franchiseName: card.name,
        preferredSection: preferredSectionForSource("movies"),
        backLabel: "MOVIES",
      });
      if (home === "series") {
        onOpenSeriesFranchise?.(workId);
        return;
      }
      if (home === "books") {
        onOpenBooksFranchise?.(workId);
        return;
      }
    }
    if (card?.is_standalone && card.primary_film_id) {
      const primaryFilm = films.find((f) => f.id === card.primary_film_id);
      pushMoviesRoute({
        franchiseId: workId,
        franchiseName: card.name,
        filmId: card.primary_film_id,
        filmTitle: primaryFilm?.title,
        section: "overview",
        overviewTab: "about",
      });
      onNavigate({
        franchiseId: workId,
        filmId: card.primary_film_id,
        section: "overview",
        overviewTab: "about",
        universeId: undefined,
      });
      return;
    }
    pushMoviesRoute({
      franchiseId: workId,
      franchiseName: card?.name,
      section: "overview",
      overviewTab: "about",
    });
    onNavigate({
      franchiseId: workId,
      filmId: undefined,
      section: "overview",
      overviewTab: "about",
      universeId: undefined,
    });
    void shell;
  };

  const openFilm = (
    nextFilmId: string,
    workId?: string | null,
    from: "home" | "catalog" = "catalog",
    directFromHome = false,
    filmTitle?: string | null
  ) => {
    setMediaEntrySource(from);
    setEntrySource(from);
    directFilmFromHomeRef.current = Boolean(directFromHome);
    setDirectFilmFromHome(Boolean(directFromHome));
    const film = films.find((f) => f.id === nextFilmId);
    const dashFilm = dashboard?.top_series?.find((s) => s.id === nextFilmId);
    const wid = workId || film?.work_id;
    if (!wid) return;
    const title =
      filmTitle?.trim() ||
      film?.title?.trim() ||
      dashFilm?.name?.trim() ||
      undefined;
    const workName =
      film?.work_name ||
      franchises.find((f) => f.id === wid)?.name ||
      dashboard?.top_franchises?.find((f) => f.id === wid)?.name ||
      undefined;
    pushMoviesRoute({
      franchiseId: wid,
      franchiseName: workName,
      filmId: nextFilmId,
      filmTitle: title,
      section: "overview",
      overviewTab: "about",
    });
    onNavigate({
      franchiseId: wid,
      filmId: nextFilmId,
      section: "overview",
      overviewTab: "about",
      universeId: undefined,
    });
    void prefetchFilmLeafPage(wid, nextFilmId, {
      orientation: cardOrientation,
    });
  };

  const browseCatalog = (target: {
    mode: SeriesFilterMode;
    countryId?: number;
    subgenreId?: number;
    genreName?: string;
    publisher?: string;
    writer?: string;
  }) => {
    clearMediaTheme(userId);
    setEntrySource("catalog");
    setTab("catalog");
    if (target.mode === "writer" || target.mode === "publisher") {
      setCatalogScope("shows");
    }
    pushMoviesCatalogRoute();
    onNavigate({
      franchiseId: undefined,
      filmId: undefined,
      section: undefined,
      overviewTab: undefined,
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
          const opts = await fetchMoviesFilterOptions().catch(() => null);
          if (opts) setFilterOptions(opts);
          setSubgenreId(resolveSubgenreId(opts, target.genreName));
        })();
      }
    }
    setSubgenreId(nextSubgenre);
    setPublisher(target.publisher ?? "");
    setWriter(target.writer ?? "");
    loadCatalog();
  };

  const openWrappedVibe = (item: ModuleWrappedItem) => {
    browseCatalog({
      mode: "genre",
      genreName: vibeBrowseName(item),
    });
  };

  const backToMoviesHome = () => {
    clearMediaTheme(userId);
    pushMoviesRootRoute();
    onNavigate({
      franchiseId: undefined,
      filmId: undefined,
      section: undefined,
      overviewTab: undefined,
      universeId: undefined,
    });
    setTab("home");
  };

  const backToMoviesCatalog = () => {
    clearMediaTheme(userId);
    pushMoviesCatalogRoute();
    onNavigate({
      franchiseId: undefined,
      filmId: undefined,
      section: undefined,
      overviewTab: undefined,
      universeId: undefined,
    });
    setTab("catalog");
  };

  if (franchiseId && filmId) {
    const workName =
      franchises.find((f) => f.id === franchiseId)?.name ||
      films.find((f) => f.id === filmId)?.work_name ||
      undefined;
    const workCard = franchises.find((f) => f.id === franchiseId);
    return (
      <SeriesSubseriesPage
        variant="film"
        franchiseId={franchiseId}
        franchiseName={workName}
        franchiseLogoUrl={workCard?.logo_url}
        franchiseIconUrl={workCard?.icon_url}
        subseriesId={filmId}
        section={section as SeriesSection}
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
          const film = films.find(
            (f) => (f.title || "").trim().toLowerCase() === title
          );
          if (film) {
            openFilm(film.id, film.work_id);
            return true;
          }
          const work = franchises.find(
            (f) => (f.name || "").trim().toLowerCase() === title
          );
          if (work) {
            openWork(work.id);
            return true;
          }
          return false;
        }}
        onImport={onImport}
        onSync={onSync}
        onChooseSource={onChooseSource}
        onSwitchProfile={onSwitchProfile}
        onEditProfile={onEditProfile}
        onOpenArtist={
          onOpenArtist
            ? (bandId) => {
                saveArtistEntryReferrer({
                  source: "movies",
                  section: defaultSectionForSource("movies"),
                  fromTab: entrySource,
                  franchiseId,
                  filmId,
                  franchiseName: workName,
                  backLabel: (workName || "MOVIES").toLocaleUpperCase(),
                });
                onOpenArtist(bandId);
              }
            : undefined
        }
        onBack={() => {
          if (shouldReturnToPhotosExclusive() && onBackToPhotos) {
            onBackToPhotos();
            return;
          }
          const ref = getSeriesEntryReferrer();
          if (ref?.kind === "music" && ref.bandId != null && onOpenArtist) {
            clearSeriesEntryReferrer();
            onOpenArtist(
              ref.bandId,
              (ref.artistSection as import("../../types").ArtistSection) ||
                "video"
            );
            return;
          }
          if (ref?.kind === "books" && ref.franchiseId && onOpenBooksFranchise) {
            clearSeriesEntryReferrer();
            onOpenBooksFranchise(
              ref.franchiseId,
              ref.bookId,
              ref.section || "movies",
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
          // Standalones have no franchise hub to return to.
          // Direct Best Movies opens return Home; franchise→film returns to hub.
          const fromHome =
            directFilmFromHomeRef.current || getDirectFilmFromHome();
          if (fromHome) {
            directFilmFromHomeRef.current = false;
            setDirectFilmFromHome(false);
            if (from === "home") backToMoviesHome();
            else backToMoviesCatalog();
            return;
          }
          const work = franchises.find((f) => f.id === franchiseId) as
            | (SeriesFranchiseCard & { is_standalone?: boolean })
            | undefined;
          const filmCount = films.filter((f) => f.work_id === franchiseId).length;
          const isStandalone =
            Boolean(work?.is_standalone) ||
            (filmCount > 0 && filmCount <= 1);
          // Catalog entry always returns to catalog (not the franchise hub).
          if (from === "catalog" || isStandalone) {
            if (from === "home") backToMoviesHome();
            else backToMoviesCatalog();
            return;
          }
          onNavigate({
            franchiseId,
            filmId: undefined,
            section: "movies",
          });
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
                const from = getMediaEntrySource() || entrySource;
                if (from === "catalog") return "CATALOG";
                if (directFilmFromHomeRef.current || getDirectFilmFromHome()) {
                  return from === "home" ? "HOME" : "CATALOG";
                }
                const standalone =
                  Boolean(
                    (franchises.find((f) => f.id === franchiseId) as
                      | { is_standalone?: boolean }
                      | undefined)?.is_standalone
                  ) ||
                  (films.filter((f) => f.work_id === franchiseId).length > 0 &&
                    films.filter((f) => f.work_id === franchiseId).length <= 1);
                return standalone
                  ? from === "home"
                    ? "HOME"
                    : "CATALOG"
                  : undefined;
              })()
        }
        onBrowseCatalog={browseCatalog}
        onOpenMusicRelease={onOpenMusicRelease}
        onOpenSeriesFranchise={onOpenSeriesFranchise}
        onOpenFilm={(id) => {
          directFilmFromHomeRef.current = false;
          setDirectFilmFromHome(false);
          const film = films.find((f) => f.id === id);
          pushMoviesRoute({
            franchiseId,
            franchiseName:
              film?.work_name ||
              franchises.find((f) => f.id === franchiseId)?.name,
            filmId: id,
            filmTitle: film?.title,
            section: "overview",
            overviewTab: "about",
            universeId,
          });
          onNavigate({
            franchiseId,
            filmId: id,
            section: "overview",
            overviewTab: "about",
            universeId,
          });
        }}
        onOpenUniverseLeaf={(leaf) => {
          if (leaf.module === "series") {
            onOpenSeriesFranchise?.(
              leaf.franchiseId,
              leaf.leafId === leaf.franchiseId ? undefined : leaf.leafId,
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
          pushMoviesRoute({
            franchiseId: leaf.franchiseId,
            filmId: leaf.leafId,
            filmTitle: leaf.title,
            section: "overview",
            overviewTab: "about",
            universeId,
          });
          onNavigate({
            franchiseId: leaf.franchiseId,
            filmId: leaf.leafId,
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
        onOpenMoviesPath={(path) => {
          void resolveMoviesPath(path)
            .then((hit) => {
              pushMoviesRoute({
                franchiseId: hit.work_id,
                filmId: hit.film_id ?? undefined,
                section: "overview",
                overviewTab: "about",
                universeId,
              });
              onNavigate({
                franchiseId: hit.work_id,
                filmId: hit.film_id ?? undefined,
                section: "overview",
                overviewTab: "about",
                universeId,
              });
            })
            .catch(() => {});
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
        onNavigate={(patch) => {
          const nextFilmId =
            "subseriesId" in patch ? patch.subseriesId : filmId;
          const rawSection = (patch.section || section) as string;
          const nextSection: MoviesSection =
            rawSection === "episodes"
              ? "overview"
              : (rawSection as MoviesSection);
          const nextFranchise =
            "franchiseId" in patch && patch.franchiseId
              ? patch.franchiseId
              : franchiseId;
          const nextUniverseId =
            "universeId" in patch ? patch.universeId : universeId;
          const nextOverviewTab =
            "overviewTab" in patch && patch.overviewTab != null
              ? patch.overviewTab
              : nextUniverseId != null && !nextFilmId
                ? "related"
                : !patch.section || patch.section === "overview"
                  ? "about"
                  : overviewTab;
          pushMoviesRoute({
            franchiseId: nextFranchise,
            filmId: nextFilmId,
            section: nextSection,
            overviewTab: nextOverviewTab,
            universeId: nextUniverseId,
          });
          onNavigate({
            franchiseId: nextFranchise,
            filmId: nextFilmId,
            section: nextSection,
            overviewTab: nextOverviewTab,
            universeId: nextUniverseId,
          });
        }}
      />
    );
  }

  if (franchiseId) {
    return (
      <MoviesFranchisePage
        workId={franchiseId}
        section={section}
        overviewTab={overviewTab}
        universeId={universeId}
        isAdmin={isAdmin}
        userId={userId}
        cardOrientation={cardOrientation}
        onSetOrientation={onSetOrientation}
        onBack={() => {
          if (shouldReturnToPhotosExclusive() && onBackToPhotos) {
            onBackToPhotos();
            return;
          }
          const ref = getSeriesEntryReferrer();
          if (ref?.kind === "books" && ref.franchiseId && onOpenBooksFranchise) {
            clearSeriesEntryReferrer();
            onOpenBooksFranchise(
              ref.franchiseId,
              ref.bookId,
              ref.section || "movies",
              ref.universeId
            );
            return;
          }
          const from = getMediaEntrySource() || entrySource;
          if (entrySource !== from) setEntrySource(from);
          if (universeId != null) {
            onOpenUniversePage?.(
              universeId,
              from,
              getUniverseReturnTarget().universeName
            );
            return;
          }
          if (from === "home") backToMoviesHome();
          else backToMoviesCatalog();
        }}
        backLabel={
          universeId != null
            ? getUniverseReturnTarget().universeName || "UNIVERSE"
            : shouldReturnToPhotosExclusive()
              ? "EXCLUSIVE"
              : (() => {
                const homeRef = getFranchiseHomeReferrer();
                if (
                  homeRef?.backLabel &&
                  homeRef.source !== "movies" &&
                  (!homeRef.franchiseId ||
                    homeRef.franchiseId === franchiseId)
                ) {
                  return homeRef.backLabel;
                }
                const ref = getSeriesEntryReferrer();
                if (ref?.kind === "books" && (ref.title || ref.franchiseId)) {
                  return (ref.title || "BOOKS").toLocaleUpperCase();
                }
                return (getMediaEntrySource() || entrySource) === "home"
                  ? "HOME"
                  : "CATALOG";
              })()
        }
        onNavigate={(patch) => {
          const next: {
            franchiseId?: string;
            filmId?: string;
            section?: typeof section;
            overviewTab?: typeof overviewTab;
            universeId?: number;
          } = {
            section: patch.section ?? section,
            overviewTab: patch.overviewTab ?? overviewTab,
          };
          // Preserve franchise context unless the patch explicitly changes it.
          if ("franchiseId" in patch) next.franchiseId = patch.franchiseId;
          else next.franchiseId = franchiseId;
          if ("filmId" in patch) next.filmId = patch.filmId;
          if ("universeId" in patch) next.universeId = patch.universeId;
          else next.universeId = universeId;
          onNavigate(next);
        }}
        onOpenSeriesFranchise={onOpenSeriesFranchise}
        onOpenMusicRelease={onOpenMusicRelease}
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
        onBrowseCatalog={browseCatalog}
        onImport={onImport}
        onSync={onSync}
        onChooseSource={onChooseSource}
        onSwitchProfile={onSwitchProfile}
        onEditProfile={onEditProfile}
      />
    );
  }

  const showHomePlaybackBg = Boolean(homeAudioPlaying && homeAudioCover);
  const openMusicRelease = (bandId: number, releaseId: string) => {
    if (!onOpenMusicRelease) return;
    onOpenMusicRelease(bandId, releaseId, {
      franchiseId: franchiseId || undefined,
      fromTab: !franchiseId ? tab : undefined,
      catalogLetter:
        !franchiseId && tab === "catalog" ? letter || "A" : undefined,
    });
  };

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
        media={
          mediaOptions.find((m) => m.kind === "movies") ?? {
            id: 300,
            kind: "movies",
            label: "Movies",
          }
        }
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
                    pushMoviesRootRoute();
                  },
                },
                {
                  id: "catalog",
                  label: "MOVIES",
                  active: tab === "catalog",
                  onClick: () => {
                    setTab("catalog");
                    pushMoviesCatalogRoute();
                    loadCatalog();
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
                itemsLabel="FILMS"
                hasUniverses={universes.length > 0}
              />
            ) : null}
            {tab === "catalog" && !portraitMenuChrome && onSetOrientation ? (
              <CardOrientationPicker
                value={cardOrientation}
                onChange={onSetOrientation}
                includeBadge
              />
            ) : null}
            {tab === "collections" && !portraitMenuChrome ? (
              <CollectionLayoutPicker
                value={collectionView}
                onChange={setCollectionViewPersisted}
              />
            ) : null}
            <ModuleHomeAudioPlayer
              module="movies"
              userId={userId}
              hideToggle={portraitMenuChrome}
              onPlayingChange={setHomeAudioPlaying}
              onCoverChange={setHomeAudioCover}
              onHasSrcChange={setHomeAudioHasSrc}
              onOpenMusicRelease={openMusicRelease}
              onOpenMusicArtist={
                onOpenArtist
                  ? (bandId) => {
                      saveArtistEntryReferrer({
                        source: "movies",
                        section: defaultSectionForSource("movies"),
                        fromTab: tab,
                        catalogLetter:
                          tab === "catalog" ? letter || "A" : undefined,
                        backLabel: "MOVIES",
                      });
                      onOpenArtist(bandId, "overview");
                    }
                  : undefined
              }
              onOpenSourceLeaf={(src) => {
                setMediaEntrySource("home");
                setDirectFilmFromHome(true);
                onNavigate({
                  franchiseId: src.franchiseId,
                  filmId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
              }}
            />
            {showHomeWrapped && !portraitMenuChrome ? (
              <ModuleWrappedButton
                year={wrappedYear!}
                onClick={() => setWrappedOpen(true)}
              />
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
              manageCatalogLabel="My movies"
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
                (showHomeWrapped || tab === "catalog" || tab === "collections") ? (
                  <>
                    {showHomeWrapped ? (
                      <ModuleWrappedButton
                        year={wrappedYear!}
                        variant="menu"
                        onClick={() => setWrappedOpen(true)}
                      />
                    ) : null}
                    {tab === "collections" ? (
                      <CollectionLayoutMenu
                        value={collectionView}
                        onChange={setCollectionViewPersisted}
                      />
                    ) : null}
                    {tab === "catalog" && onSetOrientation ? (
                      <CardOrientationMenu
                        value={cardOrientation}
                        onChange={onSetOrientation}
                        includeBadge
                      />
                    ) : null}
                    {tab === "catalog" ? (
                      <button
                        type="button"
                        onClick={() => {
                          const order: SeriesCatalogScope[] =
                            universes.length > 0
                              ? ["franchises", "shows", "universes"]
                              : ["franchises", "shows"];
                          const current =
                            catalogScope === "universes" &&
                            universes.length === 0
                              ? "franchises"
                              : catalogScope;
                          const i = Math.max(0, order.indexOf(current));
                          setCatalogScope(order[(i + 1) % order.length]!);
                        }}
                      >
                        {catalogScope === "universes" ? (
                          <IconUniverse className="menu-item-icon" />
                        ) : null}
                        {catalogScope === "franchises"
                          ? "Groups"
                          : catalogScope === "universes"
                            ? "Universes"
                            : "Films"}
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
          <MoviesHome
            data={dashboard}
            loading={dashLoading}
            universes={universes}
            onFranchise={(workId) => {
              if (!franchises.length) loadCatalog();
              const card =
                franchises.find((f) => f.id === workId) ||
                dashboard?.top_franchises?.find((f) => f.id === workId);
              if (
                card?.is_music_franchise &&
                card.music_band_id != null &&
                onOpenArtist
              ) {
                const mediaSection = defaultSectionForSource("movies");
                saveArtistEntryReferrer({
                  source: "movies",
                  section: mediaSection,
                  fromTab: "home",
                  // No franchiseId — Back must return to Movies home, not a hub.
                  franchiseName: card.name,
                  backLabel: "MOVIES",
                });
                onOpenArtist(card.music_band_id, "overview");
                return;
              }
              if (card && isArtworkHomeElsewhere(card, "movies")) {
                const home = artworkHomeModule(card)!;
                saveFranchiseHomeReferrer({
                  source: "movies",
                  home,
                  fromTab: "home",
                  franchiseId: workId,
                  franchiseName: card.name,
                  preferredSection: preferredSectionForSource("movies"),
                  backLabel: "MOVIES",
                });
                if (home === "series") {
                  onOpenSeriesFranchise?.(workId);
                  return;
                }
                if (home === "books") {
                  onOpenBooksFranchise?.(workId);
                  return;
                }
              }
              openWork(workId, undefined, undefined, "home");
            }}
            onFilm={(id, workId, title) => {
              if (!films.length) loadCatalog();
              openFilm(id, workId, "home", true, title);
            }}
            onOpenUniverse={(id) => openUniverseLanding(id, "home")}
            onGenre={(id) => {
              setTab("catalog");
              pushMoviesCatalogRoute();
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
              loadCatalog();
            }}
            onCountry={(c) => {
              setTab("catalog");
              pushMoviesCatalogRoute();
              setFilterMode("country");
              setContinentId("");
              setSubgenreId("");
              setStartDecade("");
              setEndDecade("");
              setCountryId(c.id ?? "");
              loadCatalog();
            }}
          />
        </div>
      ) : tab === "collections" ? (
        <PhysicalCollectionBrowse
          module="movies"
          unitNoun="film"
          isAdmin={isAdmin}
          view={collectionView}
          onViewChange={setCollectionViewPersisted}
          manageApiRef={physicalManageRef}
          onOpenItem={(item) => {
            const path = item.folder_path;
            if (!path) return;
            void resolveMoviesPath(path)
              .then((hit) => {
                if (hit.film_id) {
                  openFilm(
                    hit.film_id,
                    hit.work_id,
                    "catalog",
                    false,
                    hit.film_title || item.title || undefined
                  );
                } else if (hit.work_id) {
                  openWork(hit.work_id, undefined, undefined, "catalog");
                }
              })
              .catch(() => undefined);
          }}
          onOpenFranchise={(item) => {
            if (item.franchise_id) {
              openWork(item.franchise_id, undefined, undefined, "catalog");
              return;
            }
            const path = item.folder_path;
            if (!path) return;
            void resolveMoviesPath(path)
              .then((hit) => {
                if (hit.work_id) {
                  openWork(hit.work_id, undefined, undefined, "catalog");
                }
              })
              .catch(() => undefined);
          }}
        />
      ) : (
        <SeriesBrowse
          franchises={browseFranchises}
          universes={universes}
          catalogLetters={
            catalogScope === "shows" && filmLetters.length
              ? filmLetters
              : catalogLetters
          }
          orientation={cardOrientation}
          filterMode={filterMode}
          filterOptions={filterOptions}
          catalogScope={catalogScope}
          filterModes={
            catalogScope === "franchises"
              ? MOVIES_FILTER_MODES_GROUPS
              : filmsLeafFilterModes
          }
          search={search}
          letter={letter}
          continentId={continentId}
          countryId={countryId}
          startDecade={startDecade}
          endDecade={endDecade}
          subgenreId={subgenreId}
          publisher={publisher}
          writer={writer}
          unitNoun="film"
          loading={catalogLoading}
          onSearchChange={setSearch}
          onLetterChange={setLetter}
          onFilterModeChange={(m) => {
            setFilterMode(m);
            setSearch("");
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
          onOpen={(id, _sub, shell) => {
            if (catalogScope === "shows") {
              const film = films.find(
                (f) => f.id === id || f.work_id === id || f.title === shell?.name
              );
              if (film?.work_id) {
                openFilm(film.id, film.work_id, "catalog", false, film.title);
                return;
              }
            }
            const card = franchises.find((f) => f.id === id);
            if (
              card?.is_music_franchise &&
              card.music_band_id != null &&
              onOpenArtist
            ) {
              const mediaSection = defaultSectionForSource("movies");
              saveArtistEntryReferrer({
                source: "movies",
                section: mediaSection,
                fromTab: "catalog",
                catalogLetter: letter || "A",
                // No franchiseId — Back restores Movies catalog, not a hub.
                franchiseName: card.name,
                backLabel: "MOVIES",
              });
              onOpenArtist(card.music_band_id, "overview");
              return;
            }
            if (card && isArtworkHomeElsewhere(card, "movies")) {
              const home = artworkHomeModule(card)!;
              saveFranchiseHomeReferrer({
                source: "movies",
                home,
                fromTab: "catalog",
                catalogLetter: letter || "A",
                franchiseId: id,
                franchiseName: card.name,
                preferredSection: preferredSectionForSource("movies"),
                backLabel: "MOVIES",
              });
              if (home === "series") {
                onOpenSeriesFranchise?.(id);
                return;
              }
              if (home === "books") {
                onOpenBooksFranchise?.(id);
                return;
              }
            }
            openWork(id, undefined, shell, "catalog");
          }}
        />
      )}
      {manageCatalogOpen ? (
        <ManageCatalogModal
          module="movies"
          onClose={() => setManageCatalogOpen(false)}
          onChanged={() => {
            loadCatalog();
            void prefetchMoviesDashboard({ force: true }).then(
              (next) => setDashboard(next as never),
              () => undefined
            );
          }}
        />
      ) : null}
      {wrappedOpen && wrappedYear != null ? (
        <ModuleWrapped
          module="movies"
          year={wrappedYear}
          onClose={() => setWrappedOpen(false)}
          onOpenItem={(item: ModuleWrappedItem) => {
            const fid = item.franchise_id;
            const leafId = item.leaf_id || item.id;
            if (fid && leafId)
              openFilm(leafId, fid, "home", true, item.title);
            else if (fid) openWork(fid, undefined, undefined, "home");
          }}
          onBrowseTop={(target: ModuleWrappedBrowseTarget) => {
            const fid = target.franchiseId || target.id;
            if (!fid) return;
            if (target.groupId)
              openFilm(target.groupId, fid, "home", true, target.title);
            else openWork(fid, undefined, undefined, "home");
          }}
          onOpenVibe={openWrappedVibe}
        />
      ) : null}
    </div>
  );
}
