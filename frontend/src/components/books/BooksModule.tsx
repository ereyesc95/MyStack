import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchBooksCatalog,
  fetchBooksFilterOptions,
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
  isArtworkHomeElsewhere,
  preferredSectionForSource,
  saveFranchiseHomeReferrer,
} from "../../franchiseHome";
import { getDirectBookFromHome, getMediaEntrySource, getUniverseReturnTarget, setDirectBookFromHome, setMediaEntrySource, takePendingCatalogBrowse, takePendingCollectionsTab } from "../../mediaEntry";
import { shouldReturnToPhotosExclusive } from "../../photosExclusiveReturn";
import {
  getCachedBooksDashboard,
  prefetchBooksDashboard,
} from "../../booksDashboardCache";
import { prefetchFilmLeafPage } from "../../leafPageCache";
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
import { getRecentBookIds } from "../../booksRecent";
import { clearMediaTheme } from "../../mediaTheme";
import { useModuleHomeAdaptiveTheme } from "../../useModuleHomeAdaptiveTheme";
import { wrappedSeasonYear } from "../../moduleWrappedCache";
import {
  pushBooksCatalogRoute,
  pushBooksRootRoute,
  pushBooksRoute,
  type BooksOverviewTab,
  type BooksSection,
} from "../../booksRoute";
import {
  moduleHomePlaybackClassNames,
  PlaybackCoverAtmosphere,
  useModuleHomeBeatPulse,
} from "../../usePlaybackCoverBg";
import type {
  CardOrientation,
  ModuleWrappedItem,
  MoviesFilmCard as BooksBookCard,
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
import { CardOrientationMenu } from "../ViewModeMenu";
import {
  IconMediaBooks,
  IconSeriesScope,
  IconUniverse,
} from "../MenuIcons";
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
import BooksFranchisePage from "./BooksFranchisePage";
import BooksHome from "./BooksHome";

type BooksTab = "home" | "catalog" | "collections";

const BOOKS_FILTER_MODES_GROUPS: { id: SeriesFilterMode; label: string }[] = [
  { id: "name", label: "NAME" },
  { id: "continent", label: "CONTINENT" },
  { id: "country", label: "COUNTRY" },
  { id: "start", label: "START DATE" },
  { id: "end", label: "END DATE" },
  { id: "genre", label: "GENRE" },
  { id: "publisher", label: "PUBLISHER" },
  { id: "writer", label: "AUTHOR" },
  { id: "most_played", label: "MOST PLAYED" },
];

const BOOKS_FILTER_MODES_BOOKS: { id: SeriesFilterMode; label: string }[] = [
  { id: "name", label: "NAME" },
  { id: "continent", label: "CONTINENT" },
  { id: "country", label: "COUNTRY" },
  { id: "start", label: "RELEASE DATE" },
  { id: "genre", label: "GENRE" },
  { id: "publisher", label: "PUBLISHER" },
  { id: "writer", label: "AUTHOR" },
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
  bookId?: string;
  section?: BooksSection;
  overviewTab?: BooksOverviewTab;
  universeId?: number;
  onNavigate: (patch: {
    franchiseId?: string;
    bookId?: string;
    section?: BooksSection;
    overviewTab?: BooksOverviewTab;
    universeId?: number;
  }) => void;
  onOpenSeriesFranchise?: (
    franchiseId: string,
    subseriesId?: string,
    universeId?: number
  ) => void;
  onOpenMoviesFranchise?: (
    franchiseId: string,
    filmId?: string,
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
  onOpenUniversePage?: (
    universeId: number,
    from: "home" | "catalog",
    universeName?: string
  ) => void;
  onBackToPhotos?: () => void;
};

export default function BooksModule({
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
  bookId,
  section = "overview",
  overviewTab = "about",
  universeId,
  onNavigate,
  onOpenSeriesFranchise,
  onOpenMoviesFranchise,
  onOpenGamesFranchise,
  onOpenMusicRelease,
  onOpenArtist,
  onOpenUniversePage,
  onBackToPhotos,
}: Props) {
  const portraitMenuChrome = usePortraitMenuChrome();
  const [homeAudioPlaying, setHomeAudioPlaying] = useState(false);
  const [homeAudioHasSrc, setHomeAudioHasSrc] = useState(false);
  const [homeAudioCover, setHomeAudioCover] = useState<string | null>(null);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const wrappedYear = wrappedSeasonYear();

  const [tab, setTab] = useState<BooksTab>("home");
  useEffect(() => {
    if (!franchiseId && takePendingCollectionsTab("books")) {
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
  const [films, setFilms] = useState<BooksBookCard[]>([]);
  const [dashLoading, setDashLoading] = useState(
    () => !getCachedBooksDashboard()
  );
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manageCatalogOpen, setManageCatalogOpen] = useState(false);
  const [dashboard, setDashboard] = useState<
    | (SeriesDashboard & {
        franchise_count?: number;
        film_count?: number;
        top_franchises?: SeriesFranchiseCard[];
        top_films?: BooksBookCard[];
      })
    | null
  >(getCachedBooksDashboard() as never);

  const [filterMode, setFilterMode] = useState<SeriesFilterMode>("name");
  const [filterOptions, setFilterOptions] =
    useState<SeriesFilterOptions | null>(null);
  const [catalogScope, setCatalogScope] =
    useState<SeriesCatalogScope>("shows");
  const [universes, setUniverses] = useState<Universe[]>(
    () => getCachedUniverses("books") ?? []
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
  const [ownership, setOwnership] = useState<OwnershipIndex | null>(null);
  const physicalManageRef = useRef<PhysicalCollectionBrowseApi | null>(null);
  const mediaChrome = useMediaCollectionsChrome("books", userId, syncTick);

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
      void loadOwnershipIndex("books")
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
      if (mod && mod !== "books") return;
      load();
    };
    window.addEventListener("leaf-ownership-changed", onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("leaf-ownership-changed", onChanged);
    };
  }, [userId, syncTick]);

  // HobbyStack owns Physical media cards; Books only surfaces what exists there.
  const showCollectionsTab =
    mediaChrome.collections.length > 0 || tab === "collections";

  const ownedBooks = useMemo(
    () => markLeafCards(films, ownership),
    [films, ownership]
  );

  const booksLeafFilterModes = useMemo(() => {
    const modes = [...BOOKS_FILTER_MODES_BOOKS];
    if ((ownership?.counts.owned ?? 0) > 0) {
      modes.push({ id: "owned", label: "OWNED" });
    }
    if ((ownership?.counts.signed ?? 0) > 0) {
      modes.push({ id: "signed", label: "SIGNED" });
    }
    return modes;
  }, [ownership]);

  useEffect(() => {
    if (catalogScope !== "shows" && (filterMode === "owned" || filterMode === "signed")) {
      setFilterMode("name");
    }
  }, [catalogScope, filterMode]);

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedBooksDashboard();
    if (cached) {
      setDashboard(cached as never);
      setDashLoading(false);
    } else {
      setDashLoading(true);
    }
    void (async () => {
      try {
        const [dash, uni] = await Promise.all([
          prefetchBooksDashboard({
            force: syncTick > 0,
            recentIds: getRecentBookIds(),
          }),
          prefetchUniverses("books"),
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
        void prefetchUniverses("books", { force: true }).then(setUniverses);
      }),
    []
  );

  const catalogLoadSeq = useRef(0);
  const loadCatalog = useCallback(() => {
    const seq = ++catalogLoadSeq.current;
    setCatalogLoading(true);
    const letterScoped = filterMode === "name" && Boolean(letter);
    void fetchBooksCatalog(letterScoped ? { letter } : undefined)
      .then((res) => {
        if (seq !== catalogLoadSeq.current) return;
        setFranchises(res.franchises || []);
        setFilms(res.books || res.films || []);
        if (res.letters?.length) setCatalogLetters(res.letters);
      })
      .catch((e) => {
        if (seq !== catalogLoadSeq.current) return;
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (seq === catalogLoadSeq.current) setCatalogLoading(false);
      });
    void fetchBooksFilterOptions()
      .then(setFilterOptions)
      .catch(() => setFilterOptions(null));
  }, [filterMode, letter]);

  useEffect(() => {
    if (tab !== "home" || franchiseId) return;
    void prefetchBooksDashboard({
      force: syncTick > 0,
      recentIds: getRecentBookIds(),
    }).then((dash) => setDashboard(dash as never));
  }, [tab, franchiseId, syncTick]);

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
    const pending = takePendingCatalogBrowse("books");
    if (!pending) return;
    clearMediaTheme(userId);
    setEntrySource("catalog");
    setTab("catalog");
    // Authors apply to individual books.
    if (pending.mode === "writer" || pending.mode === "publisher") {
      setCatalogScope("shows");
    }
    pushBooksCatalogRoute();
    onNavigate({
      franchiseId: undefined,
      bookId: undefined,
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
    if (catalogScope === "franchises") {
      return franchises
        .filter((f) => !(f as SeriesFranchiseCard & { is_standalone?: boolean }).is_standalone)
        .map((f) => {
        const workFilms =
          (f as SeriesFranchiseCard & { films?: BooksBookCard[] }).films ||
          films.filter((film) => film.work_id === f.id);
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
        const enrichedFilms = workFilms as (BooksBookCard & {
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
    return ownedBooks.map((film) => {
      const enriched = film as BooksBookCard & {
        country_iso?: string | null;
        country_id?: number | null;
        continent_id?: number | null;
        genre_ids?: (number | string)[];
        genre_names?: string[];
        publishers?: string[];
        writers?: string[];
        owned?: boolean;
        signed?: boolean;
      };
      const titleLetter = (() => {
        const ch = (film.title || "").trim().charAt(0).toUpperCase();
        return ch && ch >= "A" && ch <= "Z" ? ch : "#";
      })();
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
        publishers: enriched.publishers ?? [],
        writers: enriched.writers ?? [],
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
            owned: Boolean(enriched.owned),
            signed: Boolean(enriched.signed),
          },
        ],
        season_count: 1,
        subseries_count: 1,
      } as SeriesFranchiseCard;
    });
  }, [catalogScope, franchises, ownedBooks]);

  const openWork = (
    workId: string,
    _sub?: string,
    shell?: { name: string; cover_url: string | null },
    from: "home" | "catalog" = "catalog"
  ) => {
    setMediaEntrySource(from);
    setEntrySource(from);
    setDirectBookFromHome(false);
    const card = (
      franchises.find((f) => f.id === workId) ||
      dashboard?.top_franchises?.find((f) => f.id === workId)
    ) as
      | (SeriesFranchiseCard & {
          is_standalone?: boolean;
          primary_book_id?: string | null;
        })
      | undefined;
    if (card && isArtworkHomeElsewhere(card, "books")) {
      const home = artworkHomeModule(card)!;
      saveFranchiseHomeReferrer({
        source: "books",
        home,
        fromTab: from,
        catalogLetter: from === "catalog" ? letter || "A" : undefined,
        franchiseId: workId,
        franchiseName: card.name,
        preferredSection: preferredSectionForSource("books"),
        backLabel: "BOOKS",
      });
      if (home === "series") {
        onOpenSeriesFranchise?.(workId);
        return;
      }
      if (home === "movies") {
        onOpenMoviesFranchise?.(workId);
        return;
      }
    }
    if (card?.is_standalone && card.primary_book_id) {
      pushBooksRoute({
        franchiseId: workId,
        franchiseName: card.name,
        bookId: card.primary_book_id,
        bookTitle: card.name,
        section: "overview",
        overviewTab: "about",
      });
      onNavigate({
        franchiseId: workId,
        bookId: card.primary_book_id,
        section: "overview",
        overviewTab: "about",
        universeId: undefined,
      });
      return;
    }
    pushBooksRoute({
      franchiseId: workId,
      franchiseName: card?.name,
      section: "overview",
      overviewTab: "about",
    });
    onNavigate({
      franchiseId: workId,
      bookId: undefined,
      section: "overview",
      overviewTab: "about",
      universeId: undefined,
    });
    void shell;
  };

  const openBook = (
    nextFilmId: string,
    workId?: string | null,
    from: "home" | "catalog" = "catalog"
  ) => {
    setMediaEntrySource(from);
    setEntrySource(from);
    setDirectBookFromHome(from === "home");
    const film = films.find((f) => f.id === nextFilmId);
    const wid = workId || film?.work_id;
    if (!wid) return;
    pushBooksRoute({
      franchiseId: wid,
      franchiseName: film?.work_name || undefined,
      bookId: nextFilmId,
      bookTitle: film?.title || undefined,
      section: "overview",
      overviewTab: "about",
    });
    onNavigate({
      franchiseId: wid,
      bookId: nextFilmId,
      section: "overview",
      overviewTab: "about",
      universeId: undefined,
    });
    void prefetchFilmLeafPage(wid, nextFilmId, {
      isBook: true,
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
    pushBooksCatalogRoute();
    onNavigate({
      franchiseId: undefined,
      bookId: undefined,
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
          const opts = await fetchBooksFilterOptions().catch(() => null);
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

  const backToBooksHome = () => {
    clearMediaTheme(userId);
    pushBooksRootRoute();
    onNavigate({
      franchiseId: undefined,
      bookId: undefined,
      section: undefined,
      overviewTab: undefined,
      universeId: undefined,
    });
    setTab("home");
  };

  const backToBooksCatalog = () => {
    clearMediaTheme(userId);
    pushBooksCatalogRoute();
    onNavigate({
      franchiseId: undefined,
      bookId: undefined,
      section: undefined,
      overviewTab: undefined,
      universeId: undefined,
    });
    setTab("catalog");
  };

  if (franchiseId && bookId) {
    const workName =
      franchises.find((f) => f.id === franchiseId)?.name ||
      films.find((f) => f.id === bookId)?.work_name ||
      undefined;
    const workCard = franchises.find((f) => f.id === franchiseId);
    return (
      <SeriesSubseriesPage
        variant="book"
        franchiseId={franchiseId}
        franchiseName={workName}
        franchiseLogoUrl={workCard?.logo_url}
        franchiseIconUrl={workCard?.icon_url}
        subseriesId={bookId}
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
            openBook(film.id, film.work_id);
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
                  source: "books",
                  section: defaultSectionForSource("books"),
                  fromTab: entrySource,
                  franchiseId,
                  bookId,
                  franchiseName: workName,
                  backLabel: (workName || "BOOKS").toLocaleUpperCase(),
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
          const from = getMediaEntrySource() || entrySource;
          if (universeId != null) {
            onOpenUniversePage?.(
              universeId,
              from,
              getUniverseReturnTarget().universeName
            );
            return;
          }
          const fromHome = getDirectBookFromHome();
          if (fromHome) {
            setDirectBookFromHome(false);
            if (from === "home") backToBooksHome();
            else backToBooksCatalog();
            return;
          }
          // Standalones have no franchise hub to return to.
          const work = franchises.find((f) => f.id === franchiseId) as
            | (SeriesFranchiseCard & { is_standalone?: boolean })
            | undefined;
          const isStandalone = Boolean(work?.is_standalone);
          // Prefer catalog/home when the franchise card is missing (failed load)
          // so Back does not dump into a broken franchise hub.
          if (isStandalone || !work) {
            if (from === "home") backToBooksHome();
            else backToBooksCatalog();
            return;
          }
          onNavigate({
            franchiseId,
            bookId: undefined,
            section: "books",
          });
        }}
        backLabelOverride={
          universeId != null
            ? getUniverseReturnTarget().universeName || "UNIVERSE"
            : shouldReturnToPhotosExclusive()
              ? "EXCLUSIVE"
              : getDirectBookFromHome() ||
                  Boolean(
                    (franchises.find((f) => f.id === franchiseId) as
                      | { is_standalone?: boolean }
                      | undefined)?.is_standalone
                  )
                ? (getMediaEntrySource() || entrySource) === "home"
                  ? "HOME"
                  : "CATALOG"
                : undefined
        }
        onBrowseCatalog={browseCatalog}
        onOpenMusicRelease={onOpenMusicRelease}
        onOpenSeriesFranchise={onOpenSeriesFranchise}
        onOpenFilm={(id) => {
          const film = films.find((f) => f.id === id);
          pushBooksRoute({
            franchiseId,
            franchiseName: film?.work_name || undefined,
            bookId: id,
            bookTitle: film?.title || undefined,
            section: "overview",
            overviewTab: "about",
            universeId,
          });
          onNavigate({
            franchiseId,
            bookId: id,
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
          if (leaf.module === "movies") {
            onOpenMoviesFranchise?.(
              leaf.franchiseId,
              leaf.leafId,
              "overview",
              universeId
            );
            return;
          }
          pushBooksRoute({
            franchiseId: leaf.franchiseId,
            bookId: leaf.leafId,
            section: "overview",
            overviewTab: "about",
            universeId,
          });
          onNavigate({
            franchiseId: leaf.franchiseId,
            bookId: leaf.leafId,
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
              onOpenMoviesFranchise?.(hit.work_id, hit.film_id ?? undefined);
            })
            .catch(() => {});
        }}
        onOpenBooksPath={(path) => {
          void resolveBooksPath(path)
            .then((hit) => {
              pushBooksRoute({
                franchiseId: hit.work_id,
                bookId: hit.book_id ?? undefined,
                section: "overview",
                overviewTab: "about",
                universeId,
              });
              onNavigate({
                franchiseId: hit.work_id,
                bookId: hit.book_id ?? undefined,
                section: "overview",
                overviewTab: "about",
                universeId,
              });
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
            "subseriesId" in patch ? patch.subseriesId : bookId;
          const rawSection = (patch.section || section) as string;
          const nextSection = rawSection as BooksSection;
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
          pushBooksRoute({
            franchiseId: nextFranchise,
            bookId: nextFilmId,
            section: nextSection,
            overviewTab: nextOverviewTab,
            universeId: nextUniverseId,
          });
          onNavigate({
            franchiseId: nextFranchise,
            bookId: nextFilmId,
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
      <BooksFranchisePage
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
          if (from === "home") backToBooksHome();
          else backToBooksCatalog();
        }}
        backLabel={
          universeId != null
            ? getUniverseReturnTarget().universeName || "UNIVERSE"
            : shouldReturnToPhotosExclusive()
              ? "EXCLUSIVE"
              : (getMediaEntrySource() || entrySource) === "home"
                ? "HOME"
                : "CATALOG"
        }
        onNavigate={(patch) => {
          const next: {
            franchiseId?: string;
            bookId?: string;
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
          if ("bookId" in patch) next.bookId = patch.bookId;
          if ("universeId" in patch) next.universeId = patch.universeId;
          else next.universeId = universeId;
          onNavigate(next);
        }}
        onOpenSeriesFranchise={onOpenSeriesFranchise}
        onOpenMusicRelease={onOpenMusicRelease}
        onOpenMoviesPath={(path) => {
          void resolveMoviesPath(path)
            .then((hit) => {
              onOpenMoviesFranchise?.(hit.work_id, hit.film_id ?? undefined);
            })
            .catch(() => {});
        }}
        onOpenBooksPath={(path) => {
          void resolveBooksPath(path)
            .then((hit) => {
              pushBooksRoute({
                franchiseId: hit.work_id,
                bookId: hit.book_id ?? undefined,
                section: "overview",
                overviewTab: "about",
                universeId,
              });
              onNavigate({
                franchiseId: hit.work_id,
                bookId: hit.book_id ?? undefined,
                section: "overview",
                overviewTab: "about",
                universeId,
              });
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
      subseriesId: bookId,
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
          mediaOptions.find((m) => m.kind === "books") ?? {
            id: 300,
            kind: "books",
            label: "Books",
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
                    pushBooksRootRoute();
                  },
                },
                {
                  id: "catalog",
                  label: "BOOKS",
                  active: tab === "catalog",
                  onClick: () => {
                    setTab("catalog");
                    pushBooksCatalogRoute();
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
                itemsLabel="BOOKS"
                itemsIcon={<IconMediaBooks className="catalog-scope-toggle__icon" />}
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
            <ModuleHomeAudioPlayer
              module="books"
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
                        source: "books",
                        section: defaultSectionForSource("books"),
                        fromTab: tab,
                        catalogLetter:
                          tab === "catalog" ? letter || "A" : undefined,
                        backLabel: "BOOKS",
                      });
                      onOpenArtist(bandId, "overview");
                    }
                  : undefined
              }
              onOpenSourceLeaf={(src) => {
                setMediaEntrySource("home");
                setDirectBookFromHome(true);
                onNavigate({
                  franchiseId: src.franchiseId,
                  bookId: src.leafId || undefined,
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
              manageCatalogLabel="My books"
              showManageCollection={tab === "collections"}
              manageCollectionLabel="Physical"
              onCollectionImport={() =>
                physicalManageRef.current?.importExcel()
              }
              onCollectionExport={() =>
                physicalManageRef.current?.exportExcel()
              }
              menuChrome={
                portraitMenuChrome && (showHomeWrapped || tab === "catalog") ? (
                  <>
                    {showHomeWrapped ? (
                      <ModuleWrappedButton
                        year={wrappedYear!}
                        variant="menu"
                        onClick={() => setWrappedOpen(true)}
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
                        {catalogScope === "franchises" ? (
                          <IconSeriesScope className="menu-item-icon" />
                        ) : catalogScope === "universes" ? (
                          <IconUniverse className="menu-item-icon" />
                        ) : (
                          <IconMediaBooks className="menu-item-icon" />
                        )}
                        {catalogScope === "franchises"
                          ? "Groups"
                          : catalogScope === "universes"
                            ? "Universes"
                            : "Books"}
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
          <BooksHome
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
                const mediaSection = defaultSectionForSource("books");
                saveArtistEntryReferrer({
                  source: "books",
                  section: mediaSection,
                  fromTab: "home",
                  // No franchiseId — Back restores Books home, not a hub.
                  franchiseName: card.name,
                  backLabel: "BOOKS",
                });
                onOpenArtist(card.music_band_id, "overview");
                return;
              }
              if (card && isArtworkHomeElsewhere(card, "books")) {
                const home = artworkHomeModule(card)!;
                saveFranchiseHomeReferrer({
                  source: "books",
                  home,
                  fromTab: "home",
                  franchiseId: workId,
                  franchiseName: card.name,
                  preferredSection: preferredSectionForSource("books"),
                  backLabel: "BOOKS",
                });
                if (home === "series") {
                  onOpenSeriesFranchise?.(workId);
                  return;
                }
                if (home === "movies") {
                  onOpenMoviesFranchise?.(workId);
                  return;
                }
              }
              openWork(workId, undefined, undefined, "home");
            }}
            onBook={(id, workId) => {
              if (!films.length) loadCatalog();
              openBook(id, workId, "home");
            }}
            onOpenUniverse={(id) => openUniverseLanding(id, "home")}
            onGenre={(id) => {
              setTab("catalog");
              pushBooksCatalogRoute();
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
              pushBooksCatalogRoute();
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
          module="books"
          unitNoun="book"
          showSigned
          isAdmin={isAdmin}
          manageApiRef={physicalManageRef}
          onOpenItem={(item) => {
            const path = item.folder_path;
            if (!path) return;
            void resolveBooksPath(path)
              .then((hit) => {
                if (hit.book_id) {
                  openBook(hit.book_id, hit.work_id, "catalog");
                } else if (hit.work_id) {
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
          catalogLetters={catalogLetters}
          orientation={cardOrientation}
          filterMode={filterMode}
          filterOptions={filterOptions}
          catalogScope={catalogScope}
          filterModes={
            catalogScope === "franchises"
              ? BOOKS_FILTER_MODES_GROUPS
              : booksLeafFilterModes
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
          unitNoun="book"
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
                openBook(film.id, film.work_id, "catalog");
                return;
              }
            }
            const card = franchises.find((f) => f.id === id);
            if (
              card?.is_music_franchise &&
              card.music_band_id != null &&
              onOpenArtist
            ) {
              const mediaSection = defaultSectionForSource("books");
              saveArtistEntryReferrer({
                source: "books",
                section: mediaSection,
                fromTab: "catalog",
                catalogLetter: letter || "A",
                // No franchiseId — Back restores Books catalog, not a hub.
                franchiseName: card.name,
                backLabel: "BOOKS",
              });
              onOpenArtist(card.music_band_id, "overview");
              return;
            }
            if (card && isArtworkHomeElsewhere(card, "books")) {
              const home = artworkHomeModule(card)!;
              saveFranchiseHomeReferrer({
                source: "books",
                home,
                fromTab: "catalog",
                catalogLetter: letter || "A",
                franchiseId: id,
                franchiseName: card.name,
                preferredSection: preferredSectionForSource("books"),
                backLabel: "BOOKS",
              });
              if (home === "series") {
                onOpenSeriesFranchise?.(id);
                return;
              }
              if (home === "movies") {
                onOpenMoviesFranchise?.(id);
                return;
              }
            }
            openWork(id, undefined, shell, "catalog");
          }}
        />
      )}
      {manageCatalogOpen ? (
        <ManageCatalogModal
          module="books"
          onClose={() => setManageCatalogOpen(false)}
          onChanged={() => {
            loadCatalog();
            void prefetchBooksDashboard({
              force: true,
              recentIds: getRecentBookIds(),
            }).then(
              (next) => setDashboard(next as never),
              () => undefined
            );
          }}
        />
      ) : null}
      {wrappedOpen && wrappedYear != null ? (
        <ModuleWrapped
          module="books"
          year={wrappedYear}
          onClose={() => setWrappedOpen(false)}
          onOpenItem={(item: ModuleWrappedItem) => {
            const fid = item.franchise_id;
            const leafId = item.leaf_id || item.id;
            if (fid && leafId) openBook(leafId, fid, "home");
            else if (fid) openWork(fid, undefined, undefined, "home");
          }}
          onBrowseTop={(target: ModuleWrappedBrowseTarget) => {
            const fid = target.franchiseId || target.id;
            if (!fid) return;
            if (target.groupId) openBook(target.groupId, fid, "home");
            else openWork(fid, undefined, undefined, "home");
          }}
          onOpenVibe={openWrappedVibe}
        />
      ) : null}
    </div>
  );
}
