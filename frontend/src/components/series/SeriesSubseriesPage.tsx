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
  fetchBooksBook,
  fetchBooksBookAudio,
  fetchBooksBookOverview,
  fetchBooksFranchiseOverview,
  fetchBooksFranchiseGames,
  fetchBooksFranchiseSeries,
  fetchGamesFranchiseAudio,
  fetchGamesFranchiseOverview,
  fetchGamesFranchiseMedia,
  fetchGamesGame,
  fetchGamesGameAudio,
  fetchGamesGameOverview,
  fetchMoviesFilm,
  fetchMoviesFilmAudio,
  fetchMoviesFilmLibrary,
  fetchMoviesFilmOverview,
  fetchMoviesFranchiseGames,
  fetchMoviesFranchiseOverview,
  fetchMoviesFranchiseSeries,
  fetchSeriesFolder,
  fetchSeriesFolderCounterparts,
  fetchSeriesFolderExtras,
  fetchSeriesEpisodeTags,
  putSeriesEpisodeTags,
  type SeriesEpisodeTagsPayload,
  fetchSeriesFranchiseAudio,
  fetchSeriesFranchiseGames,
  fetchSeriesFranchiseLibrary,
  fetchSeriesFranchiseMovies,
  fetchSeriesFranchiseShows,
  fetchSeriesGallery,
  fetchFranchiseQuizAvailability,
  fetchSeriesOverview,
  fetchMoviesGallery,
  fetchUniverse,
  fetchUniverseCards,
  lookupUniverse,
  refreshMoviesFilmMetadata,
  refreshGamesGameMetadata,
  refreshSeriesMetadata,
  rescanSeriesLocalData,
  addLeafAudio,
  fetchLeafOwnershipStatus,
  setLeafOwnership,
  type LeafOwnershipModule,
  updateSeriesFoldersFromTmdb,
  saveMoviesFilmTrailer,
  fetchMoviesRemote,
  fetchBandOverview,
  type FranchiseQuizAvailability,
} from "../../api";
import { getStoredProfile } from "../../auth";
import { isAdultGenreName } from "../../adultContent";
import {
  gameHasMobileAllowedPlatform,
  isGamesMobileGated,
  playGameClient,
} from "../../gamesMobile";
import { openCatalogVideo } from "../../openCatalogVideo";
import { trackModuleActivity } from "../../moduleActivity";
import { usePlayVideosPreference } from "../../playVideosPreference";
import OfficialUnofficialBar from "../OfficialUnofficialBar";
import FirstLoadNavSlot from "../FirstLoadNavSlot";
import {
  filterByOfficial,
  hasUnofficialItems,
} from "../../unofficialFilter";
import { formatTrackDate } from "../../formatDate";
import { preloadImages } from "../../preloadMedia";
import { useFirstLoadIntro } from "../../useFirstLoadIntro";
import {
  applyMediaTheme,
  beginArtistPageSession,
  colorsFromImageUrl,
  isPlaybackThemeActive,
} from "../../mediaTheme";
import {
  readStoredLanguage,
  resolveLanguageLogos,
  writeStoredLanguage,
} from "../../languageLogos";
import {
  pushMoviesRoute,
  type MoviesSection,
} from "../../moviesRoute";
import { pushBooksRoute } from "../../booksRoute";
import { pushGamesRoute } from "../../gamesRoute";
import { sortGamePlatforms } from "../../seriesGamePlatforms";
import { screenKindLabel } from "../../screenKindLabel";
import { displayLanguageLabel } from "../../languageDisplay";
import {
  pushSeriesRoute,
  saveSeriesEntryReferrer,
} from "../../seriesRoute";
import {
  saveArtistEntryReferrer,
} from "../../artistEntry";
import { getMediaEntrySource } from "../../mediaEntry";
import { slugMatch, stripDatedFolderTitle } from "../../routeSlug";
import { rememberLeafSlug } from "../../routeEntityCache";
import {
  deleteCachedLeafPage,
  getCachedLeafPage,
  leafPageCacheKey,
  setCachedLeafPage,
} from "../../leafPageCache";
import {
  readSessionEntry,
  sessionCacheKey,
  writeSessionEntry,
} from "../../sessionCache";
import type {
  ArtistCard as ArtistCardType,
  BandOverview,
  CardOrientation,
  LineupMember,
  MoviesFilmCard,
  MoviesFilmDetail,
  SeriesEpisodeItem,
  SeriesFilterMode,
  SeriesFolderDetail,
  SeriesOverview,
  SeriesOverviewTab,
  SeriesRelatedShow,
  SeriesSection,
  SeriesSeasonCard,
  SeriesSubseriesCard,
  Universe,
  UniverseCard,
} from "../../types";
import FranchiseQuiz from "./FranchiseQuiz";
import {
  isMobileLandscapeLayout,
  isMobilePortraitLayout,
  isTabletLayout,
  useDeviceLayout,
} from "../../usePhoneLayout";
import AppMenu from "../AppMenu";
import MsDisclosure from "../MsDisclosure";
import TopBarTitle from "../TopBarTitle";
import AddToUniverseModal from "../AddToUniverseModal";
import ArtistCard from "../ArtistCard";
import CardOrientationPicker from "../CardOrientationPicker";
import MyStackIcon from "../MyStackIcon";
import PlaylistBoot from "../PlaylistBoot";
import ReleaseCardLayoutPicker from "../ReleaseCardLayoutPicker";
import {
  CardOrientationMenu,
  ReleaseCardLayoutMenu,
} from "../ViewModeMenu";
import {
  IconCheck,
  IconMediaGames,
  IconVideo,
  IconZoom,
} from "../MenuIcons";
import MediaBeatFx from "../music/MediaBeatFx";
import MediaBeatFrame from "../music/MediaBeatFrame";
import {
  getGlobalMusicAudioElement,
  subscribeGlobalMusic,
  getGlobalMusicSnapshot,
} from "../../globalMusicPlayer";
import { useBeatPulse } from "../../useBeatPulse";
import MediaInlineSearch from "../music/MediaInlineSearch";
import GalleryViewerModal, {
  type GalleryViewerItem,
} from "../music/artist/GalleryViewerModal";
import {
  ReleasePhotocardGroup,
  type ReleasePhotocardSet,
} from "../music/release/ReleasePhotocard";
import { fitOverviewPhotocards } from "../../fitOverviewPhotocards";
import { pushRecentBookId } from "../../booksRecent";
import { pushRecentGameId } from "../../gamesRecent";
import { lineupForReleaseDate } from "../../lineupFilter";
import {
  DEFAULT_DISC_URL,
  DEFAULT_LABEL_URL,
} from "../music/release/releaseTrackPanelMeta";
import { useReleaseCardLayout } from "../../releaseCardLayoutStore";
import RemoteBookVolumesModal from "./RemoteBookVolumesModal";
import RemoteGameVideosModal from "./RemoteGameVideosModal";
import RemoteMovieLinksModal from "./RemoteMovieLinksModal";
import RemoteSeriesEpisodesModal from "./RemoteSeriesEpisodesModal";
import type { EmbeddedReleaseChrome } from "../music/release/ReleasePage";
import SeriesAboutEditModal from "./SeriesAboutEditModal";
import { saveReleaseReferrer } from "../../musicRoute";
import ModuleHomeAudioPlayer, {
  type ModuleHomeAudioKind,
} from "../ModuleHomeAudioPlayer";
import SeriesCast, { languageHasCharacterCast } from "./SeriesCast";
import SeriesEpisodeList from "./SeriesEpisodeList";
import SeriesGalleryPanel from "./SeriesGalleryPanel";
import ConfirmDialog from "../ConfirmDialog";
import SeriesMediaGrid, {
  type SeriesMediaCard,
  useSeriesAudioCategories,
} from "./SeriesMediaGrid";
import EmbeddedLeafRelease from "./EmbeddedLeafRelease";
import { resolveLeafAudioEmbed } from "./leafAudioEmbed";
import SeriesOpeningsEndingsPage from "./SeriesOpeningsEndingsPage";
import SeriesRelatedPanel, {
  type SeriesRelatedTab,
} from "./SeriesRelatedPanel";
import SeriesLinks from "./SeriesLinks";
import ArtistMemberModal from "../music/artist/ArtistMemberModal";

export type SubseriesTab =
  | "overview"
  | "episodes"
  | "videos"
  | "series"
  | "movies"
  | "audio"
  | "library"
  | "games"
  | "gallery"
  | "quiz";

export type SeriesCatalogBrowseTarget = {
  mode: SeriesFilterMode;
  countryId?: number;
  subgenreId?: number;
  /** When numeric subgenre id is unavailable (e.g. games about.json names). */
  genreName?: string;
  developer?: string;
  publisher?: string;
  writer?: string;
};

type Props = {
  franchiseId: string;
  franchiseName?: string;
  /** Franchise logo shown while subseries art loads (avoids title flash). */
  franchiseLogoUrl?: string | null;
  /** Franchise Artwork icon for stacked back control / brand fallback. */
  franchiseIconUrl?: string | null;
  subseriesId: string;
  seasonId?: string;
  section?: SeriesSection;
  overviewTab?: SeriesOverviewTab;
  universeId?: number;
  busy?: string;
  isAdmin?: boolean;
  userId?: number;
  /** Movie/book pages reuse this layout with leaf-scoped APIs. */
  variant?: "subseries" | "film" | "book" | "game";
  cardOrientation?: CardOrientation;
  onSetOrientation?: (next: CardOrientation) => void;
  /** Match related TMDb cards to on-disk titles and navigate in-app. */
  onOpenRelatedLocal?: (item: SeriesRelatedShow) => boolean;
  onImport: () => void;
  onSync: () => void;
  onChooseSource?: () => void;
  onSwitchProfile?: () => void;
  onEditProfile?: () => void;
  onBack: () => void;
  onBrowseCatalog?: (target: SeriesCatalogBrowseTarget) => void;
  onOpenMusicRelease?: (bandId: number, releaseId: string) => void;
  onOpenArtist?: (bandId: number) => void;
  onOpenMoviesPath?: (path: string) => void;
  onOpenBooksPath?: (path: string) => void;
  onOpenSeriesFranchise?: (
    franchiseId: string,
    subseriesId?: string,
    universeId?: number
  ) => void;
  /** More Movies sibling navigation (film variant). */
  onOpenFilm?: (filmId: string) => void;
  /** Override back chip text (e.g. HOME when opened from a home pane). */
  backLabelOverride?: string | null;
  onOpenUniverseParent?: (universeId: number, universeName?: string) => void;
  onOpenUniverseLeaf?: (leaf: {
    module: "movies" | "series" | "books";
    franchiseId: string;
    leafId: string;
    title?: string;
  }) => void;
  onNavigate: (patch: {
    franchiseId?: string;
    subseriesId?: string;
    seasonId?: string;
    section?: SeriesSection;
    overviewTab?: SeriesOverviewTab;
    universeId?: number;
  }) => void;
};

function filmDetailToFolder(film: MoviesFilmDetail): SeriesFolderDetail {
  return {
    id: film.id,
    title: film.title,
    date_iso: film.date_iso,
    display_date: film.display_date ?? null,
    folder_path: film.folder_path,
    cover_url: film.cover_url,
    banner_url: film.banner_url ?? null,
    cover_back_url: film.cover_back_url ?? null,
    logo_url: film.logo_url ?? null,
    icon_url: film.icon_url ?? null,
    badge_url: film.badge_url ?? null,
    has_gallery: Boolean(film.has_gallery),
    kind: "folder",
    seasons: film.seasons || [],
    subseries: film.subseries || [],
    episodes: film.episodes || [],
    movies: film.movies || [],
    photocards: film.photocards,
    ...(("hub_title" in film && (film as { hub_title?: string }).hub_title)
      ? { hub_title: (film as { hub_title?: string }).hub_title }
      : {}),
  };
}

function filmCardToSubseries(f: MoviesFilmCard | SeriesSubseriesCard): SeriesSubseriesCard {
  return {
    id: f.id,
    title: f.title,
    date_iso: f.date_iso,
    display_date: f.display_date ?? null,
    folder_path: f.folder_path,
    cover_url: f.cover_url,
    logo_url: f.logo_url ?? null,
    icon_url: f.icon_url ?? null,
    badge_url: f.badge_url ?? null,
    season_count:
      "season_count" in f
        ? f.season_count
        : (f as MoviesFilmCard).version_count ?? 1,
    has_gallery: "has_gallery" in f ? Boolean(f.has_gallery) : undefined,
    official: "official" in f ? (f as { official?: boolean }).official : undefined,
    ...(("hub_title" in f && (f as { hub_title?: string }).hub_title)
      ? { hub_title: (f as { hub_title?: string }).hub_title }
      : {}),
  } as SeriesSubseriesCard;
}

function siblingFilmMediaCards(
  siblings: SeriesSubseriesCard[],
  currentId: string
): SeriesMediaCard[] {
  return toMediaCards(
    siblings
      .filter((film) => film.id !== currentId)
      .map((film) => {
        const media = film as SeriesSubseriesCard & {
          portrait_url?: string | null;
          landscape_url?: string | null;
          banner_url?: string | null;
          open_url?: string | null;
          open_mode?: "tab" | "local" | null;
          open_label?: string | null;
        };
        return {
          ...media,
          path: media.folder_path,
          portrait_url: media.portrait_url || media.cover_url,
          landscape_url: media.landscape_url || null,
          banner_url:
            media.banner_url ||
            media.landscape_url ||
            media.portrait_url ||
            media.cover_url ||
            null,
          open_label:
            media.open_label || (media.open_url ? "Play video" : null),
          open_mode:
            media.open_mode || (media.open_url ? ("local" as const) : null),
        };
      })
  );
}

function sectionToTab(section: SeriesSection | undefined): SubseriesTab {
  if (section === "episodes") return "episodes";
  if (section === "videos") return "videos";
  if (section === "series") return "series";
  if (
    section === "gallery" ||
    section === "movies" ||
    section === "audio" ||
    section === "library" ||
    section === "games" ||
    section === "quiz"
  ) {
    return section;
  }
  return "overview";
}

function tabToSection(tab: SubseriesTab): SeriesSection {
  if (tab === "episodes") return "episodes";
  if (tab === "videos") return "videos";
  if (tab === "gallery") return "gallery";
  if (tab === "quiz") return "quiz";
  if (
    tab === "series" ||
    tab === "movies" ||
    tab === "audio" ||
    tab === "library" ||
    tab === "games"
  ) {
    return tab;
  }
  return "overview";
}

function mapRelatedSeriesCards(
  related: Array<Record<string, unknown>>
): SeriesMediaCard[] {
  return related
    .filter((raw) => !raw.is_franchise_root)
    .map((raw) => {
      const s = raw as {
        id?: string;
        title?: string;
        cover_url?: string | null;
        portrait_url?: string | null;
        banner_url?: string | null;
        logo_url?: string | null;
        badge_url?: string | null;
        display_date?: string | null;
        date_iso?: string | null;
        path?: string;
        navigate_franchise_id?: string;
        navigate_subseries_id?: string;
        is_franchise_root?: boolean;
      };
      const path = (s.path || "").replace(/\\/g, "/");
      const parts = path.split("/").filter(Boolean);
      // Series/Letter/Franchise[/Sub]
      if (parts.length <= 3) return null;
      return {
        id: String(
          s.navigate_franchise_id || s.id || (parts[2] ? parts[2] : "")
        ),
        title: s.title || "Untitled",
        cover_url: s.portrait_url || s.cover_url || null,
        portrait_url: s.portrait_url || s.cover_url || null,
        banner_url: s.banner_url || s.cover_url || null,
        logo_url: s.logo_url || null,
        date_label: s.display_date || s.date_iso || null,
        path: s.path,
        navigate_franchise_id: s.navigate_franchise_id,
        navigate_subseries_id:
          s.navigate_subseries_id ||
          (parts.length >= 4 ? parts[3] : undefined),
      } as SeriesMediaCard;
    })
    .filter(Boolean) as SeriesMediaCard[];
}

function NeighborLink({
  label,
  direction,
  onClick,
}: {
  label: string;
  direction: "prev" | "next";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`release-page__neighbor release-page__neighbor--${direction}`}
      onClick={onClick}
    >
      {direction === "prev" ? (
        <span className="release-page__neighbor-arrow" aria-hidden>
          ‹
        </span>
      ) : null}
      <span className="release-page__neighbor-text">
        <span className="release-page__neighbor-title">{label}</span>
      </span>
      {direction === "next" ? (
        <span className="release-page__neighbor-arrow" aria-hidden>
          ›
        </span>
      ) : null}
    </button>
  );
}

/** Start–end air dates for the left panel (end only when known). */
function formatAirDateRange(
  startIso: string | null | undefined,
  startDisplay: string | null | undefined,
  periods: { start?: string | null; end?: string | null; label: string }[]
): string | null {
  const startKey = (startIso || "").slice(0, 10);
  const startYear = (startIso || "").slice(0, 4);
  const match =
    periods.find(
      (p) => p.start && startKey && p.start.slice(0, 10) === startKey
    ) ||
    periods.find(
      (p) => p.start && startYear && p.start.slice(0, 4) === startYear
    );

  const startLabel =
    (match?.start ? formatTrackDate(match.start) : null) ||
    startDisplay ||
    (startIso ? formatTrackDate(startIso) : null) ||
    null;
  if (!startLabel) return null;
  const endIso = match?.end?.trim() || "";
  if (!endIso) return startLabel;
  const endLabel = formatTrackDate(endIso);
  if (!endLabel || endLabel === startLabel) return startLabel;
  return `${startLabel} – ${endLabel}`;
}

function toMediaCards(
  items: {
    id?: string;
    title?: string;
    name?: string;
    cover_url?: string | null;
    portrait_url?: string | null;
    landscape_url?: string | null;
    banner_url?: string | null;
    logo_url?: string | null;
    path?: string;
    folder_path?: string;
    date_iso?: string | null;
    display_date?: string | null;
    platform?: string | null;
    meta?: string | null;
    open_url?: string | null;
    open_mode?: "tab" | "local" | null;
    open_label?: string | null;
    navigate_band_id?: number | null;
    navigate_release_id?: string | null;
    navigate_franchise_id?: string;
    navigate_subseries_id?: string;
    subseries_id?: string | null;
    category?: string | null;
    duration?: string | null;
    duration_sec?: number | null;
    official?: boolean;
  }[]
): SeriesMediaCard[] {
  return items.map((it, i) => ({
    id: String(it.id ?? it.path ?? it.folder_path ?? i),
    title: it.title || it.name || "Untitled",
    cover_url: it.cover_url,
    portrait_url: it.portrait_url || it.cover_url || null,
    landscape_url: it.landscape_url || null,
    banner_url:
      it.banner_url || it.landscape_url || it.portrait_url || it.cover_url || null,
    logo_url: it.logo_url,
    path: it.path || it.folder_path,
    date_label: it.display_date || it.date_iso || null,
    date_iso: it.date_iso ?? null,
    display_date: it.display_date ?? null,
    platform: it.platform ?? null,
    meta: it.meta ?? undefined,
    open_url: it.open_url,
    open_mode: it.open_mode,
    open_label: it.open_label,
    navigate_band_id: it.navigate_band_id,
    navigate_release_id: it.navigate_release_id,
    navigate_franchise_id: it.navigate_franchise_id,
    navigate_subseries_id: it.navigate_subseries_id,
    subseries_id: it.subseries_id ?? null,
    category: it.category,
    duration: it.duration ?? null,
    duration_sec: it.duration_sec ?? null,
    official: it.official,
  }));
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

function artistBrandForRelease(
  overview: BandOverview,
  dateIso: string | null | undefined,
  kind: "icon" | "logo"
): string | null {
  const brands = (overview.branding || []).filter(
    (brand) => brand.kind === kind
  );
  if (!brands.length) return null;
  const year = Number.parseInt((dateIso || "").slice(0, 4), 10);
  if (!Number.isFinite(year)) {
    return [...brands].sort((a, b) => b.end - a.end)[0]?.url || null;
  }
  const exact = brands
    .filter((brand) => brand.start <= year && year <= brand.end)
    .sort((a, b) => b.end - a.end || b.start - a.start)[0];
  if (exact) return exact.url;
  return (
    brands
      .filter((brand) => brand.end < year)
      .sort((a, b) => b.end - a.end || b.start - a.start)[0]?.url || null
  );
}

type SubseriesMediaCacheEntry = {
  movieCards: SeriesMediaCard[];
  seriesCards: SeriesMediaCard[];
  audioCards: SeriesMediaCard[];
  libraryCards: SeriesMediaCard[];
  gameCards: SeriesMediaCard[];
};
const MEDIA_CACHE_NS = "leaf-media-v1";
const subseriesMediaCache = new Map<string, SubseriesMediaCacheEntry>();

function cacheKey(
  isFilm: boolean,
  franchiseId: string,
  id: string,
  isBook = false,
  isGame = false
) {
  return leafPageCacheKey(
    isFilm,
    franchiseId,
    id,
    isGame ? "game" : isBook ? "book" : isFilm ? "film" : "sub"
  );
}

function getCachedLeafMedia(key: string): SubseriesMediaCacheEntry | null {
  const mem = subseriesMediaCache.get(key);
  if (mem) return mem;
  const fromSession = readSessionEntry<SubseriesMediaCacheEntry>(
    sessionCacheKey(MEDIA_CACHE_NS, key)
  );
  if (fromSession) {
    subseriesMediaCache.set(key, fromSession);
    return fromSession;
  }
  return null;
}

function setCachedLeafMedia(key: string, entry: SubseriesMediaCacheEntry): void {
  if (subseriesMediaCache.has(key)) subseriesMediaCache.delete(key);
  subseriesMediaCache.set(key, entry);
  while (subseriesMediaCache.size > 32) {
    const oldest = subseriesMediaCache.keys().next().value;
    if (oldest) subseriesMediaCache.delete(oldest);
  }
  writeSessionEntry(sessionCacheKey(MEDIA_CACHE_NS, key), entry);
}

function extraPlayUrl(ep: SeriesEpisodeItem): string | null {
  const url = ep.open_url?.trim();
  if (url && !url.includes("/api/media/open-local")) return url;
  const path = (ep.play_path || "").trim();
  if (!path) return url || null;
  return `/api/media/file?path=${encodeURIComponent(path)}`;
}

function matchSubseriesLeaf(
  s: Pick<SeriesSubseriesCard, "id" | "title">,
  subseriesId: string
): boolean {
  return (
    s.id === subseriesId ||
    slugMatch(s.title || "", subseriesId) ||
    slugMatch(s.id || "", subseriesId) ||
    slugMatch(stripDatedFolderTitle(s.title || ""), subseriesId) ||
    slugMatch(stripDatedFolderTitle(s.id || ""), subseriesId)
  );
}

function leafArtUrls(parts: {
  card?: SeriesSubseriesCard | null;
  detail?: SeriesFolderDetail | null;
  overview?: SeriesOverview | null;
}): Array<string | null | undefined> {
  return [
    parts.detail?.cover_url,
    parts.detail?.banner_url,
    parts.detail?.cover_back_url,
    parts.detail?.logo_url,
    parts.card?.cover_url,
    parts.card?.banner_url,
    parts.card?.portrait_url,
    parts.card?.landscape_url,
    parts.card?.logo_url,
    parts.overview?.cover_url,
  ];
}

function filterCardsForSubseries(
  cards: SeriesMediaCard[],
  subseriesTitle: string,
  subseriesPath: string
): SeriesMediaCard[] {
  const titleCf = subseriesTitle.trim().toLowerCase();
  const pathCf = (subseriesPath || "").replace(/\\/g, "/").toLowerCase();
  const pathFolder = pathCf.split("/").filter(Boolean).pop() || "";

  const titleBelongs = (cardTitle: string): boolean => {
    const t = cardTitle.trim().toLowerCase();
    if (!titleCf || !t) return false;
    if (t === titleCf) return true;
    if (
      !(
        t.startsWith(`${titleCf} `) ||
        t.startsWith(`${titleCf}:`) ||
        t.startsWith(`${titleCf} -`)
      )
    ) {
      return false;
    }
    // Don't let "Dragon Ball" claim "Dragon Ball Z/GT/Super …"
    const rest = t.slice(titleCf.length).replace(/^[\s:-]+/, "");
    const sequel = rest.match(/^(z|gt|super)\b/);
    if (sequel && !new RegExp(`\\b${sequel[1]}$`).test(titleCf)) return false;
    return true;
  };

  return cards.filter((c) => {
    const p = (c.path || "").replace(/\\/g, "/").toLowerCase();
    const t = c.title || "";
    const meta = (c.meta || "").toLowerCase();
    if (
      c.path?.startsWith("playlist:") ||
      c.category === "playlists" ||
      c.id.startsWith("series-op-ed:")
    ) {
      return false;
    }
    if (pathCf && p.includes(pathCf)) return true;
    if (
      pathFolder &&
      (p.includes(`/${pathFolder}/`) || p.endsWith(`/${pathFolder}`))
    )
      return true;
    // Match Movies/Books/Games paths that nest the same dated subseries folder name
    if (pathFolder && p.includes(pathFolder)) return true;
    if (titleCf && meta.includes(titleCf)) return true;
    if (titleBelongs(t)) return true;
    return false;
  });
}

function hubFilterScope(
  title: string,
  folderPath: string,
  hubTitle?: string | null
): { title: string; path: string } {
  const hub = (hubTitle || "").trim();
  const path = (folderPath || "").replace(/\\/g, "/");
  if (hub && hub.toLowerCase() !== title.trim().toLowerCase()) {
    const parts = path.split("/").filter(Boolean);
    const parent = parts.slice(0, -1).join("/");
    return { title: hub, path: parent || path };
  }
  return { title, path };
}

export default function SeriesSubseriesPage({
  franchiseId,
  franchiseName,
  franchiseLogoUrl,
  franchiseIconUrl,
  subseriesId,
  seasonId,
  section = "overview",
  overviewTab = "about",
  universeId,
  busy,
  isAdmin = false,
  userId,
  variant = "subseries",
  cardOrientation = "portrait",
  onSetOrientation,
  onOpenRelatedLocal,
  onImport,
  onSync,
  onChooseSource,
  onSwitchProfile,
  onEditProfile,
  onBack,
  onBrowseCatalog,
  onOpenMusicRelease,
  onOpenArtist,
  onOpenMoviesPath,
  onOpenBooksPath,
  onOpenSeriesFranchise,
  onOpenFilm,
  backLabelOverride,
  onOpenUniverseParent,
  onOpenUniverseLeaf,
  onNavigate,
}: Props) {
  const layout = useDeviceLayout();
  const { playLocally } = usePlayVideosPreference();
  const mobilePortrait = isMobilePortraitLayout(layout);
  const mobileLandscape = isMobileLandscapeLayout(layout);
  const tabletLayout = isTabletLayout(layout);
  const tabletPortrait = layout === "tablet-portrait";
  /** Banner + More info panel: phone portrait and tablet portrait. */
  const bannerLayout = mobilePortrait || tabletPortrait;
  const stacked = bannerLayout;
  const isBook = variant === "book";
  const isGame = variant === "game";
  const isFilm = variant === "film" || isBook;
  const isLeafMedia = isFilm || isGame;
  const tab = sectionToTab(section);
  const pageCacheKey = cacheKey(
    isFilm,
    franchiseId,
    subseriesId,
    isBook,
    isGame
  );
  const initialCached = getCachedLeafPage(pageCacheKey);

  const [card, setCard] = useState<SeriesSubseriesCard | null>(
    () => initialCached?.card ?? null
  );
  const [siblings, setSiblings] = useState<SeriesSubseriesCard[]>(
    () => initialCached?.siblings ?? []
  );
  const siblingsRef = useRef(siblings);
  siblingsRef.current = siblings;
  const loadSeqRef = useRef(0);
  const [universeInfo, setUniverseInfo] = useState<Universe | null>(null);
  const [universeCards, setUniverseCards] = useState<UniverseCard[]>([]);
  const [leafUniverses, setLeafUniverses] = useState<Universe[]>([]);
  /** Once true, empty leafUniverses wins over stale overview/universeInfo. */
  const [leafUniversesReady, setLeafUniversesReady] = useState(false);
  const [addUniverseOpen, setAddUniverseOpen] = useState(false);
  const [overview, setOverview] = useState<SeriesOverview | null>(
    () => initialCached?.overview ?? null
  );
  const [detail, setDetail] = useState<SeriesFolderDetail | null>(
    () => initialCached?.detail ?? null
  );
  const [seasonEpisodes, setSeasonEpisodes] = useState<
    Record<string, SeriesEpisodeItem[]>
  >({});
  const [episodeTags, setEpisodeTags] =
    useState<SeriesEpisodeTagsPayload | null>(null);
  const [episodeTagFilter, setEpisodeTagFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !getCachedLeafPage(pageCacheKey));
  const [error, setError] = useState<string | null>(null);
  const [aboutEditOpen, setAboutEditOpen] = useState(false);
  const [relatedTab, setRelatedTab] = useState<SeriesRelatedTab>("creator");
  const [linkTab, setLinkTab] = useState<string>("databases");
  const [universeRevealedId, setUniverseRevealedId] = useState<string | null>(
    null
  );
  const [expandedSeasonId, setExpandedSeasonId] = useState<string | null>(null);
  const [moviesExpanded, setMoviesExpanded] = useState(false);
  const [extrasExpanded, setExtrasExpanded] = useState(false);
  const [focusCoverUrl, setFocusCoverUrl] = useState<string | null>(null);
  const [focusBgUrl, setFocusBgUrl] = useState<string | null>(null);
  const [castTab, setCastTab] = useState<"lineup" | "characters" | "staff">(
    () => (variant === "film" || variant === "book" ? "characters" : "lineup")
  );
  const [bandOverview, setBandOverview] = useState<BandOverview | null>(null);
  const [lineupMemberId, setLineupMemberId] = useState<number | null>(null);
  const [cardLayout, setCardLayoutPersisted] = useReleaseCardLayout(userId);
  const [gamePlatform, setGamePlatform] = useState<string>("all");
  const initialMedia = getCachedLeafMedia(pageCacheKey);
  const [movieCards, setMovieCards] = useState<SeriesMediaCard[]>(
    () => initialMedia?.movieCards ?? []
  );
  const [seriesCards, setSeriesCards] = useState<SeriesMediaCard[]>(
    () => initialMedia?.seriesCards ?? []
  );
  const [audioCards, setAudioCards] = useState<SeriesMediaCard[]>(
    () => initialMedia?.audioCards ?? []
  );
  const [libraryCards, setLibraryCards] = useState<SeriesMediaCard[]>(
    () => initialMedia?.libraryCards ?? []
  );
  const [gameCards, setGameCards] = useState<SeriesMediaCard[]>(
    () => initialMedia?.gameCards ?? []
  );
  const [mediaLoading, setMediaLoading] = useState(() => !initialMedia);
  const [mediaReady, setMediaReady] = useState(() => Boolean(initialMedia));
  const [rescanTick, setRescanTick] = useState(0);
  const [extraVideos, setExtraVideos] = useState<SeriesEpisodeItem[]>(
    () => initialCached?.extraVideos ?? []
  );
  const [openingVideos, setOpeningVideos] = useState<SeriesEpisodeItem[]>([]);
  const [endingVideos, setEndingVideos] = useState<SeriesEpisodeItem[]>([]);
  const [seriesPlaying, setSeriesPlaying] = useState(false);
  const globalMusic = useSyncExternalStore(
    subscribeGlobalMusic,
    getGlobalMusicSnapshot,
    getGlobalMusicSnapshot
  );
  const globalAudioRef = useRef<HTMLAudioElement | null>(null);
  globalAudioRef.current = getGlobalMusicAudioElement();
  const pageBeatPlaying = Boolean(
    seriesPlaying || (globalMusic.playing && globalMusic.hasTrack)
  );
  useBeatPulse(globalAudioRef, pageBeatPlaying, pageBeatPlaying);
  const [moreInfoOpen, setMoreInfoOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [opedOpen, setOpedOpen] = useState(false);
  const [activeEpisodeId, setActiveEpisodeId] = useState<string | null>(null);
  const [gallerySectionKey, setGallerySectionKey] = useState("");
  const [gallerySections, setGallerySections] = useState<
    { key: string; label: string }[]
  >([]);
  const [galleryPersonKey, setGalleryPersonKey] = useState("");
  const [galleryPeople, setGalleryPeople] = useState<
    { key: string; label: string }[]
  >([]);
  const [gallerySubsectionKey, setGallerySubsectionKey] = useState("");
  const [gallerySubsections, setGallerySubsections] = useState<
    { key: string; label: string }[]
  >([]);
  const [galleryEmpty, setGalleryEmpty] = useState(false);
  const [quizAvailability, setQuizAvailability] =
    useState<FranchiseQuizAvailability | null>(null);
  const [quizAvailabilityReady, setQuizAvailabilityReady] = useState(false);
  const nsfwUnlocked = Boolean(getStoredProfile()?.nsfw_unlocked);
  const [officialOnly, setOfficialOnly] = useState(true);
  const [coverFlipped, setCoverFlipped] = useState(false);

  useEffect(() => {
    const folderPath = detail?.folder_path;
    if (!folderPath) {
      setQuizAvailability(null);
      setQuizAvailabilityReady(false);
      return;
    }
    let cancelled = false;
    setQuizAvailabilityReady(false);
    Promise.all([
      fetchFranchiseQuizAvailability(franchiseId),
      fetchFranchiseQuizAvailability(franchiseId, folderPath),
    ])
      .then(([hub, leaf]) => {
        if (cancelled) return;
        // Warm franchise hub tab chrome for the parent page.
        writeSessionEntry(sessionCacheKey("franchise-quiz", franchiseId), hub);
        const belongsOnHub = hub.catalog;
        setQuizAvailability(belongsOnHub ? null : leaf);
        setQuizAvailabilityReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setQuizAvailability(null);
          setQuizAvailabilityReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [detail?.folder_path, franchiseId]);
  const [coverViewerItems, setCoverViewerItems] = useState<
    GalleryViewerItem[]
  >([]);
  const [coverViewerIndex, setCoverViewerIndex] = useState(0);
  const [bgLayers, setBgLayers] = useState<{
    current?: string;
    outgoing?: string;
  }>({});
  const castGlassRef = useRef<HTMLElement | null>(null);
  const cachedLogoRef = useRef<string | null>(null);
  const cachedIconRef = useRef<string | null>(null);
  const stackedRef = useRef(stacked);
  stackedRef.current = stacked;
  const [overviewDescExpanded, setOverviewDescExpanded] = useState(false);
  const overviewTopRef = useRef<HTMLDivElement>(null);
  const overviewPhotocardsRef = useRef<HTMLDivElement>(null);
  const [castGlassMin, setCastGlassMin] = useState(0);
  const [filmVersions, setFilmVersions] = useState<
    MoviesFilmDetail["versions"]
  >(() => initialCached?.filmVersions || []);
  const [filmHasVideo, setFilmHasVideo] = useState(() =>
    Boolean(initialCached?.filmHasVideo)
  );
  const [trailerUrl, setTrailerUrl] = useState<string | null>(
    () => initialCached?.trailerUrl ?? null
  );
  const [trailerItems, setTrailerItems] = useState<SeriesEpisodeItem[]>(
    () => initialCached?.trailerItems ?? []
  );
  const [trailersMenuOpen, setTrailersMenuOpen] = useState(false);
  const [filmOpenUrl, setFilmOpenUrl] = useState<string | null>(
    () => initialCached?.filmOpenUrl ?? null
  );
  const [remoteMediaOpen, setRemoteMediaOpen] = useState(false);
  const [embedChrome, setEmbedChrome] = useState<EmbeddedReleaseChrome | null>(
    null
  );
  const [workName, setWorkName] = useState<string | null>(
    () => initialCached?.workName ?? null
  );
  const [trailerEditorOpen, setTrailerEditorOpen] = useState(false);
  const [trailerDraft, setTrailerDraft] = useState("");
  const [trailerSaveError, setTrailerSaveError] = useState<string | null>(null);
  const [extrasMenuOpen, setExtrasMenuOpen] = useState(false);
  const trailerBubbleRef = useRef<HTMLDivElement | null>(null);
  const extrasBubbleRef = useRef<HTMLDivElement | null>(null);
  const [addCastOpen, setAddCastOpen] = useState(false);
  const [addLinkOpen, setAddLinkOpen] = useState(false);
  const [addRelatedOpen, setAddRelatedOpen] = useState(false);
  const [activeVolumeId, setActiveVolumeId] = useState<string | null>(null);
  const [volumeDateLabel, setVolumeDateLabel] = useState<string | null>(null);
  const [refreshBio, setRefreshBio] = useState(true);
  const [metadataFetching, setMetadataFetching] = useState(false);
  const [pullMissingBusy, setPullMissingBusy] = useState(false);
  const [pullMissingStatus, setPullMissingStatus] = useState("");
  useEffect(() => {
    if (!pullMissingStatus) return;
    const t = window.setTimeout(() => setPullMissingStatus(""), 3200);
    return () => window.clearTimeout(t);
  }, [pullMissingStatus]);
  useEffect(() => {
    setOverviewDescExpanded(false);
    setVolumeDateLabel(null);
    setActiveVolumeId(null);
    setCastTab(
      variant === "film" || variant === "book" ? "characters" : "lineup"
    );
  }, [subseriesId, variant]);

  useEffect(() => {
    setCastGlassMin(0);
  }, [subseriesId]);

  // Rank Best Books / Best Games by leaf visits (MRU), same idea as gamesRecent.
  useEffect(() => {
    const id = (subseriesId || "").trim();
    if (!id) return;
    if (isBook) pushRecentBookId(id);
    if (isGame) pushRecentGameId(id);
  }, [subseriesId, isBook, isGame]);

  const leafActivityRef = useRef<string | null>(null);
  useEffect(() => {
    leafActivityRef.current = null;
  }, [subseriesId]);

  useLayoutEffect(() => {
    if (tab !== "overview") return;
    const el = castGlassRef.current;
    if (!el) return;
    // Measure natural height without the applied minHeight so tab switches
    // cannot ratchet the glass taller forever.
    const prevMin = el.style.minHeight;
    el.style.minHeight = "0px";
    const h = Math.ceil(el.getBoundingClientRect().height);
    el.style.minHeight = prevMin;
    if (h > 0) setCastGlassMin((prev) => Math.max(prev, h));
  }, [tab, castTab, overview?.cast, subseriesId]);

  const loadCard = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const key = cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame);
    const cached = getCachedLeafPage(key);
    const seededSibling =
      siblingsRef.current.find((s) => matchSubseriesLeaf(s, subseriesId)) ||
      null;
    if (cached) {
      setOverview(cached.overview);
      setCard(cached.card);
      setDetail(cached.detail);
      setSiblings(cached.siblings);
      setFilmVersions(cached.filmVersions || []);
      setFilmHasVideo(Boolean(cached.filmHasVideo));
      setTrailerUrl(cached.trailerUrl ?? null);
      setTrailerItems(cached.trailerItems ?? []);
      setExtraVideos(cached.extraVideos ?? []);
      setFilmOpenUrl(cached.filmOpenUrl ?? null);
      setWorkName(cached.workName ?? null);
      setLoading(false);
    } else {
      // Keep prior siblings for neighbor seeding; paint seeded leaf chrome early.
      if (seededSibling) {
        setCard(seededSibling);
        void preloadImages(leafArtUrls({ card: seededSibling }));
      }
      setLoading(true);
    }
    setError(null);
    const stillCurrent = () => seq === loadSeqRef.current;
    try {
      if (isGame) {
        const orientation = stackedRef.current ? "landscape" : "portrait";
        /* Kick remote videos immediately; resolve folder path after game detail. */
        const gameDetailP = fetchGamesGame(subseriesId);
        const remoteP = gameDetailP.then((gd) => {
          const path = gd.folder_path || "";
          return path ? fetchMoviesRemote(path).catch(() => null) : null;
        });
        const [gameOv, gameDetail, workOv, remote] = await Promise.all([
          fetchGamesGameOverview(subseriesId, orientation),
          gameDetailP,
          fetchGamesFranchiseOverview(franchiseId, orientation).catch(() => null),
          remoteP,
        ]);
        if (!stillCurrent()) return;
        const folder = filmDetailToFolder(gameDetail as MoviesFilmDetail);
        const provisionalCard = filmCardToSubseries(gameDetail as MoviesFilmCard);
        const gameList = (
          (workOv as (SeriesOverview & { games?: MoviesFilmCard[] }) | null)
            ?.games ||
          workOv?.films ||
          workOv?.subseries ||
          (gameOv as SeriesOverview & { games?: MoviesFilmCard[] }).games ||
          []
        ) as (MoviesFilmCard | SeriesSubseriesCard)[];
        const list = gameList.length
          ? gameList.map(filmCardToSubseries)
          : [provisionalCard];
        const found =
          list.find((item) => item.id === gameDetail.id || item.id === subseriesId) ||
          provisionalCard;

        let nextTrailer: string | null = null;
        let nextTrailerItems: SeriesEpisodeItem[] = [];
        let nextExtras: SeriesEpisodeItem[] = [];
        if (remote?.links) {
          const trailers = remote.links.filter(
            (l) => (l.role || "").toLowerCase() === "trailer"
          );
          const extras = remote.links.filter(
            (l) => (l.role || "").toLowerCase() === "extra"
          );
          nextTrailer = trailers[0]?.url?.trim() || null;
          nextTrailerItems = trailers.map((l, i) => ({
            id: `game-trailer-${i}`,
            number: i + 1,
            title: l.title || `Trailer ${i + 1}`,
            play_path: null,
            open_url: l.url || null,
            open_mode: "tab" as const,
            kind: "extra" as const,
          }));
          nextExtras = extras.map((l, i) => ({
            id: `game-extra-${i}`,
            number: i + 1,
            title: l.title || `Extra ${i + 1}`,
            play_path: null,
            open_url: l.url || null,
            open_mode: "tab" as const,
            kind: "extra" as const,
          }));
        }

        const nextOverview = {
          ...gameOv,
          rom_bytes:
            (gameDetail as { rom_bytes?: number | null }).rom_bytes ??
            (gameOv as { rom_bytes?: number | null }).rom_bytes,
          rom_filename:
            (gameDetail as { rom_filename?: string | null }).rom_filename ??
            (gameOv as { rom_filename?: string | null }).rom_filename,
          open_mode:
            (gameDetail as { open_mode?: string | null }).open_mode ??
            (gameOv as { open_mode?: string | null }).open_mode,
        } as SeriesOverview;
        const nextWorkName =
          (gameOv as { work_name?: string | null }).work_name ||
          gameDetail.work_name ||
          workOv?.name ||
          franchiseName ||
          null;
        await preloadImages(
          leafArtUrls({ card: found, detail: folder, overview: nextOverview })
        );
        if (!stillCurrent()) return;
        setOverview(nextOverview);
        setCard(found);
        setDetail(folder);
        setSiblings(list);
        setFilmVersions([]);
        setFilmHasVideo(
          Boolean(
            gameDetail.open_url ||
              (gameOv as { open_url?: string | null }).open_url ||
              (gameOv as { has_rom?: boolean }).has_rom
          )
        );
        setFilmOpenUrl(
          (gameDetail.open_url as string | null | undefined) ||
            (gameOv as { open_url?: string | null }).open_url ||
            null
        );
        setTrailerUrl(nextTrailer);
        setTrailerItems(nextTrailerItems);
        setExtraVideos(nextExtras);
        setWorkName(nextWorkName);
        setCachedLeafPage(key, {
          overview: gameOv as SeriesOverview,
          card: found,
          detail: folder,
          siblings: list,
          filmVersions: [],
          filmHasVideo: Boolean(gameDetail.open_url),
          filmOpenUrl: gameDetail.open_url || null,
          trailerUrl: nextTrailer,
          trailerItems: nextTrailerItems,
          extraVideos: nextExtras,
          workName: nextWorkName,
        });
        return;
      }
      if (isFilm) {
        const orientation = stackedRef.current ? "landscape" : "portrait";
        const workOvP = (isBook
          ? fetchBooksFranchiseOverview(franchiseId, orientation)
          : fetchMoviesFranchiseOverview(franchiseId, orientation)
        ).catch(() => null);
        const [filmOvMaybe, filmDetailMaybe] = await Promise.all([
          (isBook
            ? fetchBooksBookOverview(subseriesId, orientation)
            : fetchMoviesFilmOverview(subseriesId, orientation)
          ).catch(() => null),
          isBook
            ? fetchBooksBook(subseriesId).catch(() => null)
            : fetchMoviesFilm(subseriesId).catch(() => null),
        ]);
        let filmList: (MoviesFilmCard | SeriesSubseriesCard)[] = [];
        let filmDetail = filmDetailMaybe;
        let filmOv = filmOvMaybe;
        if (!filmDetail) {
          const workOv = await workOvP;
          filmList = (workOv?.films || workOv?.subseries || []) as (
            | MoviesFilmCard
            | SeriesSubseriesCard
          )[];
          if (isBook) {
            const hit = filmList.find(
              (s) =>
                s.id === subseriesId ||
                slugMatch(s.title || "", subseriesId) ||
                slugMatch(
                  "name" in s && typeof s.name === "string" ? s.name : "",
                  subseriesId
                )
            );
            if (hit?.id) {
              filmDetail = await fetchBooksBook(hit.id);
              if (!filmOv) {
                filmOv = await fetchBooksBookOverview(hit.id, orientation).catch(
                  () => null
                );
              }
            }
          } else {
            const hit = filmList.find(
              (s) =>
                s.id === subseriesId ||
                slugMatch(s.title || "", subseriesId) ||
                slugMatch(
                  "name" in s && typeof s.name === "string" ? s.name : "",
                  subseriesId
                )
            );
            if (hit?.id && hit.id !== subseriesId) {
              const [resolvedDetail, resolvedOv] = await Promise.all([
                fetchMoviesFilm(hit.id),
                fetchMoviesFilmOverview(hit.id, orientation).catch(() => null),
              ]);
              filmDetail = resolvedDetail;
              filmOv = resolvedOv || filmOv;
            }
          }
        }
        if (!filmDetail) {
          throw new Error(isBook ? "Book not found" : "Film not found");
        }
        const resolvedLeafId = filmDetail.id;
        if (resolvedLeafId) {
          rememberLeafSlug(
            isBook ? "books" : "movies",
            franchiseId,
            filmDetail.title || subseriesId,
            resolvedLeafId
          );
        }

        const folder = filmDetailToFolder(filmDetail);
        const nextVersions =
          filmDetail.versions ||
          (filmDetail as { volumes?: typeof filmDetail.versions }).volumes ||
          filmOv?.versions ||
          (filmOv as { volumes?: typeof filmDetail.versions } | null)?.volumes ||
          [];
        const nextTrailer =
          filmDetail.trailer_url ??
          (filmOv as { trailer_url?: string | null } | null)?.trailer_url ??
          null;
        const nextOpenUrl =
          (
            filmDetail.open_url ||
            nextVersions[0]?.file_url ||
            nextVersions[0]?.open_url ||
            null
          )?.trim() || null;
        const nextHasVideo = Boolean(
          filmDetail.has_video ||
            (filmOv as { has_video?: boolean } | null)?.has_video ||
            nextVersions.length ||
            nextOpenUrl ||
            (filmDetail as { has_pdf?: boolean }).has_pdf
        );
        const remoteExtras = (filmDetail.extras || []).map((ep) => ({
          ...ep,
          open_url: ep.open_url || null,
          play_path: ep.play_path || null,
        }));
        const provisionalCard = filmCardToSubseries({
          id: filmDetail.id,
          title: filmDetail.title,
          date_iso: filmDetail.date_iso,
          display_date: filmDetail.display_date ?? null,
          folder_path: filmDetail.folder_path,
          cover_url: filmDetail.cover_url,
          logo_url: filmDetail.logo_url ?? null,
          icon_url: filmDetail.icon_url ?? null,
          badge_url: filmDetail.badge_url ?? null,
          version_count: filmDetail.versions?.length || 1,
          has_gallery: filmDetail.has_gallery,
          ...(("hub_title" in filmDetail &&
          (filmDetail as { hub_title?: string }).hub_title)
            ? { hub_title: (filmDetail as { hub_title?: string }).hub_title }
            : {}),
        } as MoviesFilmCard);

        const workOv = await workOvP;
        if (!stillCurrent()) return;
        if (!filmList.length) {
          filmList = (workOv?.films || workOv?.subseries || []) as (
            | MoviesFilmCard
            | SeriesSubseriesCard
          )[];
        }
        const list = filmList.length
          ? filmList.map(filmCardToSubseries)
          : [provisionalCard];
        const found =
          list.find((s) => s.id === subseriesId || s.id === filmDetail!.id) ||
          provisionalCard;
        // Never replace a film leaf overview with the franchise overview (blinks UI).
        const nextOverview = filmOv || null;
        const nextWorkName =
          filmDetail.work?.name ||
          filmOv?.work?.name ||
          workOv?.name ||
          franchiseName ||
          null;

        await preloadImages(
          leafArtUrls({
            card: found,
            detail: folder,
            overview: nextOverview,
          })
        );
        if (!stillCurrent()) return;
        if (nextOverview) {
          setOverview(nextOverview);
        } else {
          setOverview(null);
        }
        setCard(found);
        setDetail(folder);
        setFilmVersions(nextVersions);
        setFilmHasVideo(nextHasVideo);
        setTrailerUrl(nextTrailer);
        setFilmOpenUrl(nextOpenUrl);
        if (isFilm && remoteExtras.length) {
          setExtraVideos(remoteExtras);
        }
        setSiblings(list);
        setWorkName(nextWorkName);
        setCachedLeafPage(key, {
          overview: nextOverview,
          card: found,
          detail: folder,
          siblings: list,
          filmVersions: nextVersions,
          filmHasVideo: nextHasVideo,
          trailerUrl: nextTrailer,
          filmOpenUrl: nextOpenUrl,
          workName: nextWorkName,
        });
        return;
      }

      const showsP = fetchSeriesFranchiseShows(franchiseId).catch(() => ({
        items: [] as Awaited<
          ReturnType<typeof fetchSeriesFranchiseShows>
        >["items"],
      }));
      const overviewP = fetchSeriesOverview(franchiseId).catch(() => null);
      const shows = await showsP;
      if (!stillCurrent()) return;
      const fromShows: SeriesSubseriesCard[] = (shows.items || [])
        .filter((s) => s.folder_path)
        .map((s) => ({
          id: s.id,
          title: s.title,
          date_iso: s.date_iso ?? null,
          display_date: s.display_date,
          folder_path: s.folder_path!,
          cover_url: s.cover_url ?? null,
          logo_url: (s as { logo_url?: string | null }).logo_url ?? null,
          icon_url: (s as { icon_url?: string | null }).icon_url ?? null,
          badge_url: (s as { badge_url?: string | null }).badge_url ?? null,
          season_count: s.season_count ?? 0,
          has_gallery: Boolean(
            (s as { has_gallery?: boolean }).has_gallery
          ),
          official: (s as { official?: boolean }).official,
        }));
      const foundEarly =
        fromShows.find((s) => matchSubseriesLeaf(s, subseriesId)) ||
        (seededSibling?.folder_path ? seededSibling : null);
      let ov: Awaited<ReturnType<typeof fetchSeriesOverview>> = null;
      let folder: SeriesFolderDetail | null = null;
      if (foundEarly?.folder_path) {
        [ov, folder] = await Promise.all([
          overviewP,
          fetchSeriesFolder(foundEarly.folder_path),
        ]);
      } else {
        ov = await overviewP;
      }
      if (!stillCurrent()) return;
      const nextWorkName = franchiseName || ov?.name || null;
      const fromOverview = (ov?.subseries || []) as SeriesSubseriesCard[];
      const list = fromOverview.length
        ? fromOverview
        : fromShows.length
          ? fromShows
          : seededSibling
            ? [seededSibling]
            : [];
      const found =
        foundEarly ||
        list.find((s) => matchSubseriesLeaf(s, subseriesId)) ||
        seededSibling;
      if (!found?.folder_path) {
        // Soft recover: open the franchise hub instead of an alarming dead-end.
        if (onNavigate) {
          onNavigate({
            subseriesId: undefined,
            seasonId: undefined,
            section: "overview",
            overviewTab: "about",
          });
          return;
        }
        setError("This entry could not be opened. Try the franchise page.");
        setCard(null);
        setDetail(null);
        return;
      }
      rememberLeafSlug("series", franchiseId, found.title || subseriesId, found.id);
      if (!folder) {
        folder = await fetchSeriesFolder(found.folder_path);
      }
      if (!stillCurrent()) return;
      await preloadImages(
        leafArtUrls({ card: found, detail: folder, overview: ov })
      );
      if (!stillCurrent()) return;
      setOverview(ov);
      setFilmVersions([]);
      setFilmHasVideo(false);
      setTrailerUrl(null);
      setTrailerItems([]);
      setFilmOpenUrl(null);
      setWorkName(nextWorkName);
      setSiblings(list.length ? list : [found]);
      setCard(found);
      setDetail(folder);
      setCachedLeafPage(key, {
        overview: ov,
        card: found,
        detail: folder,
        siblings: list.length ? list : [found],
        filmVersions: [],
        filmHasVideo: false,
        trailerUrl: null,
        workName: nextWorkName,
      });
    } catch (e) {
      if (!stillCurrent()) return;
      if (e instanceof Error && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : String(e));
      if (!cached && !seededSibling) {
        setCard(null);
        setDetail(null);
      }
    } finally {
      if (stillCurrent()) setLoading(false);
    }
  }, [franchiseId, subseriesId, rescanTick, isFilm, isGame, franchiseName, onNavigate]);

  useEffect(() => {
    void loadCard();
  }, [loadCard]);

  useEffect(() => {
    beginArtistPageSession(userId);
  }, [userId]);

  useEffect(() => {
    const routeFranchiseId =
      (overview?.slug || franchiseId).trim() || franchiseId;
    if (isGame) {
      const gamesSection = tabToSection(tab) as import("../../gamesRoute").GamesSection;
      pushGamesRoute(
        {
          franchiseId: routeFranchiseId,
          franchiseName: franchiseName || undefined,
          gameId: subseriesId,
          gameTitle: overview?.name || detail?.title || card?.title || undefined,
          section: gamesSection,
          overviewTab: tab === "overview" ? overviewTab : undefined,
          universeId,
        },
        true
      );
      return;
    }
    if (isBook) {
      const moviesSection = tabToSection(tab);
      const section: import("../../booksRoute").BooksSection =
        moviesSection === "series"
          ? "overview"
          : (moviesSection as import("../../booksRoute").BooksSection);
      pushBooksRoute(
        {
          franchiseId: routeFranchiseId,
          franchiseName: franchiseName || undefined,
          bookId: subseriesId,
          bookTitle:
            overview?.name || detail?.title || card?.title || undefined,
          section,
          overviewTab: tab === "overview" ? overviewTab : undefined,
          universeId,
        },
        true
      );
      return;
    }
    if (isFilm) {
      const moviesSection = tabToSection(tab);
      const section: MoviesSection =
        moviesSection === "episodes" || moviesSection === "series"
          ? "overview"
          : (moviesSection as MoviesSection);
      const leafTitle =
        overview?.name || detail?.title || card?.title || undefined;
      const workName =
        franchiseName ||
        (overview as { work?: { name?: string | null } } | null)?.work?.name ||
        undefined;
      pushMoviesRoute(
        {
          franchiseId: routeFranchiseId,
          franchiseName: workName,
          filmId: subseriesId,
          filmTitle: leafTitle,
          section,
          overviewTab: tab === "overview" ? overviewTab : undefined,
          universeId,
        },
        true
      );
      return;
    }
    pushSeriesRoute(
      {
        franchiseId: routeFranchiseId,
        franchiseName: franchiseName || undefined,
        subseriesId,
        subseriesTitle: detail?.title || card?.title || undefined,
        seasonId,
        section: tabToSection(tab),
        overviewTab: tab === "overview" ? overviewTab : undefined,
        universeId,
      },
      true
    );
  }, [
    franchiseId,
    overview?.slug,
    franchiseName,
    subseriesId,
    seasonId,
    tab,
    isFilm,
    isBook,
    isGame,
    universeId,
    overviewTab,
    overview?.name,
    detail?.title,
    card?.title,
  ]);

  const seasons: SeriesSeasonCard[] = useMemo(
    () => detail?.seasons || [],
    [detail]
  );

  const localMovies: SeriesEpisodeItem[] = useMemo(
    () => detail?.movies || [],
    [detail]
  );

  const rootEpisodes: SeriesEpisodeItem[] = useMemo(
    () => detail?.episodes || [],
    [detail]
  );

  const isVideoCollection = detail?.content_kind === "video_collection";

  const leafFolderPath = detail?.folder_path || "";
  const ownershipModule: LeafOwnershipModule = isGame
    ? "games"
    : isBook
      ? "books"
      : variant === "film"
        ? "movies"
        : "series";
  const [leafOwned, setLeafOwned] = useState(false);
  const [leafSigned, setLeafSigned] = useState(false);
  const [signedGalleryNudge, setSignedGalleryNudge] = useState(false);

  useEffect(() => {
    if (!leafFolderPath || !userId) {
      setLeafOwned(false);
      setLeafSigned(false);
      return;
    }
    let cancelled = false;
    void fetchLeafOwnershipStatus(ownershipModule, leafFolderPath)
      .then((s) => {
        if (cancelled) return;
        setLeafOwned(Boolean(s.owned));
        setLeafSigned(Boolean(s.signed));
      })
      .catch(() => {
        if (!cancelled) {
          setLeafOwned(false);
          setLeafSigned(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [leafFolderPath, ownershipModule, userId]);

  useEffect(() => {
    if (!leafFolderPath || isBook || isFilm) {
      setEpisodeTags(null);
      setEpisodeTagFilter(null);
      return;
    }
    let cancelled = false;
    void fetchSeriesEpisodeTags(leafFolderPath)
      .then((data) => {
        if (!cancelled) setEpisodeTags(data);
      })
      .catch(() => {
        if (!cancelled) setEpisodeTags(null);
      });
    return () => {
      cancelled = true;
    };
  }, [leafFolderPath, isBook, isFilm]);

  useEffect(() => {
    setEpisodeTagFilter(null);
  }, [leafFolderPath]);

  const tagsByEpisode = episodeTags?.by_episode || {};
  const leafTagSuggestions = useMemo(
    () => (episodeTags?.tags || []).map((t) => t.label),
    [episodeTags]
  );

  const handleEpisodeTagsChange = useCallback(
    (episodeId: string, tags: string[]) => {
      if (!leafFolderPath || !isAdmin) return;
      void putSeriesEpisodeTags({
        path: leafFolderPath,
        episode_id: episodeId,
        tags,
      })
        .then((data) => {
          setEpisodeTags(data);
          if (
            episodeTagFilter &&
            !data.tags.some(
              (t) =>
                t.label.toLowerCase() === episodeTagFilter.toLowerCase()
            )
          ) {
            setEpisodeTagFilter(null);
          }
        })
        .catch((e) => {
          window.alert(e instanceof Error ? e.message : String(e));
        });
    },
    [leafFolderPath, isAdmin, episodeTagFilter]
  );


  // Default expand season 1 (first); collapse others. URL seasonId wins once.
  useEffect(() => {
    if (!seasons.length) {
      setExpandedSeasonId(null);
      return;
    }
    if (seasonId && seasons.some((s) => s.id === seasonId)) {
      setExpandedSeasonId(seasonId);
      return;
    }
    setExpandedSeasonId((prev) => {
      if (prev && seasons.some((s) => s.id === prev)) return prev;
      return seasons[0]?.id ?? null;
    });
  }, [seasons, seasonId]);

  // Prefetch episodes for all seasons (collapsed headers still need counts)
  useEffect(() => {
    let cancelled = false;
    const toSeed: Record<string, SeriesEpisodeItem[]> = {};
    for (const s of seasons) {
      if (
        Array.isArray(s.episodes) &&
        s.episodes.length &&
        !seasonEpisodes[s.id]
      ) {
        toSeed[s.id] = s.episodes;
      }
    }
    if (Object.keys(toSeed).length) {
      setSeasonEpisodes((prev) => ({ ...prev, ...toSeed }));
    }
    const missing = seasons.filter(
      (s) =>
        !seasonEpisodes[s.id] &&
        !toSeed[s.id] &&
        Boolean(s.folder_path)
    );
    if (!missing.length) return;
    void Promise.all(
      missing.map(async (s) => {
        try {
          const d = await fetchSeriesFolder(s.folder_path!);
          return [s.id, d.episodes || []] as const;
        } catch {
          return [s.id, [] as SeriesEpisodeItem[]] as const;
        }
      })
    ).then((pairs) => {
      if (cancelled) return;
      setSeasonEpisodes((prev) => {
        const next = { ...prev };
        for (const [id, eps] of pairs) next[id] = eps;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [seasons, seasonEpisodes]);

  const activeSeason = useMemo(
    () => seasons.find((s) => s.id === expandedSeasonId) || null,
    [seasons, expandedSeasonId]
  );

  const baseCoverFront =
    detail?.cover_url || card?.cover_url || overview?.cover_url || null;
  const baseCoverBanner = detail?.banner_url || baseCoverFront;
  const baseCoverBack = detail?.cover_back_url || baseCoverFront;
  const baseCover = baseCoverFront;

  const onEpisodesTab = tab === "episodes";

  const panelCoverUrl = onEpisodesTab
    ? focusCoverUrl ||
      activeSeason?.portrait_url ||
      activeSeason?.cover_url ||
      baseCoverFront
    : baseCoverFront;

  const panelCoverBack =
    onEpisodesTab
      ? activeSeason?.cover_back_url || detail?.cover_back_url || null
      : detail?.cover_back_url || null;

  /** Wide art for mobile stacked banner panel: Banner → Landscape → Portrait. */
  const panelBannerUrl = onEpisodesTab
    ? focusBgUrl ||
      activeSeason?.banner_url ||
      activeSeason?.landscape_url ||
      activeSeason?.portrait_url ||
      activeSeason?.cover_url ||
      baseCoverBanner ||
      baseCoverFront
    : baseCoverBanner || baseCoverFront;

  const panelArtUrl = stacked ? panelBannerUrl : panelCoverUrl;
  const flipFrontUrl = panelArtUrl;
  const flipBackUrl =
    panelCoverBack && panelCoverBack !== flipFrontUrl ? panelCoverBack : null;
  const canFlipCover = Boolean(flipFrontUrl && flipBackUrl);

  useEffect(() => {
    setCoverFlipped(false);
  }, [flipFrontUrl, flipBackUrl, subseriesId]);

  const bgCoverUrl = onEpisodesTab
    ? focusBgUrl ||
      activeSeason?.landscape_url ||
      activeSeason?.banner_url ||
      activeSeason?.portrait_url ||
      activeSeason?.cover_url ||
      baseCoverBack
    : baseCoverBack;

  const seasonLogoUrl =
    onEpisodesTab &&
    activeSeason &&
    !moviesExpanded &&
    !extrasExpanded
      ? activeSeason.logo_url || null
      : null;

  const hideSubseriesTitle =
    onEpisodesTab &&
    Boolean(activeSeason || moviesExpanded || extrasExpanded);

  useEffect(() => {
    // Reset focused cover when subseries changes; hydrate from cache when present
    const cached = getCachedLeafPage(
      cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
    );
    setFocusCoverUrl(null);
    setFocusBgUrl(null);
    setMoviesExpanded(false);
    setGamePlatform("all");
    const mediaKey = cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame);
    const cachedMedia = getCachedLeafMedia(mediaKey);
    if (cachedMedia) {
      setMovieCards(cachedMedia.movieCards);
      setSeriesCards(cachedMedia.seriesCards ?? []);
      setAudioCards(cachedMedia.audioCards);
      setLibraryCards(cachedMedia.libraryCards);
      setGameCards(cachedMedia.gameCards);
      setMediaLoading(false);
      setMediaReady(true);
    } else {
      setMediaReady(false);
    }
    setSeasonEpisodes({});
    // Keep painted background when hydrating from cache (avoids a blank blink).
    if (!cached) {
      setBgLayers({});
    }
    setOpeningVideos([]);
    setEndingVideos([]);
    setMoreInfoOpen(false);
    setTrailerEditorOpen(false);
    setExtrasMenuOpen(false);
    setTrailersMenuOpen(false);
    if (cached) {
      setOverview(cached.overview);
      setCard(cached.card);
      setDetail(cached.detail);
      setSiblings(cached.siblings);
      setFilmVersions(cached.filmVersions || []);
      setFilmHasVideo(Boolean(cached.filmHasVideo));
      setTrailerUrl(cached.trailerUrl ?? null);
      setTrailerItems(cached.trailerItems ?? []);
      setExtraVideos(cached.extraVideos ?? []);
      setFilmOpenUrl(cached.filmOpenUrl ?? null);
      setWorkName(cached.workName ?? null);
      setLoading(false);
    } else {
      // Keep prior leaf + siblings painted for neighbor seeding until loadCard swaps.
      // Clearing here caused soft-recover / "Application not running" on Super→DB.
      setFilmVersions([]);
      setFilmHasVideo(false);
      setTrailerUrl(null);
      setTrailerItems([]);
      setExtraVideos([]);
      setFilmOpenUrl(null);
      setLoading(true);
    }
  }, [subseriesId, franchiseId, isFilm, isGame]);

  useEffect(() => {
    if (rescanTick === 0) return;
    setSeasonEpisodes({});
    setMediaReady(false);
  }, [rescanTick]);

  useEffect(() => {
    const path = detail?.folder_path || card?.folder_path;
    if (!path || isFilm || isBook) {
      if (!isFilm) {
        setExtraVideos([]);
        setOpeningVideos([]);
        setEndingVideos([]);
      }
      return;
    }
    let cancelled = false;
    void fetchSeriesFolderExtras(path)
      .then((data) => {
        if (cancelled) return;
        setOpeningVideos(data.openings || []);
        setEndingVideos(data.endings || []);
        setExtraVideos(data.extras || []);
      })
      .catch(() => {
        if (cancelled) return;
        setExtraVideos([]);
        setOpeningVideos([]);
        setEndingVideos([]);
      });
    return () => {
      cancelled = true;
    };
  }, [detail?.folder_path, card?.folder_path, rescanTick, isFilm, isBook]);

  useEffect(() => {
    if (tab !== "episodes") {
      setFocusCoverUrl(null);
      setFocusBgUrl(null);
      setMoviesExpanded(false);
    }
  }, [tab]);

  useEffect(() => {
    if (!bgCoverUrl) {
      setBgLayers({});
      return;
    }
    setBgLayers((prev) => {
      if (prev.current === bgCoverUrl) return prev;
      return { current: bgCoverUrl, outgoing: prev.current };
    });
    const t = window.setTimeout(() => {
      setBgLayers((s) => ({ current: s.current, outgoing: undefined }));
    }, 360);
    return () => window.clearTimeout(t);
  }, [bgCoverUrl]);

  // Prefer leaf cover for theme (not franchise overview art). Keep in sync with
  // the left-panel image, including season focus on the Episodes tab.
  const themeSampleUrl =
    (onEpisodesTab
      ? focusCoverUrl ||
        activeSeason?.portrait_url ||
        activeSeason?.cover_url ||
        null
      : null) ||
    detail?.cover_url ||
    detail?.portrait_url ||
    card?.cover_url ||
    panelArtUrl ||
    null;

  useEffect(() => {
    if (!themeSampleUrl || isPlaybackThemeActive()) return;
    let cancelled = false;
    void colorsFromImageUrl(themeSampleUrl).then((c) => {
      if (cancelled || !c || isPlaybackThemeActive()) return;
      applyMediaTheme(c, userId);
    });
    return () => {
      cancelled = true;
    };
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
    if (universeId == null) {
      setUniverseInfo(null);
      setUniverseCards([]);
      return;
    }
    let cancelled = false;
    void Promise.all([
      fetchUniverse(universeId).catch(() => null),
      fetchUniverseCards(universeId).catch(() => ({ items: [] as UniverseCard[] })),
    ]).then(([uni, cards]) => {
      if (cancelled) return;
      setUniverseInfo(uni);
      setUniverseCards(cards?.items || []);
    });
    return () => {
      cancelled = true;
    };
  }, [universeId]);

  useEffect(() => {
    let cancelled = false;
    setLeafUniversesReady(false);
    const module = isGame ? "games" : isBook ? "books" : isFilm ? "movies" : "series";
    void lookupUniverse(module, franchiseId, subseriesId)
      .then((res) => {
        if (cancelled) return;
        const many = res.universes?.length
          ? res.universes
          : res.universe
            ? [res.universe]
            : [];
        setLeafUniverses(many);
        setLeafUniversesReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setLeafUniverses([]);
          setLeafUniversesReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isFilm, isBook, isGame, franchiseId, subseriesId]);

  useEffect(() => {
    const bandId = overview?.music_band_id;
    if (!bandId) {
      setBandOverview(null);
      return;
    }
    let cancelled = false;
    void fetchBandOverview(bandId)
      .then((ov) => {
        if (!cancelled) setBandOverview(ov);
      })
      .catch(() => {
        if (!cancelled) setBandOverview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [overview?.music_band_id]);

  const overviewDate = (
    overview as (SeriesOverview & { date_iso?: string | null }) | null
  )?.date_iso;
  const lineupMembers = useMemo<LineupMember[]>(() => {
    const releaseDate =
      detail?.date_iso ||
      card?.date_iso ||
      overviewDate ||
      null;
    return lineupForReleaseDate(bandOverview?.lineup, releaseDate);
  }, [
    bandOverview?.lineup,
    card?.date_iso,
    detail?.date_iso,
    overviewDate,
  ]);

  const hasArtistLineup = Boolean(
    overview?.music_band_id && lineupMembers.length
  );
  const hasCharacters = Boolean(
    (overview?.cast?.characters || overview?.cast?.animated || []).length
  );
  const hasStaff = Boolean(
    (overview?.cast?.staff || overview?.cast?.people || []).length
  );
  const showCastBlock = hasArtistLineup || hasCharacters || hasStaff;

  const bandLineupPending = Boolean(overview?.music_band_id && !bandOverview);

  useEffect(() => {
    if (bandLineupPending) return;
    // Wait until cast payload has settled — otherwise we jump lineup → staff
    // before characters arrive and stick on Staff.
    if (!hasArtistLineup && !hasCharacters && !hasStaff) return;
    if (castTab === "lineup" && !hasArtistLineup) {
      setCastTab(hasCharacters ? "characters" : hasStaff ? "staff" : "characters");
    } else if (castTab === "characters" && !hasCharacters) {
      setCastTab(hasArtistLineup ? "lineup" : hasStaff ? "staff" : "characters");
    } else if (castTab === "staff" && !hasStaff) {
      setCastTab(hasArtistLineup ? "lineup" : "characters");
    } else if (
      (isFilm || isBook) &&
      castTab === "staff" &&
      hasCharacters &&
      !hasArtistLineup
    ) {
      // Prefer Characters on film/book leaves once data is ready.
      setCastTab("characters");
    }
  }, [
    castTab,
    hasArtistLineup,
    hasCharacters,
    hasStaff,
    bandLineupPending,
    isFilm,
    isBook,
  ]);

  const title =
    detail?.title || card?.title || (isFilm ? overview?.name || "" : "") || "";
  const scopedMeta = overview?.subseries_meta?.[subseriesId] ?? null;
  const dateLabel = isBook
    ? volumeDateLabel ||
      detail?.display_date ||
      card?.display_date ||
      formatTrackDate(detail?.date_iso || card?.date_iso) ||
      null
    : isFilm
    ? detail?.display_date ||
      card?.display_date ||
      formatTrackDate(detail?.date_iso || card?.date_iso) ||
      null
    : formatAirDateRange(
        detail?.date_iso || card?.date_iso,
        detail?.display_date || card?.display_date || null,
        scopedMeta?.activity_periods || overview?.activity_periods || []
      );

  const universeNav =
    universeId != null && universeCards.length > 1
      ? (() => {
          const idx = universeCards.findIndex(
            (c) =>
              (c.leaf_id || c.id) === subseriesId &&
              (c.franchise_id === franchiseId ||
                !c.franchise_id ||
                c.module === (isFilm ? "movies" : "series"))
          );
          const fallback = universeCards.findIndex(
            (c) => (c.leaf_id || c.id) === subseriesId
          );
          const cur = idx >= 0 ? idx : fallback >= 0 ? fallback : 0;
          const len = universeCards.length;
          return {
            prev: universeCards[(cur - 1 + len) % len]!,
            next: universeCards[(cur + 1) % len]!,
          };
        })()
      : null;

  const siblingIndex = siblings.findIndex((s) => s.id === subseriesId);
  const n = siblings.length;
  const i = siblingIndex >= 0 ? siblingIndex : 0;
  const prevSub = universeNav
    ? null
    : n > 1
      ? siblings[(i - 1 + n) % n]
      : null;
  const nextSub = universeNav
    ? null
    : n > 1
      ? siblings[(i + 1) % n]
      : null;

  const openUniverseCard = (c: UniverseCard) => {
    const leaf = c.leaf_id || c.id || "";
    const fid = c.franchise_id || franchiseId;
    const mod = c.module || (isFilm ? "movies" : "series");
    if (onOpenUniverseLeaf) {
      onOpenUniverseLeaf({
        module: mod === "movies" ? "movies" : "series",
        franchiseId: fid,
        leafId: leaf,
        title: c.title || c.name || undefined,
      });
      return;
    }
    onNavigate({
      franchiseId: fid,
      subseriesId: leaf,
      seasonId: undefined,
      section: "overview",
      universeId,
    });
  };

  const prevNeighbor = universeNav
    ? {
        label: universeNav.prev.title || universeNav.prev.name || "Previous",
        onClick: () => openUniverseCard(universeNav.prev),
      }
    : prevSub
      ? { label: prevSub.title, onClick: () => openSibling(prevSub.id) }
      : null;
  const nextNeighbor = universeNav
    ? {
        label: universeNav.next.title || universeNav.next.name || "Next",
        onClick: () => openUniverseCard(universeNav.next),
      }
    : nextSub
      ? { label: nextSub.title, onClick: () => openSibling(nextSub.id) }
      : null;

  const galleryPath = detail?.folder_path || card?.folder_path || "";

  useEffect(() => {
    if (!galleryPath) {
      setGalleryEmpty(true);
      setGallerySections([]);
      return;
    }
    let cancelled = false;
    setGalleryEmpty(false);
    const fetchGal = isBook
      ? fetchSeriesGallery
      : isFilm
        ? fetchMoviesGallery
        : fetchSeriesGallery;
    void fetchGal(galleryPath)
      .then((payload) => {
        if (cancelled) return;
        const items = payload?.items || [];
        const sections = payload?.sections || [];
        const count =
          items.length ||
          sections.reduce((n: number, s) => {
            let total = n + (Array.isArray(s.items) ? s.items.length : 0);
            for (const sub of s.subsections ?? []) {
              total += sub.items?.length ?? 0;
            }
            return total;
          }, 0);
        setGalleryEmpty(count === 0);
        if (sections.length) {
          setGallerySections(
            sections.map((s: { key?: string; label?: string }, i: number) => ({
              key: s.key || String(i),
              label: s.label || s.key || "Gallery",
            }))
          );
        }
      })
      .catch(() => {
        if (!cancelled) setGalleryEmpty(true);
      });
    return () => {
      cancelled = true;
    };
  }, [galleryPath, isFilm, isBook, isGame]);

  const openCoverArtworkViewer = async () => {
    if (!galleryPath) return;
    try {
      const payload = isBook
        ? await fetchSeriesGallery(galleryPath)
        : isFilm
        ? await fetchMoviesGallery(galleryPath)
        : await fetchSeriesGallery(galleryPath);
      const items: GalleryViewerItem[] = (payload.items || []).map((item) => ({
        id: item.id || item.url,
        url: item.url,
        caption: item.title || "",
      }));
      if (!items.length) return;
      let start = 0;
      if (flipFrontUrl) {
        const hit = items.findIndex(
          (it) =>
            it.url === flipFrontUrl ||
            /cover/i.test(it.caption) ||
            /front/i.test(it.caption)
        );
        if (hit >= 0) start = hit;
      }
      setCoverViewerItems(items);
      setCoverViewerIndex(start);
    } catch {
      /* ignore */
    }
  };

  const writers = scopedMeta?.writers ?? overview?.writers ?? [];
  const staffDirectors = (overview?.cast?.staff || overview?.cast?.people || [])
    .filter((m) =>
      (m.roles || []).some((r) => {
        const role = String(r).trim().toLowerCase();
        return role === "director" || role === "directors";
      })
    )
    .map((m) => (m.name || "").trim())
    .filter(Boolean);
  const metaDirectors =
    (overview as { directors?: string[] } | null)?.directors || [];
  const directors = staffDirectors.length ? staffDirectors : metaDirectors;
  const uniqueDirectors = directors.filter(
    (name, i) => directors.indexOf(name) === i
  );
  const creators =
    isGame
      ? ((overview as { developers?: string[] } | null)?.developers || [])
      : variant === "film"
      ? uniqueDirectors.length
        ? uniqueDirectors
        : writers
      : writers;
  // Series leaf About: prefer this leaf's genres, else franchise base — never
  // the multi-leaf rollup (sibling Adult Parody must not appear here).
  const genresRaw =
    scopedMeta?.genres != null
      ? scopedMeta.genres
      : isFilm || isBook || isGame
        ? overview?.genres ?? []
        : overview?.base_genres ?? [];
  const genres = (nsfwUnlocked
    ? genresRaw
    : genresRaw.filter(
        (g) => !isAdultGenreName(typeof g === "string" ? g : g?.name)
      )
  ).filter((g) => {
    const name = (typeof g === "string" ? g : g?.name || "").trim();
    return Boolean(name);
  });
  const primaryGenreName = useMemo(() => {
    const g0 = genres[0];
    if (!g0) return null;
    return typeof g0 === "string" ? g0 : g0?.name || null;
  }, [genres]);
  const wrappedActivityContext = useMemo(
    () => ({
      franchiseId: franchiseId || undefined,
      franchiseTitle: franchiseName || undefined,
      groupId: subseriesId || undefined,
      groupTitle:
        overview?.name ||
        detail?.title ||
        card?.title ||
        franchiseName ||
        undefined,
      vibeKey: primaryGenreName || undefined,
      vibeLabel: primaryGenreName || undefined,
    }),
    [
      franchiseId,
      franchiseName,
      subseriesId,
      overview?.name,
      detail?.title,
      card?.title,
      primaryGenreName,
    ]
  );

  // Books/Games Wrapped: one dated open per leaf visit (after title resolves).
  useEffect(() => {
    const id = (subseriesId || "").trim();
    if (!id || (!isBook && !isGame)) return;
    const title =
      overview?.name ||
      detail?.title ||
      card?.title ||
      franchiseName ||
      id;
    if (!title) return;
    const stamp = `${isBook ? "books" : "games"}:${id}`;
    if (leafActivityRef.current === stamp) return;
    leafActivityRef.current = stamp;
    const platform =
      isGame
        ? String(
            (overview as { platform?: string | null } | null)?.platform ||
              (detail as { platform?: string | null } | null)?.platform ||
              ""
          ).trim() || null
        : null;
    trackModuleActivity({
      module: isBook ? "books" : "games",
      entity_kind: isBook ? "book" : "game",
      entity_id: id,
      title,
      franchise_id: franchiseId || undefined,
      franchise_title: franchiseName || undefined,
      cover_url: baseCoverFront || undefined,
      vibe_key: isGame ? platform || primaryGenreName || undefined : primaryGenreName || undefined,
      vibe_label: isGame ? platform || primaryGenreName || undefined : primaryGenreName || undefined,
    });
  }, [
    subseriesId,
    isBook,
    isGame,
    overview?.name,
    detail?.title,
    card?.title,
    franchiseName,
    franchiseId,
    baseCoverFront,
    primaryGenreName,
    overview,
    detail,
  ]);

  const publishers = scopedMeta?.publishers ?? overview?.publishers ?? [];
  const publisherFallback = publishers[0] || "";
  const country = scopedMeta?.country ?? overview?.country;
  const languages = useMemo(() => {
    return [
      ...((scopedMeta?.languages ?? overview?.languages ?? []) as string[]),
    ];
  }, [scopedMeta?.languages, overview?.languages]);
  const overviewBio = isFilm || isGame
    ? overview?.bio ??
      scopedMeta?.bio ??
      (overview as { about?: { overview?: string } } | null)?.about?.overview
    : scopedMeta?.bio ?? overview?.bio;
  const languageOpts = useMemo(() => {
    const opts = overview?.language_options || [];
    const byCode = new Map(
      opts.map((o) => [o.code.toLowerCase(), o.label] as const)
    );
    for (const o of overview?.cast_languages || []) {
      if (o.code && !byCode.has(o.code.toLowerCase())) {
        byCode.set(o.code.toLowerCase(), o.label);
      }
    }
    const origin = (overview?.origin_language || "").toLowerCase();
    const ordered = [...languages];
    if (origin) {
      ordered.sort((a, b) => {
        const ao = a.toLowerCase() === origin ? 0 : 1;
        const bo = b.toLowerCase() === origin ? 0 : 1;
        return ao - bo;
      });
    }
    const mapped = ordered.map((code) => ({
      code,
      label: displayLanguageLabel(
        code,
        byCode.get(code.toLowerCase()) || code
      ),
    }));
    const withCast = mapped.filter((o) =>
      languageHasCharacterCast(
        overview?.cast || {},
        o.code,
        overview?.origin_language,
        isFilm ? "all" : subseriesId
      )
    );
    return withCast.length ? withCast : mapped;
  }, [
    languages,
    overview?.language_options,
    overview?.cast_languages,
    overview?.origin_language,
    overview?.cast,
    isFilm,
    subseriesId,
  ]);
  const storageScope = isFilm
    ? `film:${subseriesId}`
    : `sub:${franchiseId}:${subseriesId}`;

  const folderLogoState = useMemo(() => {
    const assets = detail?.logo_assets;
    if (
      assets &&
      (assets.default ||
        assets.any ||
        Object.keys(assets.variants || {}).length)
    ) {
      return resolveLanguageLogos(assets, languages);
    }
    return null;
  }, [detail?.logo_assets, languages]);

  const languagesSwitchable = languageOpts.length >= 2;

  const logoByLanguage = folderLogoState
    ? folderLogoState.logoByLanguage
    : overview?.logo_by_language || {};

  const [activeLanguage, setActiveLanguage] = useState<string | null>(null);

  useEffect(() => {
    if (!languageOpts.length) {
      setActiveLanguage(null);
      return;
    }
    const codes = languageOpts.map((o) => o.code);
    const stored = readStoredLanguage(storageScope);
    const match = stored
      ? codes.find((c) => c.toLowerCase() === stored.toLowerCase())
      : null;
    const origin = overview?.origin_language;
    const next =
      match ||
      (origin &&
      codes.some((c) => c.toLowerCase() === origin.toLowerCase())
        ? origin
        : codes[0]);
    setActiveLanguage(next);
  }, [storageScope, languageOpts, overview?.origin_language]);

  const selectLanguage = useCallback(
    (code: string) => {
      setActiveLanguage(code);
      writeStoredLanguage(storageScope, code);
    },
    [storageScope]
  );

  const distributor = useMemo(() => {
    const staff = overview?.cast?.staff || overview?.cast?.people || [];
    const origin = (overview?.origin_language || "").toLowerCase();
    const lang = (activeLanguage || origin || "").toLowerCase();
    const isOrigin = !lang || !origin || lang === origin;
    if (!isOrigin) {
      const dubHits = staff.filter((m) =>
        (m.roles || []).some(
          (r) => String(r).trim().toLowerCase() === "dub studio"
        )
      );
      const langHit =
        dubHits.find(
          (m) => (m.language || "").trim().toLowerCase() === lang
        ) || dubHits[0];
      if (langHit?.name) {
        const slug =
          langHit.name
            .trim()
            .toLowerCase()
            .replace(/&/g, "and")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "unknown";
        return {
          name: langHit.name,
          // Dub studios use label logos (assets/labels), not person photos.
          logo: `/api/assets/labels/${slug}.png`,
        };
      }
    }
    if (publisherFallback) {
      const slug = publisherFallback
        .trim()
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "unknown";
      return {
        name: publisherFallback,
        logo: `/api/assets/labels/${slug}.png`,
      };
    }
    return null;
  }, [
    overview?.cast?.staff,
    overview?.cast?.people,
    overview?.origin_language,
    activeLanguage,
    publisherFallback,
  ]);  const publisher = distributor?.name || "";

  const langLogo =
    (activeLanguage &&
      (logoByLanguage[activeLanguage] ||
        Object.entries(logoByLanguage).find(
          ([k]) => k.toLowerCase() === activeLanguage.toLowerCase()
        )?.[1])) ||
    null;

  const photocards: ReleasePhotocardSet | null = useMemo(() => {
    const pc = detail?.photocards;
    if (pc && (pc.portrait_front || pc.landscape_front)) {
      return {
        portrait_front: pc.portrait_front || null,
        portrait_back: pc.portrait_back || pc.portrait_front || null,
        landscape_front: pc.landscape_front || null,
        landscape_back: pc.landscape_back || pc.landscape_front || null,
        cover_only: Boolean(pc.cover_only),
        landscape_back_cover: Boolean(
          (pc as { landscape_back_cover?: boolean }).landscape_back_cover
        ),
      };
    }
    const eras = (overview?.eras || []) as Array<{
      portrait_url?: string | null;
      landscape_url?: string | null;
      cover_url?: string | null;
      banner_url?: string | null;
    }>;
    const portrait =
      eras.find((e) => e.portrait_url)?.portrait_url ||
      eras.find((e) => e.cover_url)?.cover_url ||
      null;
    const landscape =
      eras.find((e) => e.landscape_url)?.landscape_url ||
      eras.find((e) => e.banner_url)?.banner_url ||
      null;
    const front = portrait || landscape || panelCoverUrl || null;
    if (!front || front === DEFAULT_DISC_URL) return null;
    const landscapeBack =
      (landscape && landscape !== portrait ? landscape : null) ||
      eras.find((e) => e.banner_url)?.banner_url ||
      portrait ||
      front;
    return {
      portrait_front: portrait || front,
      portrait_back:
        activeSeason?.cover_back_url || portrait || front,
      landscape_front: landscape || null,
      landscape_back: landscapeBack,
      cover_only: !portrait && !landscape,
      landscape_back_cover: Boolean(
        landscapeBack && landscapeBack !== landscape
      ),
    };
  }, [
    detail?.photocards,
    overview?.eras,
    panelCoverUrl,
    activeSeason?.cover_back_url,
  ]);

  useLayoutEffect(() => {
    const top = overviewTopRef.current;
    const cards = overviewPhotocardsRef.current;
    if (stacked || mobileLandscape || tab !== "overview" || overviewTab !== "about") {
      top?.style.removeProperty("--overview-photocard-scale");
      return;
    }
    const measure = () => fitOverviewPhotocards(top, cards);
    const scheduleMeasure = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(measure);
      });
    };
    measure();
    if (!top) return;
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
      top?.style.removeProperty("--overview-photocard-scale");
    };
  }, [
    stacked,
    mobileLandscape,
    tab,
    overviewTab,
    loading,
    mediaReady,
    error,
    overview,
    photocards?.portrait_front,
    photocards?.landscape_front,
    overviewBio,
    workName,
    title,
    siblings.length,
    leafUniverses.length,
  ]);

  const relatedMovies = useMemo(
    () => toMediaCards(overview?.related?.movies || []),
    [overview]
  );

  // Prefetch media tabs so empty ones can be hidden — never mark ready with
  // unknown content (that flashes every section tab, then hides empties).
  useEffect(() => {
    if (!franchiseId) {
      setMediaReady(true);
      return;
    }
    // Wait until the leaf folder is known (or load finished with no path).
    if (!galleryPath) {
      if (!loading && (overview || card || detail)) {
        setMovieCards([]);
        setSeriesCards([]);
        setAudioCards([]);
        setLibraryCards([]);
        setGameCards([]);
        setMediaReady(true);
      }
      return;
    }
    if (!isFilm && !title) {
      return;
    }
    let cancelled = false;
    const mediaKey = cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame);
    const cachedMedia = getCachedLeafMedia(mediaKey);
    const hadCachedMedia = Boolean(cachedMedia) && rescanTick === 0;
    if (hadCachedMedia && cachedMedia) {
      setMovieCards(cachedMedia.movieCards);
      setSeriesCards(cachedMedia.seriesCards ?? []);
      setAudioCards(cachedMedia.audioCards);
      setLibraryCards(cachedMedia.libraryCards);
      setGameCards(cachedMedia.gameCards);
      setMediaLoading(false);
      setMediaReady(true);
      if (isFilm && !isBook) {
        const siblingCards = siblingFilmMediaCards(siblings, subseriesId);
        if (siblingCards.length) setMovieCards(siblingCards);
      }
    } else if (isFilm && !isBook) {
      // Instant MORE MOVIES / SERIES from already-loaded leaf data so tabs
      // don't wait on the heavy franchise overview rebuild.
      const siblingFilms = siblingFilmMediaCards(siblings, subseriesId);
      if (siblingFilms.length) setMovieCards(siblingFilms);
      const relatedSeries = overview?.related?.series || [];
      if (relatedSeries.length) {
        setSeriesCards(mapRelatedSeriesCards(relatedSeries));
      }
      if (siblingFilms.length || relatedSeries.length) {
        setMediaReady(true);
      }
    } else if (!isFilm && !isBook) {
      // Instant Movies/Books from leaf-filtered related (same speed as More Series).
      const instantMovies = filterCardsForSubseries(
        relatedMovies.map((m) => ({
          ...m,
          open_label: m.open_label || "Play video",
          open_mode: m.open_mode || (m.open_url ? ("tab" as const) : null),
        })),
        title,
        galleryPath
      );
      const instantBooks = filterCardsForSubseries(
        toMediaCards(
          (overview?.related?.books || []).map((it) => {
            const row = it as {
              id?: string;
              title?: string;
              name?: string;
              cover_url?: string | null;
              path?: string;
              folder_path?: string;
              open_url?: string | null;
              open_mode?: "tab" | "local" | null;
              open_label?: string | null;
            };
            return {
              ...row,
              path: row.path || row.folder_path,
              open_label: row.open_label || "Read",
              open_mode: row.open_mode || (row.open_url ? "tab" : null),
            };
          })
        ),
        title,
        galleryPath
      );
      const dedupeCardsByPath = (items: SeriesMediaCard[]) =>
        Array.from(
          new Map(items.map((item) => [item.path || item.id || item.title, item])).values()
        );
      if (instantMovies.length) {
        // Some related endpoints may return the same physical film leaf twice
        // with different IDs; dedupe by path first.
        const titleCf = title.trim().toLowerCase();
        const movieKey = (m: SeriesMediaCard) =>
          m.path || m.id || m.title || "";
        const score = (m: SeriesMediaCard) => {
          const t = (m.title || "").trim().toLowerCase();
          const nonGeneric = titleCf && t && t !== titleCf;
          // Heuristic: prefer non-generic titles (avoid "Dragon Ball GT" hub-titles)
          // and prefer cards with local playback metadata.
          return (nonGeneric ? 10 : 0) +
            (m.open_url ? 3 : 0) +
            (m.duration || m.duration_sec ? 2 : 0);
        };

        const movieByKey = new Map<string, SeriesMediaCard>();
        for (const m of instantMovies) {
          const key = movieKey(m);
          const existing = movieByKey.get(key);
          if (!existing || score(m) > score(existing)) {
            movieByKey.set(key, m);
          }
        }
        const deduped = Array.from(movieByKey.values());
        if (deduped.length) setMovieCards(deduped);
      }
      if (instantBooks.length) setLibraryCards(dedupeCardsByPath(instantBooks));
      if (instantMovies.length || instantBooks.length) setMediaReady(true);
    }
    setMediaLoading(true);
    if (
      !hadCachedMedia &&
      !(
        isFilm &&
        !isBook &&
        (siblings.length > 1 ||
          (overview?.related?.series?.length ?? 0) > 0)
      ) &&
      !(
        !isFilm &&
        !isBook &&
        (relatedMovies.length > 0 ||
          (overview?.related?.books?.length ?? 0) > 0)
      )
    ) {
      setMediaReady(false);
    }
    const run = async () => {
      try {
        if (isGame) {
          // Sibling games first so More Games is usable immediately.
          const workOv = await fetchGamesFranchiseOverview(franchiseId).catch(
            () => null
          );
          if (cancelled) return;
          const games = (
            (workOv as (SeriesOverview & { games?: MoviesFilmCard[] }) | null)
              ?.games ||
            workOv?.films ||
            workOv?.subseries ||
            []
          ) as MoviesFilmCard[];
          setGameCards(
            toMediaCards(
              games
                .filter((game) => game.id !== subseriesId)
                .map((game) => {
                  const openUrl =
                    (game as { open_url?: string | null }).open_url || null;
                  const hasRom = Boolean(
                    (game as { has_rom?: boolean }).has_rom || openUrl
                  );
                  const mode =
                    (game as { open_mode?: string | null }).open_mode ||
                    (openUrl && /^https?:\/\//i.test(openUrl)
                      ? "web"
                      : openUrl
                        ? "local"
                        : null);
                  return {
                    ...game,
                    path: game.folder_path,
                    open_url: openUrl,
                    open_mode: mode,
                    open_label: hasRom
                      ? game.open_label || "Play game"
                      : null,
                  };
                })
            )
          );

          const [audioData, moviesData, seriesData, booksData] =
            await Promise.all([
              fetchGamesGameAudio(subseriesId)
                .catch(() => fetchGamesFranchiseAudio(franchiseId))
                .catch(() => ({
                  releases: [] as Array<Record<string, unknown>>,
                })),
              fetchGamesFranchiseMedia(franchiseId, "movies").catch(() => ({
                items: [],
              })),
              fetchGamesFranchiseMedia(franchiseId, "series").catch(() => ({
                items: [],
              })),
              fetchGamesFranchiseMedia(franchiseId, "books").catch(() => ({
                items: [],
              })),
            ]);
          if (cancelled) return;
          setMovieCards(toMediaCards(moviesData.items || []));
          setSeriesCards(mapRelatedSeriesCards(seriesData.items || []));
          setLibraryCards(toMediaCards(booksData.items || []));
          setAudioCards(
            toMediaCards(
              (audioData.releases || []).map((release) => {
                const r = release as {
                  id?: string;
                  title?: string;
                  name?: string;
                  cover_url?: string | null;
                  banner_url?: string | null;
                  logo_url?: string | null;
                  date_iso?: string | null;
                  display_date?: string | null;
                  release_date?: string | null;
                  folder_path?: string | null;
                  source_artist_name?: string | null;
                  meta?: string | null;
                  navigate_band_id?: number | null;
                  navigate_release_id?: string | null;
                  category?: string | null;
                };
                // Prefer Music-folder navigate id over the .lnk path hash (`id`).
                const navReleaseId = r.navigate_release_id || r.id || null;
                return {
                  id: r.id || r.folder_path || undefined,
                  title: r.title || r.name,
                  cover_url: r.cover_url,
                  banner_url: r.banner_url,
                  logo_url: r.logo_url,
                  date_iso: r.date_iso,
                  display_date: r.display_date || r.release_date,
                  folder_path: r.folder_path || undefined,
                  path: r.folder_path || undefined,
                  meta:
                    [r.source_artist_name, r.meta].filter(Boolean).join(" · ") ||
                    undefined,
                  navigate_band_id: r.navigate_band_id,
                  navigate_release_id: navReleaseId,
                  category: r.category || undefined,
                };
              })
            )
          );
          setMediaReady(true);
          return;
        }
        if (isFilm) {
          if (isBook) {
            const [workOv, audioData, gamesData, seriesData] = await Promise.all([
              fetchBooksFranchiseOverview(franchiseId).catch(() => null),
              fetchBooksBookAudio(subseriesId).catch(() => ({
                releases: [],
              })),
              fetchBooksFranchiseGames(franchiseId).catch(() => ({
                items: [],
              })),
              fetchBooksFranchiseSeries(franchiseId).catch(() => ({
                items: [],
              })),
            ]);
            if (cancelled) return;

            const bookItems = (
              (workOv as { films?: MoviesFilmCard[]; books?: MoviesFilmCard[] } | null)
                ?.books ||
              workOv?.films ||
              workOv?.subseries ||
              []
            ) as MoviesFilmCard[];
            const siblingBooks = bookItems.filter((f) => f.id !== subseriesId);

            // MORE BOOKS = other books in this franchise (not volumes of this leaf).
            setLibraryCards(
              toMediaCards(
                siblingBooks.map((m) => {
                  const film = m as MoviesFilmCard & {
                    portrait_url?: string | null;
                    landscape_url?: string | null;
                    hub_title?: string | null;
                  };
                  return {
                    ...film,
                    path: film.folder_path,
                    portrait_url: film.portrait_url || film.cover_url,
                    landscape_url: film.landscape_url || null,
                    banner_url:
                      film.banner_url ||
                      film.landscape_url ||
                      film.portrait_url ||
                      film.cover_url ||
                      null,
                    open_label:
                      film.open_label || (film.open_url ? "Read" : null),
                    open_mode:
                      film.open_mode ||
                      (film.open_url ? ("tab" as const) : null),
                    meta: film.hub_title || undefined,
                    subseries_id: film.hub_title || null,
                  };
                })
              )
            );

            const hub = hubFilterScope(
              title,
              galleryPath,
              (card as { hub_title?: string } | null)?.hub_title ||
                (detail as { hub_title?: string } | null)?.hub_title ||
                (overview as { hub_title?: string } | null)?.hub_title
            );
            const relatedMovies = (
              overview
                ? ((overview.related?.movies || []) as Array<Record<string, unknown>>)
                : (
                    (
                      workOv as {
                        related?: { movies?: Array<Record<string, unknown>> };
                      } | null
                    )?.related?.movies || []
                  )
            );
            setMovieCards(
              filterCardsForSubseries(
                toMediaCards(
                  relatedMovies.map((m, i) => ({
                    id: String(m.path || m.id || `movie-${i}`),
                    title: String(m.title || "Untitled"),
                    cover_url: (m.cover_url as string | null) || null,
                    portrait_url:
                      (m.portrait_url as string | null) ||
                      (m.cover_url as string | null) ||
                      null,
                    landscape_url: (m.landscape_url as string | null) || null,
                    banner_url:
                      (m.banner_url as string | null) ||
                      (m.landscape_url as string | null) ||
                      null,
                    logo_url: (m.logo_url as string | null) || null,
                    open_url: (m.open_url as string | null) || null,
                    open_mode: ((m.open_mode as "tab" | "local" | null) ||
                      (m.open_url ? "tab" : null)) as "tab" | "local" | null,
                    open_label: "Play video",
                    display_date:
                      (m.display_date as string | null) ||
                      (m.date_iso as string | null) ||
                      null,
                    date_iso: (m.date_iso as string | null) || null,
                    path: (m.path as string | undefined) || undefined,
                    meta:
                      (m.subseries as string | undefined) ||
                      (m.hub_title as string | undefined) ||
                      undefined,
                    subseries_id:
                      (m.subseries as string | null) ||
                      (m.hub_title as string | null) ||
                      null,
                  }))
                ),
                hub.title,
                hub.path
              )
            );

            const relatedSeries = overview
              ? ((overview.related?.series || []) as Array<Record<string, unknown>>)
              : (
                  (
                    workOv as {
                      related?: { series?: Array<Record<string, unknown>> };
                    } | null
                  )?.related?.series || []
                );
            let mappedSeries = mapRelatedSeriesCards(relatedSeries);
            if (!mappedSeries.length && (seriesData.items || []).length) {
              mappedSeries = mapRelatedSeriesCards(
                (seriesData.items || []) as Array<Record<string, unknown>>
              );
            }
            setSeriesCards(
              filterCardsForSubseries(mappedSeries, hub.title, hub.path)
            );

            const releases = (audioData.releases || []) as {
              id?: string;
              title?: string;
              name?: string;
              cover_url?: string | null;
              banner_url?: string | null;
              logo_url?: string | null;
              date_iso?: string | null;
              display_date?: string | null;
              release_date?: string | null;
              folder_path?: string | null;
              source_artist_name?: string | null;
              navigate_band_id?: number | null;
              navigate_release_id?: string | null;
              category?: string | null;
              meta?: string | null;
            }[];
            setAudioCards(
              toMediaCards(
                releases.map((r) => ({
                  id: r.id,
                  title: r.title || r.name,
                  cover_url: r.cover_url,
                  banner_url: r.banner_url,
                  logo_url: r.logo_url,
                  date_iso: r.date_iso,
                  display_date: r.display_date || r.release_date,
                  folder_path: r.folder_path || undefined,
                  path: r.folder_path || undefined,
                  meta:
                    [r.source_artist_name, r.meta].filter(Boolean).join(" · ") ||
                    undefined,
                  navigate_band_id: r.navigate_band_id,
                  navigate_release_id: r.navigate_release_id,
                  category: r.category || undefined,
                }))
              )
            );

            setGameCards(
              filterCardsForSubseries(
                toMediaCards(
                  (gamesData.items || []).map((it) => {
                    const row = it as {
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
                      platform?: string | null;
                      open_url?: string | null;
                      open_mode?: "tab" | "local" | null;
                      open_label?: string | null;
                    };
                    return {
                      ...row,
                      open_label: row.open_label || "Play game",
                      open_mode: row.open_mode || "local",
                    };
                  })
                ),
                hub.title,
                hub.path
              )
            );
            setMediaReady(true);
            return;
          }

          const hasSiblingFilms = siblings.some((s) => s.id !== subseriesId);
          const hasRelatedSeries = Boolean(overview?.related?.series?.length);
          const [audioData, libraryData, gamesData, seriesData, workOv] =
            await Promise.all([
              fetchMoviesFilmAudio(subseriesId).catch(() => ({
                releases: [],
              })),
              fetchMoviesFilmLibrary(subseriesId).catch(() => ({
                items: [],
              })),
              fetchMoviesFranchiseGames(franchiseId).catch(() => ({
                items: [],
              })),
              hasRelatedSeries
                ? Promise.resolve({ items: [] as Array<Record<string, unknown>> })
                : fetchMoviesFranchiseSeries(franchiseId).catch(() => ({
                    items: [],
                  })),
              // Skip heavy franchise overview when siblings already hydrate MORE MOVIES.
              hasSiblingFilms
                ? Promise.resolve(null)
                : fetchMoviesFranchiseOverview(franchiseId).catch(() => null),
            ]);
          if (cancelled) return;

          if (!hasSiblingFilms) {
            const filmItems = (workOv?.films || []) as MoviesFilmCard[];
            const siblingFilms = (
              filmItems.length
                ? filmItems
                : (workOv?.subseries || []).map((s) => ({
                    id: s.id,
                    title: s.title,
                    date_iso: s.date_iso,
                    display_date: s.display_date,
                    folder_path: s.folder_path,
                    cover_url: s.cover_url,
                    logo_url: s.logo_url,
                    open_url: null as string | null,
                    open_mode: null as "tab" | "local" | null,
                    open_label: null as string | null,
                  }))
            ).filter((f) => f.id !== subseriesId);

            setMovieCards(
              toMediaCards(
                siblingFilms.map((m) => {
                  const film = m as MoviesFilmCard & {
                    portrait_url?: string | null;
                    landscape_url?: string | null;
                  };
                  return {
                    ...film,
                    path: film.folder_path,
                    portrait_url: film.portrait_url || film.cover_url,
                    landscape_url: film.landscape_url || null,
                    banner_url:
                      film.banner_url ||
                      film.landscape_url ||
                      film.portrait_url ||
                      film.cover_url ||
                      null,
                    open_label:
                      film.open_label || (film.open_url ? "Play video" : null),
                    open_mode:
                      film.open_mode ||
                      (film.open_url ? ("local" as const) : null),
                  };
                })
              )
            );
          }

          if (!hasRelatedSeries) {
            const relatedSeries =
              (
                workOv as {
                  related?: { series?: Array<Record<string, unknown>> };
                } | null
              )?.related?.series || [];
            let mappedSeries = mapRelatedSeriesCards(relatedSeries);
            if (!mappedSeries.length) {
              mappedSeries = (seriesData.items || []).map((raw) => {
                const s = raw as {
                  id?: string;
                  title?: string;
                  cover_url?: string | null;
                  date_iso?: string | null;
                  path?: string;
                  navigate_franchise_id?: string;
                };
                return {
                  id: String(s.navigate_franchise_id || s.id || ""),
                  title: s.title || "Untitled",
                  cover_url: s.cover_url ?? null,
                  date_label: s.date_iso ?? null,
                  path: s.path,
                  navigate_franchise_id: s.navigate_franchise_id || s.id,
                };
              });
            }
            setSeriesCards(mappedSeries);
          }

          const releases = (audioData.releases || []) as {
            id?: string;
            title?: string;
            name?: string;
            cover_url?: string | null;
            banner_url?: string | null;
            logo_url?: string | null;
            date_iso?: string | null;
            display_date?: string | null;
            release_date?: string | null;
            folder_path?: string | null;
            source_artist_name?: string | null;
            navigate_band_id?: number | null;
            navigate_release_id?: string | null;
            category?: string | null;
            meta?: string | null;
          }[];
          setAudioCards(
            toMediaCards(
              releases.map((r) => ({
                id: r.id,
                title: r.title || r.name,
                cover_url: r.cover_url,
                banner_url: r.banner_url,
                logo_url: r.logo_url,
                date_iso: r.date_iso,
                display_date: r.display_date || r.release_date,
                folder_path: r.folder_path || undefined,
                path: r.folder_path || undefined,
                meta:
                  [r.source_artist_name, r.meta].filter(Boolean).join(" · ") ||
                  undefined,
                navigate_band_id: r.navigate_band_id,
                navigate_release_id: r.navigate_release_id,
                category: r.category || undefined,
              }))
            )
          );

          setLibraryCards(
            toMediaCards(
              (libraryData.items || []).map((it) => {
                const row = it as {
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
                };
                return {
                  ...row,
                  path: row.path || row.folder_path,
                  open_label: row.open_label || "Read",
                  open_mode: row.open_mode || (row.open_url ? "tab" : null),
                };
              })
            )
          );

          setGameCards(
            filterCardsForSubseries(
              toMediaCards(
                (gamesData.items || []).map((it) => {
                  const row = it as {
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
                    platform?: string | null;
                    open_url?: string | null;
                    open_mode?: "tab" | "local" | null;
                    open_label?: string | null;
                  };
                  return {
                    ...row,
                    open_label: row.open_label || "Play game",
                    open_mode: row.open_mode || "local",
                  };
                })
              ),
              title,
              galleryPath
            )
          );
          setMediaReady(true);
          return;
        }

        const [moviesData, audioData, libraryData, gamesData, counterparts] =
          await Promise.all([
            fetchSeriesFranchiseMovies(franchiseId).catch(() => ({ items: [] })),
            fetchSeriesFranchiseAudio(franchiseId).catch(() => ({
              releases: [],
            })),
            fetchSeriesFranchiseLibrary(franchiseId).catch(() => ({
              items: [],
            })),
            fetchSeriesFranchiseGames(franchiseId).catch(() => ({ items: [] })),
            galleryPath
              ? fetchSeriesFolderCounterparts(galleryPath).catch(() => ({
                  movies: [],
                  books: [],
                  movie_count: 0,
                  book_count: 0,
                }))
              : Promise.resolve({
                  movies: [],
                  books: [],
                  movie_count: 0,
                  book_count: 0,
                }),
          ]);
        if (cancelled) return;

        setSeriesCards([]);

        const movieItems = (moviesData.items || []) as {
          id?: string;
          title?: string;
          cover_url?: string | null;
          portrait_url?: string | null;
          landscape_url?: string | null;
          banner_url?: string | null;
          logo_url?: string | null;
          path?: string;
          folder_path?: string;
          date_iso?: string | null;
          display_date?: string | null;
          open_url?: string | null;
          open_mode?: "tab" | "local" | null;
          open_label?: string | null;
          duration?: string | null;
          duration_sec?: number | null;
          official?: boolean;
        }[];
        const counterpartMovies = (counterparts.movies || []).map((m) => ({
          ...m,
          path: m.path || m.folder_path,
          portrait_url: m.portrait_url || m.cover_url,
          open_label: m.open_label || "Play video",
          open_mode: m.open_mode || (m.open_url ? ("tab" as const) : null),
        }));
        const filteredFranchiseMovies = filterCardsForSubseries(
          movieItems.length
            ? toMediaCards(
                movieItems.map((m) => ({
                  ...m,
                  path: m.path || m.folder_path,
                  portrait_url: m.portrait_url || m.cover_url,
                  landscape_url: m.landscape_url || null,
                  banner_url:
                    m.banner_url ||
                    m.landscape_url ||
                    m.portrait_url ||
                    m.cover_url ||
                    null,
                  open_label: m.open_label || "Play video",
                  open_mode: m.open_mode || (m.open_url ? "tab" : null),
                }))
              )
            : relatedMovies.map((m) => ({
                ...m,
                open_label: m.open_label || "Play video",
                open_mode: m.open_mode || (m.open_url ? "tab" : null),
              })),
          title,
          galleryPath
        );
        const movieById = new Map<string, SeriesMediaCard>();
        const titleCf = title.trim().toLowerCase();
        const score = (m: SeriesMediaCard) => {
          const t = (m.title || "").trim().toLowerCase();
          const nonGeneric = titleCf && t && t !== titleCf;
          return (nonGeneric ? 10 : 0) +
            (m.open_url ? 3 : 0) +
            (m.duration || m.duration_sec ? 2 : 0);
        };
        for (const m of [
          ...filteredFranchiseMovies,
          ...toMediaCards(counterpartMovies),
        ]) {
          // Dedupe by physical path first (IDs can differ between endpoints).
          const key = m.path || m.id || m.title;
          const existing = movieById.get(key);
          if (!existing || score(m) > score(existing)) {
            movieById.set(key, m);
          }
        }
        setMovieCards(Array.from(movieById.values()));

        const releases = (audioData.releases || []) as {
          id?: string;
          title?: string;
          name?: string;
          cover_url?: string | null;
          banner_url?: string | null;
          logo_url?: string | null;
          date_iso?: string | null;
          display_date?: string | null;
          release_date?: string | null;
          folder_path?: string | null;
          subseries_path?: string | null;
          subseries_title?: string | null;
          source_artist_name?: string | null;
          navigate_band_id?: number | null;
          navigate_release_id?: string | null;
          category?: string | null;
          is_series_playlist?: boolean;
          playlist_kind?: string | null;
          meta?: string | null;
        }[];
        setAudioCards(
          filterCardsForSubseries(
            toMediaCards(
              releases
                .filter((r) => !r.is_series_playlist)
                .map((r) => ({
                id: r.id,
                title: r.title || r.name,
                cover_url: r.cover_url,
                banner_url: r.banner_url,
                logo_url: r.logo_url,
                date_iso: r.date_iso,
                display_date: r.display_date || r.release_date,
                folder_path: r.folder_path || r.subseries_path || undefined,
                path: r.folder_path || r.subseries_path || undefined,
                meta:
                  [
                    r.subseries_title,
                    r.source_artist_name,
                    r.meta,
                  ]
                    .filter(Boolean)
                    .join(" · ") || undefined,
                navigate_band_id: r.navigate_band_id,
                navigate_release_id: r.navigate_release_id,
                category: r.category || undefined,
              }))
            ),
            title,
            galleryPath
          )
        );

        setLibraryCards(() => {
          const filtered = filterCardsForSubseries(
            toMediaCards(
              (libraryData.items || []).map((it) => {
                const row = it as {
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
                };
                return {
                  ...row,
                  path: row.path || row.folder_path,
                  open_label: row.open_label || "Read",
                  open_mode: row.open_mode || (row.open_url ? "tab" : null),
                };
              })
            ),
            title,
            galleryPath
          );
          const counterpartBooks = toMediaCards(
            (counterparts.books || []).map((it) => {
              const row = it as {
                id?: string;
                title?: string;
                name?: string;
                cover_url?: string | null;
                path?: string;
                folder_path?: string;
                open_url?: string | null;
                open_mode?: "tab" | "local" | null;
                open_label?: string | null;
              };
              return {
                ...row,
                path: row.path || row.folder_path,
                open_label: row.open_label || "Read",
                open_mode: row.open_mode || (row.open_url ? "tab" : null),
              };
            })
          );
          const byId = new Map<string, SeriesMediaCard>();
          for (const b of [...filtered, ...counterpartBooks]) {
            byId.set(b.path || b.id || b.title, b);
          }
          return Array.from(byId.values());
        });

        setGameCards(
          filterCardsForSubseries(
            toMediaCards(
              (gamesData.items || []).map((it) => {
                const row = it as {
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
                  platform?: string | null;
                  open_url?: string | null;
                  open_mode?: "tab" | "local" | null;
                  open_label?: string | null;
                };
                return {
                  ...row,
                  open_label: row.open_label || "Play game",
                  open_mode: row.open_mode || "local",
                };
              })
            ),
            title,
            galleryPath
          )
        );
      } catch {
        /* leave previous */
      } finally {
        if (!cancelled) {
          setMediaLoading(false);
          setMediaReady(true);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [
    franchiseId,
    subseriesId,
    title,
    galleryPath,
    relatedMovies,
    rescanTick,
    isFilm,
    isBook,
    isGame,
    loading,
    overview,
    card,
    detail,
    siblings,
  ]);

  useEffect(() => {
    if (!mediaReady) return;
    const key = cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame);
    setCachedLeafMedia(key, {
      movieCards,
      seriesCards,
      audioCards,
      libraryCards,
      gameCards,
    });
  }, [
    mediaReady,
    movieCards,
    seriesCards,
    audioCards,
    libraryCards,
    gameCards,
    isFilm,
    isBook,
    isGame,
    franchiseId,
    subseriesId,
  ]);

  /** Leaf game More Games: prefer siblings from overview (instant) over media scan. */
  const moreGameCards = useMemo((): SeriesMediaCard[] => {
    if (!isGame) return gameCards;
    const gateMobile = isGamesMobileGated(layout);
    const allow = (platform: string | null | undefined) =>
      !gateMobile || gameHasMobileAllowedPlatform({ platform });
    const fromScan = gameCards.filter((g) => allow(g.platform));
    if (gameCards.length > 0) return fromScan;
    return siblings
      .filter((s) => s.id !== subseriesId)
      .filter((s) =>
        allow((s as { platform?: string | null }).platform)
      )
      .map((s) => {
        const openUrl =
          (s as { open_url?: string | null }).open_url || null;
        const hasRom = Boolean(
          (s as { has_rom?: boolean }).has_rom || openUrl
        );
        const mode =
          (s as { open_mode?: "tab" | "local" | "web" | null }).open_mode ||
          (openUrl && /^https?:\/\//i.test(openUrl)
            ? ("web" as const)
            : openUrl
              ? ("local" as const)
              : null);
        return {
          id: s.id,
          title: s.title,
          cover_url: s.cover_url,
          portrait_url: s.cover_url,
          logo_url: s.logo_url,
          date_iso: s.date_iso,
          display_date: s.display_date,
          path: s.folder_path,
          platform: (s as { platform?: string | null }).platform ?? null,
          official: s.official,
          open_url: openUrl,
          open_mode: mode,
          open_label: hasRom ? "Play game" : null,
        };
      });
  }, [isGame, gameCards, siblings, subseriesId, layout]);

  const gamePlatforms = useMemo(() => {
    const set = new Set<string>();
    for (const g of moreGameCards) {
      if (g.platform) set.add(g.platform);
    }
    return sortGamePlatforms(Array.from(set));
  }, [moreGameCards]);

  useEffect(() => {
    if (gamePlatform !== "all" && !gamePlatforms.includes(gamePlatform)) {
      setGamePlatform("all");
    }
  }, [gamePlatforms, gamePlatform]);

  const filteredGames = useMemo(() => {
    if (gamePlatform === "all" || !gamePlatforms.includes(gamePlatform)) {
      return moreGameCards;
    }
    return moreGameCards.filter((g) => g.platform === gamePlatform);
  }, [moreGameCards, gamePlatform, gamePlatforms]);

  const {
    present: audioCategories,
    categoryKey: audioCategory,
    setCategoryKey: setAudioCategory,
    filtered: filteredAudio,
  } = useSeriesAudioCategories(audioCards);

  const audioEmbed = useMemo(
    () => resolveLeafAudioEmbed(audioCards),
    [audioCards]
  );
  const audioReleaseEmbed =
    tab === "audio" && audioEmbed.mode === "release";

  const goToEmbeddedReleasePage = (bandId: number, releaseId: string) => {
    const source = isGame
      ? "games"
      : isBook
        ? "books"
        : isFilm
          ? "movies"
          : "series";
    saveReleaseReferrer({
      bandId,
      section: "audio",
      source,
      franchiseId,
      subseriesId,
      franchiseName: overview?.name || franchiseName,
      franchiseIconUrl: franchiseIconUrl ?? undefined,
    });
    onOpenMusicRelease?.(bandId, releaseId);
  };

  const episodeMovies: SeriesEpisodeItem[] = useMemo(() => {
    // Prefer Movies-tab cards (franchise Movies/ paths with real open_url + duration).
    const source =
      movieCards.length > 0
        ? movieCards
        : filterCardsForSubseries(
            relatedMovies,
            title,
            detail?.folder_path || card?.folder_path || ""
          );
    if (source.length) {
      return source.map((m, i) => ({
        id: m.id || `mov-${i}`,
        number: null,
        title: m.title,
        play_path: m.path || "",
        open_url: m.open_url || null,
        kind: "movie" as const,
        cover_url: m.cover_url,
        folder_path: m.path,
        display_date: m.display_date || m.date_label || null,
        date_iso: m.date_iso || null,
        duration: m.duration || null,
        duration_sec: m.duration_sec ?? null,
      }));
    }
    return localMovies;
  }, [
    movieCards,
    relatedMovies,
    localMovies,
    title,
    detail?.folder_path,
    card?.folder_path,
  ]);

  const allLeafEpisodesFlat = useMemo(() => {
    const out: SeriesEpisodeItem[] = [];
    const seen = new Set<string>();
    const push = (eps: SeriesEpisodeItem[]) => {
      for (const ep of eps) {
        if (seen.has(ep.id)) continue;
        seen.add(ep.id);
        out.push(ep);
      }
    };
    push(rootEpisodes);
    for (const s of seasons) {
      push(seasonEpisodes[s.id] || s.episodes || []);
    }
    push(episodeMovies);
    return out;
  }, [rootEpisodes, seasons, seasonEpisodes, episodeMovies]);

  const taggedFlatEpisodes = useMemo(() => {
    if (!episodeTagFilter) return [];
    const want = episodeTagFilter.toLowerCase();
    const matched = allLeafEpisodesFlat.filter((ep) =>
      (tagsByEpisode[ep.id] || []).some((t) => t.toLowerCase() === want)
    );
    matched.sort((a, b) => {
      const da = a.date_iso || "";
      const db = b.date_iso || "";
      if (da && db && da !== db) return da.localeCompare(db);
      if (da && !db) return -1;
      if (!da && db) return 1;
      const na = a.number ?? 1e9;
      const nb = b.number ?? 1e9;
      if (na !== nb) return na - nb;
      return (a.title || "").localeCompare(b.title || "", undefined, {
        sensitivity: "base",
      });
    });
    return matched;
  }, [episodeTagFilter, allLeafEpisodesFlat, tagsByEpisode]);

  const showEpisodeTagBar =
    !isBook &&
    !isFilm &&
    tab === "episodes" &&
    (episodeTags?.tags.length || 0) > 0;

  const episodeListTagProps = {
    tagsByEpisode,
    suggestedTags: leafTagSuggestions,
    isAdmin,
    onTagsChange: isAdmin ? handleEpisodeTagsChange : undefined,
    activityContext: wrappedActivityContext,
  };

  const showMediaLayoutPicker =
    (tab === "series" ||
      tab === "movies" ||
      tab === "audio" ||
      tab === "library" ||
      tab === "games") &&
    // Single embedded soundtrack has no card grid — hide cover/banner switch.
    !(tab === "audio" && audioEmbed.mode === "release");

  const hasEpisodes =
    !isLeafMedia &&
    (seasons.length > 0 ||
      episodeMovies.length > 0 ||
      rootEpisodes.length > 0 ||
      (card?.season_count ?? 0) > 0);
  const siblingMovieCount = siblings.filter((s) => s.id !== subseriesId).length;

  // Prefer live cards. Franchise-level related.* must not force leaf tabs —
  // those often list sibling-module paths that filterCardsForSubseries drops,
  // leaving an empty "No … yet" pane.
  const relatedSeriesCount = overview?.related?.series?.length ?? 0;
  const relatedMovieCount = overview?.related?.movies?.length ?? 0;
  const relatedBookCount = overview?.related?.books?.length ?? 0;
  const hasSeries = isBook
    ? seriesCards.length > 0
    : isGame
      ? seriesCards.length > 0 ||
        (!mediaReady &&
          (relatedSeriesCount > 0 ||
            Boolean(overview?.media?.has_series) ||
            Boolean(
              (overview as { has_series?: boolean } | null)?.has_series
            )))
      : seriesCards.length > 0 ||
        (!mediaReady && relatedSeriesCount > 0);
  // Series leaves: only show Movies/Books tabs when leaf-matched cards exist
  // (franchise-level related counts alone caused empty-tab flash).
  const hasMovies = isBook
    ? movieCards.length > 0
    : isFilm
      ? siblingMovieCount > 0
      : isGame
        ? movieCards.length > 0 ||
          (!mediaReady &&
            (relatedMovieCount > 0 ||
              Boolean(overview?.media?.has_movies) ||
              Boolean(
                (overview as { has_movies?: boolean } | null)?.has_movies
              )))
        : movieCards.length > 0;
  const hasMoreBooks =
    siblingMovieCount > 0 ||
    libraryCards.length > 0 ||
    (!mediaReady && relatedBookCount > 0);
  // Audio: wait for media scan, then show only when real release cards exist
  // (never flash empty Audio/ scaffolding via has_audio).
  const hasAudio = mediaReady && audioCards.length > 0;
  /** Top-bar player: only when we have real release cards (not empty Audio/ stubs). */
  const hasLibrary = isFilm
    ? libraryCards.length > 0
    : isBook
      ? hasMoreBooks
      : isGame
        ? libraryCards.length > 0 ||
          (!mediaReady && relatedBookCount > 0)
        : libraryCards.length > 0;
  // Games tab on film/series/book leaves: only when leaf-matched cards exist.
  const hasGames = isBook
    ? gameCards.length > 0
    : isGame
      ? moreGameCards.length > 0 ||
        siblings.some((s) => s.id !== subseriesId) ||
        (!mediaReady &&
          Boolean(
            overview?.media?.has_games ||
              (overview as { has_games?: boolean } | null)?.has_games ||
              (detail as { has_games?: boolean } | null)?.has_games
          ))
      : gameCards.length > 0;
  const hasGalleryFlag = Boolean(
    detail?.has_gallery ||
      card?.has_gallery ||
      overview?.media?.has_gallery ||
      (overview as { has_gallery?: boolean } | null)?.has_gallery
  );
  const hasGallery =
    hasGalleryFlag ||
    (!galleryEmpty && gallerySections.length > 0) ||
    (nsfwUnlocked &&
      Boolean(
        (detail as { has_exclusive_gallery?: boolean } | null)
          ?.has_exclusive_gallery ||
          (card as { has_exclusive_gallery?: boolean } | null)
            ?.has_exclusive_gallery
      ));

  useEffect(() => {
    setOfficialOnly(true);
  }, [tab]);

  const seriesTabCards: SeriesMediaCard[] = useMemo(() => {
    if (!isLeafMedia && !isBook) {
      return siblings
        .filter((s) => s.id !== subseriesId)
        .slice()
        .sort((a, b) =>
          (a.date_iso || "9999").localeCompare(b.date_iso || "9999")
        )
        .map((s) => ({
          id: s.id,
          title: s.title,
          cover_url: s.cover_url,
          portrait_url: s.cover_url,
          logo_url: s.logo_url,
          date_iso: s.date_iso,
          display_date: s.display_date,
          path: s.folder_path,
          official: s.official,
        }));
    }
    return seriesCards;
  }, [isFilm, isBook, isGame, isLeafMedia, siblings, subseriesId, seriesCards]);

  const showSeriesOfficialBar = hasUnofficialItems(seriesTabCards);
  const visibleSeriesCards = showSeriesOfficialBar
    ? filterByOfficial(seriesTabCards, officialOnly)
    : seriesTabCards;

  const showMovieOfficialBar = hasUnofficialItems(movieCards);
  const visibleMovieCards = showMovieOfficialBar
    ? filterByOfficial(movieCards, officialOnly)
    : movieCards;

  const showLibraryOfficialBar = hasUnofficialItems(libraryCards);
  const visibleLibraryCards = showLibraryOfficialBar
    ? filterByOfficial(libraryCards, officialOnly)
    : libraryCards;

  const filmPlayUrl =
    filmVersions[0]?.file_url?.trim() ||
    filmVersions[0]?.open_url?.trim() ||
    filmOpenUrl?.trim() ||
    null;
  const canPlayFilm = Boolean(filmPlayUrl) || filmHasVideo;
  const canPlayGame =
    isGame &&
    Boolean(
      filmOpenUrl ||
        (overview as { launch_path?: string | null; has_rom?: boolean } | null)
          ?.launch_path ||
        (overview as { has_rom?: boolean } | null)?.has_rom
    );
  const filmExtraItems = useMemo(
    () => [...openingVideos, ...endingVideos, ...extraVideos],
    [openingVideos, endingVideos, extraVideos]
  );

  const filmVideoRows = useMemo(() => {
    if (!isFilm || isBook) return [] as SeriesEpisodeItem[];
    const rows: SeriesEpisodeItem[] = [];
    let n = 1;
    if (filmPlayUrl) {
      rows.push({
        id: "film-video-main",
        number: n++,
        title: title || card?.title || "Movie",
        play_path: null,
        open_url: filmPlayUrl,
        open_mode: "tab",
        kind: "movie",
      });
    }
    for (const ep of filmExtraItems) {
      rows.push({
        ...ep,
        number: n++,
        kind: ep.kind || "extra",
      });
    }
    if (trailerUrl?.trim()) {
      rows.push({
        id: "film-video-trailer",
        number: n++,
        title: "Trailer",
        play_path: null,
        open_url: trailerUrl.trim(),
        open_mode: "tab",
        kind: "extra",
      });
    }
    return rows;
  }, [
    isFilm,
    isBook,
    filmPlayUrl,
    filmExtraItems,
    trailerUrl,
    title,
    card?.title,
  ]);
  const showFilmVideosTab = filmVideoRows.length >= 3;

  const episodesTabLabel = useMemo(() => {
    const custom = detail?.episodes_tab_label?.trim();
    if (custom) return stacked ? custom.slice(0, 3).toUpperCase() : custom.toUpperCase();
    return stacked ? "EPS" : "EPISODES";
  }, [detail?.episodes_tab_label, stacked]);

  const tabs: { id: SubseriesTab; label: string }[] = useMemo(() => {
    const all: { id: SubseriesTab; label: string }[] = isGame
      ? [
          { id: "overview", label: stacked ? "INFO" : "OVERVIEW" },
          { id: "games", label: stacked ? "MORE" : "MORE GAMES" },
          { id: "audio", label: "AUDIO" },
          { id: "series", label: "SERIES" },
          { id: "movies", label: "MOVIES" },
          { id: "library", label: "BOOKS" },
          { id: "gallery", label: stacked ? "ART" : "GALLERY" },
        ]
      : isBook
      ? [
          { id: "overview", label: stacked ? "INFO" : "OVERVIEW" },
          { id: "episodes", label: stacked ? "VOLS" : "VOLUMES" },
          {
            id: "library",
            label: stacked ? "MORE" : "MORE BOOKS",
          },
          { id: "series", label: "SERIES" },
          { id: "movies", label: "MOVIES" },
          { id: "audio", label: "AUDIO" },
          { id: "games", label: "GAMES" },
          { id: "gallery", label: stacked ? "ART" : "GALLERY" },
          { id: "quiz", label: "QUIZ" },
        ]
      : isFilm
        ? [
            { id: "overview", label: stacked ? "INFO" : "OVERVIEW" },
            { id: "videos", label: stacked ? "VIDS" : "VIDEOS" },
            {
              id: "movies",
              label: stacked ? "MORE" : "MORE MOVIES",
            },
            { id: "series", label: "SERIES" },
            { id: "audio", label: "AUDIO" },
            { id: "library", label: "BOOKS" },
            { id: "games", label: "GAMES" },
            { id: "gallery", label: stacked ? "ART" : "GALLERY" },
            { id: "quiz", label: "QUIZ" },
          ]
        : [
            { id: "overview", label: stacked ? "INFO" : "OVERVIEW" },
            { id: "episodes", label: episodesTabLabel },
            {
              id: "series",
              label: stacked ? "MORE" : "MORE SERIES",
            },
            { id: "movies", label: "MOVIES" },
            { id: "audio", label: "AUDIO" },
            { id: "library", label: "BOOKS" },
            { id: "games", label: "GAMES" },
            { id: "gallery", label: stacked ? "ART" : "GALLERY" },
            { id: "quiz", label: "QUIZ" },
          ];
    return all.filter((t) => {
      if (t.id === "overview") return true;
      if (t.id === "videos") return showFilmVideosTab;
      if (t.id === "episodes")
        return isBook
          ? filmVersions.length > 1
          : !isFilm && hasEpisodes;
      if (t.id === "gallery") {
        return hasGallery;
      }
      if (t.id === "quiz") {
        return Boolean(
          quizAvailability?.encyclopedia || quizAvailability?.soundtrack
        );
      }
      // Siblings / related known from overview — show immediately.
      if (t.id === "games" && isGame) return hasGames;
      if (t.id === "series" && !isLeafMedia && !isBook) {
        return siblingMovieCount > 0;
      }
      if (t.id === "movies" && isFilm && !isBook) {
        return siblingMovieCount > 0 || hasMovies;
      }
      if (t.id === "series") return hasSeries;
      if (t.id === "movies") return hasMovies;
      if (t.id === "library")
        return isBook ? hasMoreBooks || hasLibrary : hasLibrary;
      if (t.id === "games") return hasGames;
      // Match franchise page: Audio only when there are real release cards.
      if (t.id === "audio") return hasAudio;
      return true;
    });
  }, [
    stacked,
    isBook,
    isFilm,
    isGame,
    isLeafMedia,
    rootEpisodes.length,
    episodesTabLabel,
    hasEpisodes,
    hasGallery,
    hasMovies,
    hasSeries,
    hasMoreBooks,
    siblingMovieCount,
    hasAudio,
    hasLibrary,
    hasGames,
    filmVersions.length,
    showFilmVideosTab,
    quizAvailability,
    mediaReady,
    overview?.media?.has_games,
    overview?.media?.has_gallery,
  ]);

  /** Leaf pages get Related when there is anything to show (universes / talent / similar). */
  const leafUniverseMemberships = useMemo(() => {
    if (leafUniversesReady) return leafUniverses;
    if (leafUniverses.length) return leafUniverses;
    if (overview?.universes?.length) return overview.universes;
    if (overview?.universe) return [overview.universe];
    return [] as Universe[];
  }, [
    leafUniversesReady,
    leafUniverses,
    overview?.universes,
    overview?.universe,
  ]);

  const relatedUniverseRows = useMemo(() => {
    return leafUniverseMemberships
      .map((u) => {
        const groupCount =
          overview?.related?.universe_groups?.find((g) => g.id === u.id)
            ?.count ??
          overview?.related?.universe?.filter(
            (c) => c.universe_id == null || c.universe_id === u.id
          ).length ??
          0;
        if (groupCount <= 0) return null;
        return [
          "universe",
          u.name.toLocaleUpperCase(),
          groupCount,
          u.id,
        ] as const;
      })
      .filter(
        (row): row is readonly ["universe", string, number, number] =>
          row != null
      );
  }, [leafUniverseMemberships, overview?.related]);

  /** Overview about/links/related subbar: franchise hub only; standalone leaves keep it. */
  const showLeafOverviewSubbar = siblings.length <= 1;

  const showLeafRelated =
    showLeafOverviewSubbar &&
    (relatedUniverseRows.length > 0 ||
      Boolean(overview?.related?.creator_count) ||
      Boolean(overview?.related?.similar_count) ||
      Boolean(overview?.related?.creator?.length) ||
      Boolean(overview?.related?.similar?.length) ||
      Boolean(overview?.links?.categories?.length));

  useEffect(() => {
    if (showLeafOverviewSubbar) return;
    if (overviewTab === "links" || overviewTab === "related") {
      onNavigate?.({ overviewTab: "about" });
    }
  }, [showLeafOverviewSubbar, overviewTab, onNavigate]);

  useEffect(() => {
    if (overviewTab !== "related") return;
    if (relatedUniverseRows.length) {
      setRelatedTab("universe");
      return;
    }
    setRelatedTab((prev) => (prev === "universe" ? "creator" : prev));
  }, [overviewTab, relatedUniverseRows]);

  useEffect(() => {
    if (loading) return;
    if (tab === "quiz" && !quizAvailabilityReady) return;
    // Wait for media scan before bouncing off Audio (cards decide visibility).
    if (tab === "audio" && !mediaReady) return;
    if (!tabs.some((t) => t.id === tab)) {
      onNavigate({
        subseriesId,
        seasonId: expandedSeasonId || seasonId,
        section: "overview",
      });
    }
  }, [
    tabs,
    tab,
    onNavigate,
    subseriesId,
    expandedSeasonId,
    seasonId,
    loading,
    quizAvailabilityReady,
    mediaReady,
  ]);

  const setTab = (next: SubseriesTab) => {
    onNavigate({
      subseriesId,
      seasonId: expandedSeasonId || seasonId,
      section: tabToSection(next),
    });
  };

  const openSibling = (sid: string) => {
    if (isLeafMedia) {
      if (onOpenFilm) onOpenFilm(sid);
      else
        onNavigate({
          subseriesId: sid,
          seasonId: undefined,
          section: "overview",
        });
      return;
    }
    onNavigate({
      subseriesId: sid,
      seasonId: undefined,
      section: tabToSection(tab),
    });
  };

  const openSiblingFilm = (filmId: string) => {
    if (onOpenFilm) onOpenFilm(filmId);
    else
      onNavigate({
        subseriesId: filmId,
        seasonId: undefined,
        section: "overview",
      });
  };

  const playFilmInTab = (url: string) => {
    if (isBook || isGame) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    void openCatalogVideo({
      openUrl: url,
      playLocally,
      activity: {
        ...wrappedActivityContext,
        title: detail?.title || card?.title || overview?.name || undefined,
        entityId: subseriesId || undefined,
        coverUrl: baseCoverFront || undefined,
      },
    });
  };

  const gameRomBytes =
    (overview as { rom_bytes?: number | null } | null)?.rom_bytes ??
    (detail as { rom_bytes?: number | null } | null)?.rom_bytes ??
    null;
  const gameRomFilename =
    (overview as { rom_filename?: string | null } | null)?.rom_filename ??
    (detail as { rom_filename?: string | null } | null)?.rom_filename ??
    null;
  const gameOpenMode =
    (overview as { open_mode?: string | null } | null)?.open_mode ||
    (detail as { open_mode?: string | null } | null)?.open_mode ||
    (filmOpenUrl && /^https?:\/\//i.test(filmOpenUrl.trim()) ? "web" : null);
  const mobileGamesPlay = isGame && isGamesMobileGated(layout);
  const showLaunchOnPc =
    mobileGamesPlay &&
    canPlayGame &&
    gameOpenMode !== "web" &&
    !/^https?:\/\//i.test((filmOpenUrl || "").trim());

  const playGame = (opts?: { launchOnPc?: boolean }) => {
    void playGameClient({
      gameId: subseriesId,
      openMode: gameOpenMode,
      openUrl: filmOpenUrl,
      romBytes: gameRomBytes,
      romFilename: gameRomFilename,
      title: card?.title || overview?.title || undefined,
      launchOnPc: opts?.launchOnPc,
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };

  const openTrailerEditor = () => {
    setTrailerDraft(trailerUrl || "");
    setTrailerSaveError(null);
    setTrailerEditorOpen((v) => !v);
    setExtrasMenuOpen(false);
  };

  const saveTrailer = () => {
    const trimmed = trailerDraft.trim() || null;
    setTrailerSaveError(null);
    void saveMoviesFilmTrailer(subseriesId, trimmed)
      .then((res) => {
        setTrailerUrl(res.trailer_url);
        setTrailerEditorOpen(false);
        setTrailerSaveError(null);
        const key = cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame);
        const prev = getCachedLeafPage(key);
        if (prev) {
          setCachedLeafPage(key, {
            ...prev,
            trailerUrl: res.trailer_url,
          });
        }
      })
      .catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        setTrailerSaveError(msg || "Failed to save trailer");
      });
  };

  const playExtra = (ep: SeriesEpisodeItem) => {
    const mediaUrl = extraPlayUrl(ep);
    if (!mediaUrl) return;
    window.open(mediaUrl, "_blank", "noopener,noreferrer");
    setExtrasMenuOpen(false);
  };

  const toggleExtrasMenu = () => {
    if (filmExtraItems.length === 1) {
      playExtra(filmExtraItems[0]);
      return;
    }
    setExtrasMenuOpen((v) => !v);
    setTrailersMenuOpen(false);
    setTrailerEditorOpen(false);
  };

  const toggleTrailersMenu = () => {
    if (trailerItems.length === 1) {
      playExtra(trailerItems[0]);
      return;
    }
    if (trailerItems.length === 0 && trailerUrl?.trim()) {
      window.open(trailerUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setTrailersMenuOpen((v) => !v);
    setExtrasMenuOpen(false);
    setTrailerEditorOpen(false);
  };

  useEffect(() => {
    if (!trailerEditorOpen && !extrasMenuOpen && !trailersMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (trailerEditorOpen && trailerBubbleRef.current?.contains(target)) {
        return;
      }
      if (
        (extrasMenuOpen || trailersMenuOpen) &&
        extrasBubbleRef.current?.contains(target)
      ) {
        return;
      }
      if (trailersMenuOpen && trailerBubbleRef.current?.contains(target)) {
        return;
      }
      setTrailersMenuOpen(false);
      setTrailerEditorOpen(false);
      setExtrasMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [trailerEditorOpen, extrasMenuOpen, trailersMenuOpen]);

  const selectSeasonCover = (s: SeriesSeasonCard) => {
    // Desktop left panel: portrait (landscape only if no portrait).
    const portrait = s.portrait_url || s.cover_url || null;
    // Stacked/banner & background: banner → landscape → portrait.
    const wide =
      s.banner_url || s.landscape_url || s.portrait_url || s.cover_url || null;
    setFocusCoverUrl(portrait);
    setFocusBgUrl(wide);
  };

  const selectVolumeCover = (v: {
    id?: string;
    cover_url?: string | null;
    portrait_url?: string | null;
    banner_url?: string | null;
    landscape_url?: string | null;
    display_date?: string | null;
    date_iso?: string | null;
    file_url?: string | null;
    open_url?: string | null;
  }) => {
    const portrait = v.portrait_url || v.cover_url || null;
    const wide =
      v.banner_url || v.landscape_url || v.portrait_url || v.cover_url || null;
    setActiveVolumeId(v.id || null);
    setFocusCoverUrl(portrait);
    setFocusBgUrl(wide);
    if (v.display_date || v.date_iso) {
      setVolumeDateLabel(
        v.display_date || formatTrackDate(v.date_iso) || null
      );
    }
    const url = (v.file_url || v.open_url || "").trim();
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  useEffect(() => {
    if (tab !== "episodes") return;
    if (!expandedSeasonId || moviesExpanded || extrasExpanded) return;
    const s = seasons.find((x) => x.id === expandedSeasonId);
    if (s) selectSeasonCover(s);
  }, [tab, expandedSeasonId, seasons, moviesExpanded, extrasExpanded]);

  const toggleSeason = (s: SeriesSeasonCard) => {
    if (expandedSeasonId !== s.id) {
      setExpandedSeasonId(s.id);
      setMoviesExpanded(false);
      setExtrasExpanded(false);
    } else {
      setExpandedSeasonId(null);
    }
    if (tab === "episodes") selectSeasonCover(s);
    onNavigate({
      subseriesId,
      seasonId: s.id,
      section: tab === "episodes" ? "episodes" : tabToSection(tab),
    });
  };

  const selectMovieBlock = () => {
    setMoviesExpanded(true);
    setExpandedSeasonId(null);
    setExtrasExpanded(false);
    const first = localMovies[0] || relatedMovies[0];
    const url =
      (first && "cover_url" in first
        ? (first as { cover_url?: string | null }).cover_url
        : null) || baseCover;
    setFocusCoverUrl(url || null);
    setFocusBgUrl(url || null);
  };

  const toggleExtras = () => {
    setExtrasExpanded((v) => {
      const next = !v;
      if (next) {
        setMoviesExpanded(false);
        setExpandedSeasonId(null);
      }
      return next;
    });
  };

  const openMediaCard = (item: SeriesMediaCard) => {
    if (item.path?.startsWith("playlist:")) {
      setOpedOpen(true);
      return;
    }
    if (item.navigate_band_id && item.navigate_release_id) {
      onOpenMusicRelease?.(item.navigate_band_id, item.navigate_release_id);
      return;
    }
    if (item.navigate_franchise_id || tab === "series") {
      const seriesId = item.navigate_franchise_id || item.id;
      if (seriesId && onOpenSeriesFranchise) {
        if (isBook || (isFilm && !isBook)) {
          saveSeriesEntryReferrer({
            kind: isBook ? "books" : "movies",
            franchiseId,
            ...(isBook ? { bookId: subseriesId } : { filmId: subseriesId }),
            section: "series",
            title: workName || franchiseName || title,
            universeId,
          });
        }
        onOpenSeriesFranchise(
          seriesId,
          item.navigate_subseries_id,
          universeId
        );
        return;
      }
    }
    const diskPath = (item.path || "").replace(/\\/g, "/");
    if (
      onOpenMoviesPath &&
      diskPath.toLowerCase().startsWith("movies/")
    ) {
      if (isBook) {
        saveSeriesEntryReferrer({
          kind: "books",
          franchiseId,
          bookId: subseriesId,
          section: "movies",
          title: workName || franchiseName || title,
          universeId,
        });
      }
      onOpenMoviesPath(diskPath);
      return;
    }
    if (
      onOpenBooksPath &&
      diskPath.toLowerCase().startsWith("books/")
    ) {
      if (isFilm && !isBook) {
        saveSeriesEntryReferrer({
          kind: "movies",
          franchiseId,
          filmId: subseriesId,
          section: "library",
          title: workName || franchiseName || title,
          universeId,
        });
      }
      onOpenBooksPath(diskPath);
      return;
    }
    if (
      onOpenSeriesFranchise &&
      diskPath.toLowerCase().startsWith("series/")
    ) {
      const parts = diskPath.split("/").filter(Boolean);
      const seriesId = parts[2];
      const subId = parts.length >= 4 ? parts[3] : undefined;
      if (seriesId) {
        if (isBook || (isFilm && !isBook)) {
          saveSeriesEntryReferrer({
            kind: isBook ? "books" : "movies",
            franchiseId,
            ...(isBook ? { bookId: subseriesId } : { filmId: subseriesId }),
            section: "series",
            title: workName || franchiseName || title,
            universeId,
          });
        }
        onOpenSeriesFranchise(seriesId, subId, universeId);
        return;
      }
    }
    if (isFilm && !isBook && tab === "movies" && item.id) {
      openSiblingFilm(item.id);
      return;
    }
    const url = item.open_url?.trim();
    if (!url) return;
    if (item.open_mode === "local") {
      if (!isBook && !isGame) {
        void openCatalogVideo({
          openUrl: url,
          playPath: item.path,
          playLocally: true,
          activity: {
            ...wrappedActivityContext,
            title: item.title || undefined,
            entityId: item.id || item.path || undefined,
            coverUrl: item.cover_url || baseCoverFront || undefined,
          },
        });
        return;
      }
      void fetch(url, { method: "POST" }).catch(() => {});
      return;
    }
    if (isBook || isGame) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    void openCatalogVideo({
      openUrl: url,
      playLocally,
      activity: {
        ...wrappedActivityContext,
        title: item.title || undefined,
        entityId: item.id || item.path || undefined,
        coverUrl: item.cover_url || baseCoverFront || undefined,
      },
    });
  };

  useEffect(() => {
    if (tab !== "overview") setMoreInfoOpen(false);
  }, [tab]);

  const resolvedLogoUrl =
    langLogo ||
    detail?.logo_url ||
    card?.logo_url ||
    overview?.logo_url ||
    franchiseLogoUrl ||
    null;
  // Leaf chrome icon must come from this work only — never the music-artist /
  // franchise icon (e.g. heartagram on a HIM video that has no Icon render).
  const resolvedIconUrl =
    detail?.icon_url || card?.icon_url || overview?.icon_url || null;
  if (resolvedLogoUrl) cachedLogoRef.current = resolvedLogoUrl;
  if (resolvedIconUrl) {
    cachedIconRef.current = resolvedIconUrl;
  } else if (!loading) {
    cachedIconRef.current = null;
  }
  const topLogoUrl = resolvedLogoUrl || cachedLogoRef.current;
  const topIconUrl = resolvedIconUrl || cachedIconRef.current;
  useEffect(() => {
    setLogoFailed(false);
    setIconFailed(false);
  }, [topLogoUrl, topIconUrl, subseriesId]);
  const showLogo = Boolean(topLogoUrl && !logoFailed);
  const showIcon = Boolean(topIconUrl && !iconFailed);
  const brandPending = loading && !showLogo && !showIcon;
  const showTitleFallback = !brandPending && !showLogo && !showIcon;
  const topIcon = showIcon ? (
    <img
      src={topIconUrl!}
      alt=""
      className="release-page__brand-icon"
      onError={() => setIconFailed(true)}
    />
  ) : null;
  const topLogo = showLogo ? (
    <img
      src={topLogoUrl!}
      alt=""
      className="release-page__brand-logo"
      onError={() => setLogoFailed(true)}
    />
  ) : null;

  const pageClass = [
    "release-page",
    "series-subseries-page",
    audioReleaseEmbed ? "series-subseries-page--audio-embed" : "",
    stacked ? "release-page--stacked" : "",
    mobilePortrait ? "series-subseries-page--mobile-portrait" : "",
    tabletPortrait ? "series-subseries-page--tablet-portrait" : "",
    mobileLandscape ? "release-page--mobile-landscape" : "",
    tabletLayout ? "release-page--tablet" : "",
    tabletPortrait ? "release-page--tablet-portrait" : "",
    tab === "overview" ? "release-page--overview" : "",
    tab === "overview" && overviewTab === "related"
      ? "release-page--related-open release-page--scroll"
      : "",
    bgLayers.current ? "release-page--has-bg" : "",
    pageBeatPlaying ? "release-page--beat-ready release-page--playing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const franchiseBackLabel = (
    backLabelOverride ||
    (isFilm ? workName : null) ||
    (isFilm ? franchiseName : null) ||
    overview?.name ||
    franchiseName ||
    "FRANCHISE"
  ).toUpperCase();
  const backUsesIcon = Boolean(franchiseIconUrl && stacked && !backLabelOverride);
  const backLabel = stacked
    ? backUsesIcon
      ? null
      : backLabelOverride
        ? backLabelOverride.toUpperCase()
        : "Back"
    : franchiseBackLabel;
  const backAriaLabel = `Back to ${franchiseBackLabel}`;
  const contentReady =
    Boolean(error) ||
    (!loading && (Boolean(overview) || Boolean(card && detail)));
  const leafTabsReveal = useFirstLoadIntro(
    contentReady,
    `leaf-tabs:${isFilm ? "film" : isBook ? "book" : isGame ? "game" : "series"}:${franchiseId}:${subseriesId}`
  );
  const leafOverviewTabsReveal = useFirstLoadIntro(
    contentReady && tab === "overview" && showLeafOverviewSubbar,
    `leaf-overview-tabs:${franchiseId}:${subseriesId}`
  );

  if (opedOpen) {
    return (
      <SeriesOpeningsEndingsPage
        franchiseId={franchiseId}
        franchiseName={overview?.name || franchiseName}
        onBack={() => setOpedOpen(false)}
        onImport={onImport}
        onSync={onSync}
        onChooseSource={onChooseSource}
        onSwitchProfile={onSwitchProfile}
        onEditProfile={onEditProfile}
        isAdmin={isAdmin}
        userId={userId}
        onOpenMusicRelease={onOpenMusicRelease}
        onOpenArtist={onOpenArtist}
      />
    );
  }

  return (
    <div className={pageClass}>
      <div className="release-page__bg-stack" aria-hidden>
        {bgLayers.outgoing ? (
          <div
            className="release-page__bg release-page__bg--visible release-page__bg--out"
            style={
              {
                backgroundImage: `url("${bgLayers.outgoing}")`,
              } as CSSProperties
            }
          />
        ) : null}
        {bgLayers.current ? (
          <div
            className={`release-page__bg release-page__bg--visible${
              bgLayers.outgoing ? " release-page__bg--in" : ""
            }`}
            style={
              {
                backgroundImage: `url("${bgLayers.current}")`,
              } as CSSProperties
            }
          />
        ) : null}
        <MediaBeatFx />
      </div>

      <div className="release-page__chrome">
        <header className="release-page__top">
          <div className="release-page__top-left">
            <button
              type="button"
              className="release-page__back"
              onClick={onBack}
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
              {backUsesIcon ? (
                <img
                  src={franchiseIconUrl!}
                  alt=""
                  className="series-subseries-page__back-icon"
                />
              ) : backLabel ? (
                <span
                  className={
                    backLabel === "Back"
                      ? "series-subseries-page__back-label series-subseries-page__back-label--short"
                      : "series-subseries-page__back-label"
                  }
                >
                  {backLabel}
                </span>
              ) : null}
            </button>
          </div>
          <div className="release-page__top-center">
            {topIcon ? (
              <MediaBeatFrame variant="logo">{topIcon}</MediaBeatFrame>
            ) : null}
            {topLogo ? (
              <MediaBeatFrame variant="logo">{topLogo}</MediaBeatFrame>
            ) : null}
            {showTitleFallback ? (
              <TopBarTitle text={title} className="release-page__brand-name" />
            ) : !topIcon && !topLogo ? (
              <span
                className="release-page__brand-logo release-page__brand-logo--pending"
                aria-hidden
              />
            ) : null}
          </div>
          <div className="release-page__top-right">
            {pullMissingBusy ? (
              <span className="muted">Fetching data, please wait...</span>
            ) : pullMissingStatus ? (
              <span className="muted">{pullMissingStatus}</span>
            ) : busy ? (
              <span className="muted">{busy}</span>
            ) : null}
            {!stacked && showMediaLayoutPicker ? (
              <ReleaseCardLayoutPicker
                value={cardLayout}
                onChange={setCardLayoutPersisted}
              />
            ) : null}
            {!stacked &&
            tab === "overview" &&
            overviewTab === "related" &&
            onSetOrientation ? (
              <CardOrientationPicker
                value={cardOrientation}
                onChange={onSetOrientation}
                includeBadge
              />
            ) : null}
            <ModuleHomeAudioPlayer
              module={
                (isGame
                  ? "games"
                  : isBook
                    ? "books"
                    : variant === "film"
                      ? "movies"
                      : "series") as ModuleHomeAudioKind
              }
              franchiseId={franchiseId}
              franchiseName={franchiseName || overview?.name || null}
              leafId={subseriesId}
              enabled
              onPlayingChange={setSeriesPlaying}
            />
            {siblings.length > 1 ? (
              <MediaInlineSearch
                mode="series-subseries"
                items={siblings.map((s) => ({ id: s.id, title: s.title }))}
                onSelectSubseries={(id) => {
                  if (id === subseriesId) return;
                  openSibling(id);
                }}
              />
            ) : null}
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
              editDataLabel={
                isGame
                  ? "Update game"
                  : isBook
                  ? "Update book"
                  : isFilm
                    ? "Update movie"
                    : "Update series"
              }
              editDataFlat
              onAddToUniverse={
                isAdmin ? () => setAddUniverseOpen(true) : undefined
              }
              addToUniverseLabel={
                leafUniverseMemberships.length > 0
                  ? "Edit in universe"
                  : "Add to universe"
              }
              menuChrome={
                stacked &&
                (showMediaLayoutPicker ||
                  (tab === "overview" &&
                    overviewTab === "related" &&
                    Boolean(onSetOrientation))) ? (
                  <>
                    {showMediaLayoutPicker ? (
                      <ReleaseCardLayoutMenu
                        value={cardLayout}
                        onChange={setCardLayoutPersisted}
                      />
                    ) : null}
                    {tab === "overview" &&
                    overviewTab === "related" &&
                    onSetOrientation ? (
                      <CardOrientationMenu
                        value={cardOrientation}
                        onChange={onSetOrientation}
                        includeBadge
                      />
                    ) : null}
                  </>
                ) : undefined
              }
              onEditAbout={
                isAdmin
                  ? () => {
                      if (overview) {
                        setAboutEditOpen(true);
                        return;
                      }
                      void fetchSeriesOverview(franchiseId)
                        .then((ov) => {
                          if (!ov) return;
                          setOverview(ov);
                          setAboutEditOpen(true);
                        })
                        .catch(() => {
                          /* keep menu usable; overview required for editor */
                        });
                    }
                  : undefined
              }
              onAddAudio={
                isAdmin && leafFolderPath
                  ? () => {
                      void (async () => {
                        try {
                          const result = await addLeafAudio(leafFolderPath);
                          if (result.created > 0) {
                            setRescanTick((t) => t + 1);
                            setError(null);
                          } else {
                            setError("Audio folder already present.");
                          }
                        } catch (e) {
                          setError(
                            e instanceof Error
                              ? e.message
                              : "Could not add audio folder."
                          );
                        }
                      })();
                    }
                  : undefined
              }
              onToggleOwned={
                userId && leafFolderPath
                  ? () => {
                      const next = !leafOwned;
                      void setLeafOwnership({
                        module: ownershipModule,
                        folder_path: leafFolderPath,
                        leaf_id: subseriesId || detail?.id || null,
                        owned: next,
                        ...(next ? {} : { signed: false }),
                      })
                        .then((s) => {
                          setLeafOwned(Boolean(s.owned));
                          setLeafSigned(Boolean(s.signed));
                          window.dispatchEvent(
                            new CustomEvent("leaf-ownership-changed", {
                              detail: { module: ownershipModule },
                            })
                          );
                        })
                        .catch(() => undefined);
                    }
                  : undefined
              }
              ownedActive={leafOwned}
              onToggleSigned={
                userId && leafFolderPath && isBook
                  ? () => {
                      const next = !leafSigned;
                      void setLeafOwnership({
                        module: "books",
                        folder_path: leafFolderPath,
                        leaf_id: subseriesId || detail?.id || null,
                        signed: next,
                        ...(next ? { owned: true } : {}),
                      })
                        .then((s) => {
                          setLeafOwned(Boolean(s.owned));
                          setLeafSigned(Boolean(s.signed));
                          window.dispatchEvent(
                            new CustomEvent("leaf-ownership-changed", {
                              detail: { module: "books" },
                            })
                          );
                          if (
                            Boolean(s.signed) &&
                            hasGallery &&
                            tab !== "gallery"
                          ) {
                            setSignedGalleryNudge(true);
                          }
                        })
                        .catch(() => undefined);
                    }
                  : undefined
              }
              signedActive={leafSigned}
              onAddMember={
                isAdmin
                  ? () => {
                      window.setTimeout(() => setAddCastOpen(true), 0);
                    }
                  : undefined
              }
              onAddLink={
                isAdmin &&
                showLeafOverviewSubbar &&
                tab === "overview" &&
                overviewTab === "links"
                  ? () => setAddLinkOpen(true)
                  : undefined
              }
              onAddSimilar={
                isAdmin &&
                showLeafOverviewSubbar &&
                tab === "overview" &&
                overviewTab === "related" &&
                relatedTab !== "universe"
                  ? () => setAddRelatedOpen(true)
                  : undefined
              }
              addSimilarLabel={
                relatedTab === "creator"
                  ? isBook
                    ? "Add same author book"
                    : isGame
                      ? "Add same author games"
                      : isFilm
                        ? "Add same crew film"
                        : "Add same author series"
                  : isBook
                    ? "Add similar book"
                    : isGame
                      ? "Add similar games"
                      : isFilm
                        ? "Add similar film"
                        : "Add similar series"
              }
              onRefreshMetadata={
                isAdmin
                  ? () => {
                      setMetadataFetching(true);
                      void (isBook
                        ? Promise.resolve()
                        : isGame
                          ? refreshGamesGameMetadata(subseriesId)
                        : isFilm
                          ? refreshMoviesFilmMetadata(subseriesId, true)
                          : refreshSeriesMetadata(franchiseId, refreshBio)
                      )
                        .then(() => {
                          setRescanTick((t) => t + 1);
                          return loadCard();
                        })
                        .catch((e) =>
                          setError(
                            e instanceof Error ? e.message : String(e)
                          )
                        )
                        .finally(() => setMetadataFetching(false));
                    }
                  : undefined
              }
              refreshIncludeBio={!isLeafMedia ? refreshBio : undefined}
              onRefreshIncludeBioChange={
                isAdmin && !isLeafMedia ? setRefreshBio : undefined
              }
              onUpdateProviderFolders={
                isAdmin && !isFilm && !isBook && !isGame
                  ? () => {
                      setPullMissingBusy(true);
                      setPullMissingStatus("");
                      void updateSeriesFoldersFromTmdb(
                        franchiseId,
                        subseriesId
                      )
                        .then((result) => {
                          // Clear chrome wait as soon as the pull returns.
                          setPullMissingBusy(false);
                          if (result.errors?.length && !result.created?.length) {
                            setError(result.errors[0]);
                          } else {
                            setPullMissingStatus("Fetching finished");
                          }
                          setMediaReady(false);
                          setRescanTick((t) => t + 1);
                          return loadCard();
                        })
                        .catch((e) => {
                          setPullMissingBusy(false);
                          setError(
                            e instanceof Error ? e.message : String(e)
                          );
                        });
                    }
                  : undefined
              }
              updateProviderFoldersLabel="Pull missing"
              onRescanLibrary={
                isAdmin
                  ? () => {
                      void rescanSeriesLocalData(true)
                        .then(() => {
                          setMediaReady(false);
                          setRescanTick((t) => t + 1);
                          void loadCard();
                        })
                        .catch(() => {});
                    }
                  : undefined
              }
              onSetRemoteMedia={
                isAdmin
                  ? () => setRemoteMediaOpen(true)
                  : undefined
              }
              setRemoteMediaLabel={
                isBook
                  ? "Set volumes"
                  : isFilm
                    ? "Set links"
                    : isGame
                      ? "Set videos"
                      : "Set episodes"
              }
              embeddedReleaseMenu={
                audioReleaseEmbed && embedChrome?.admin
                  ? embedChrome.admin
                  : null
              }
            />
          </div>
        </header>

        {metadataFetching ? (
          <div
            className="release-page__fetch-overlay"
            role="status"
            aria-live="polite"
          >
            <MyStackIcon
              className="release-page__fetch-overlay-logo"
              size={52}
            />
            <p className="release-page__fetch-overlay-msg">
              Fetching data, please wait...
            </p>
          </div>
        ) : null}

        <FirstLoadNavSlot
          open={leafTabsReveal.show}
          intro={leafTabsReveal.intro}
        >
          <nav className="release-page__tabs" aria-label="Subseries sections">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={tab === t.id ? "active" : ""}
                onClick={() => setTab(t.id)}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </FirstLoadNavSlot>

        {tab === "games" && gamePlatforms.length > 1 ? (
          <div
            className="series-section-subbar"
            role="tablist"
            aria-label="Game platforms"
          >
            <button
              type="button"
              className={gamePlatform === "all" ? "active" : ""}
              onClick={() => setGamePlatform("all")}
            >
              All
            </button>
            {gamePlatforms.map((p) => (
              <button
                key={p}
                type="button"
                className={gamePlatform === p ? "active" : ""}
                onClick={() => setGamePlatform(p)}
              >
                {p}
              </button>
            ))}
          </div>
        ) : null}

        <FirstLoadNavSlot
          open={leafOverviewTabsReveal.show}
          intro={leafOverviewTabsReveal.intro}
        >
          <nav className="artist-page__subtabs" aria-label="Overview sections">
            {(
              [
                ["about", "ABOUT"] as const,
                ...(isAdmin || overview?.links?.categories?.length
                  ? ([["links", "LINKS"]] as const)
                  : []),
                ...(showLeafRelated || isAdmin
                  ? ([["related", "RELATED"]] as const)
                  : []),
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={overviewTab === id ? "active" : ""}
                onClick={() => {
                  if (id === "related") {
                    const firstUniverse = relatedUniverseRows[0]?.[3];
                    setRelatedTab(
                      relatedUniverseRows.length ? "universe" : "creator"
                    );
                    onNavigate({
                      subseriesId,
                      seasonId: expandedSeasonId || seasonId,
                      section: "overview",
                      overviewTab: "related",
                      universeId: firstUniverse,
                    });
                    return;
                  }
                  onNavigate({
                    subseriesId,
                    seasonId: expandedSeasonId || seasonId,
                    section: "overview",
                    overviewTab: id,
                  });
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        </FirstLoadNavSlot>

        {tab === "overview" &&
        showLeafOverviewSubbar &&
        overviewTab === "related" ? (
          <nav className="artist-page__subtabs artist-page__related-subtabs">
            {(
              [
                ...relatedUniverseRows,
                [
                  "creator",
                  "SAME TALENT",
                  overview?.related?.creator_count ??
                    overview?.related?.creator?.length ??
                    0,
                  null,
                ] as const,
                [
                  "similar",
                  isBook
                    ? "SIMILAR BOOKS"
                    : isGame
                      ? "SIMILAR GAMES"
                      : isFilm
                        ? "SIMILAR MOVIES"
                        : "SIMILAR SERIES",
                  overview?.related?.similar_count ??
                    overview?.related?.similar?.length ??
                    0,
                  null,
                ] as const,
              ] as const
            ).map((row) => {
              const [id, label, count, tabUniverseId] = row;
              const active =
                id === "universe"
                  ? relatedTab === "universe" &&
                    (universeId === tabUniverseId ||
                      (universeId == null &&
                        tabUniverseId === relatedUniverseRows[0]?.[3]))
                  : relatedTab === id;
              return (
                <button
                  key={id === "universe" ? `universe-${tabUniverseId}` : id}
                  type="button"
                  className={active ? "active" : ""}
                  onClick={() => {
                    setRelatedTab(id);
                    if (id === "universe" && tabUniverseId != null) {
                      onNavigate({
                        subseriesId,
                        section: "overview",
                        overviewTab: "related",
                        universeId: tabUniverseId,
                      });
                    } else if (universeId != null) {
                      onNavigate({
                        subseriesId,
                        section: "overview",
                        overviewTab: "related",
                        universeId: undefined,
                      });
                    }
                  }}
                >
                  <span>
                    {label}
                    <span className="artist-page__lineup-count">{count}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        ) : null}

        {audioReleaseEmbed && embedChrome && embedChrome.tabs.length > 1 ? (
          <div
            className="series-section-subbar"
            role="tablist"
            aria-label="Release sections"
          >
            {embedChrome.tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={embedChrome.tab === t.id ? "active" : ""}
                onClick={() => embedChrome.onTab(t.id)}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        ) : null}

        {tab === "audio" &&
        audioEmbed.mode === "grid" &&
        audioCategories.length > 1 ? (
          <div
            className="series-section-subbar"
            role="tablist"
            aria-label="Audio categories"
          >
            <button
              type="button"
              className={audioCategory === "all" ? "active" : ""}
              onClick={() => setAudioCategory("all")}
            >
              All
            </button>
            {audioCategories.map((c) => (
              <button
                key={c.key}
                type="button"
                className={audioCategory === c.key ? "active" : ""}
                onClick={() => setAudioCategory(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : null}

        {tab === "gallery" && gallerySections.length > 1 ? (
          <div
            className="series-section-subbar"
            role="tablist"
            aria-label="Gallery folders"
          >
            {gallerySections.map((s) => (
              <button
                key={s.key}
                type="button"
                className={gallerySectionKey === s.key ? "active" : ""}
                onClick={() => setGallerySectionKey(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : null}

        {tab === "gallery" && galleryPeople.length > 1 ? (
          <div
            className="series-section-subbar"
            role="tablist"
            aria-label="Exclusive people"
          >
            {galleryPeople.map((s) => (
              <button
                key={s.key}
                type="button"
                className={galleryPersonKey === s.key ? "active" : ""}
                onClick={() => {
                  setGalleryPersonKey(s.key);
                  setGallerySubsectionKey("");
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : null}

        {tab === "gallery" && gallerySubsections.length > 1 ? (
          <div
            className="series-section-subbar"
            role="tablist"
            aria-label="Exclusive folders"
          >
            {gallerySubsections.map((s) => (
              <button
                key={s.key}
                type="button"
                className={gallerySubsectionKey === s.key ? "active" : ""}
                onClick={() => setGallerySubsectionKey(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : null}

        {tab === "series" && showSeriesOfficialBar ? (
          <OfficialUnofficialBar
            officialOnly={officialOnly}
            onChange={setOfficialOnly}
          />
        ) : null}
        {tab === "movies" && showMovieOfficialBar ? (
          <OfficialUnofficialBar
            officialOnly={officialOnly}
            onChange={setOfficialOnly}
          />
        ) : null}
        {tab === "library" && showLibraryOfficialBar ? (
          <OfficialUnofficialBar
            officialOnly={officialOnly}
            onChange={setOfficialOnly}
          />
        ) : null}
      </div>

      <div className="release-page__body">
        {!contentReady ? (
          <PlaylistBoot
            className="playlist-boot--compact"
            label={
              isBook
                ? "Loading book…"
                : isFilm
                  ? "Loading film…"
                  : "Loading show…"
            }
          />
        ) : audioReleaseEmbed && audioEmbed.mode === "release" ? (
          <EmbeddedLeafRelease
            bandId={audioEmbed.bandId}
            releaseId={audioEmbed.releaseId}
            isAdmin={isAdmin}
            userId={userId}
            onImport={onImport}
            onSync={onSync}
            onChooseSource={onChooseSource}
            onSwitchProfile={onSwitchProfile}
            onEditProfile={onEditProfile}
            onOpenArtist={onOpenArtist}
            onGoToReleasePage={goToEmbeddedReleasePage}
            onEmbedChromeChange={setEmbedChrome}
          />
        ) : (
          <>
        <aside
          className={`release-page__panel series-subseries-page__leaf-panel${
            stacked ? " series-subseries-page__panel--banner" : ""
          }`}
        >
          <div className="release-page__panel-content">
            <div className="release-page__art">
              <div
                className={`release-page__art-stage${
                  stacked
                    ? " release-page__art-stage--banner"
                    : " release-page__art-stage--cover-only"
                }`}
              >
                <span
                  className={`release-page__cover-wrap${
                    stacked ? " release-page__cover-wrap--banner" : ""
                  }${
                    stacked && seasonLogoUrl
                      ? " release-page__cover-wrap--season-logo"
                      : ""
                  }${canFlipCover ? " release-page__cover-wrap--flippable" : ""}${
                    coverFlipped ? " release-page__cover-wrap--flipped" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="release-page__cover-flip"
                    onClick={(e) => {
                      if (stacked && galleryPath) {
                        void openCoverArtworkViewer();
                      } else if (canFlipCover) {
                        setCoverFlipped((f) => !f);
                      }
                      e.currentTarget.blur();
                    }}
                    aria-label={
                      stacked && galleryPath
                        ? "Browse artwork"
                        : canFlipCover
                          ? "Flip cover"
                          : undefined
                    }
                    disabled={
                      stacked ? !galleryPath : !canFlipCover
                    }
                  >
                    <span className="release-page__cover-scene">
                      <span className="release-page__cover-face release-page__cover-face--front">
                        <img
                          key={`${flipFrontUrl || "empty"}|${rescanTick}|front`}
                          src={
                            flipFrontUrl
                              ? rescanTick > 0 && !flipFrontUrl.includes("&v=")
                                ? `${flipFrontUrl}${flipFrontUrl.includes("?") ? "&" : "?"}_r=${rescanTick}`
                                : flipFrontUrl
                              : undefined
                          }
                          alt=""
                          className={`release-page__cover${
                            stacked ? " release-page__cover--banner" : ""
                          }${flipFrontUrl ? "" : " release-page__cover--placeholder"}`}
                          draggable={false}
                        />
                      </span>
                      {canFlipCover && flipBackUrl ? (
                        <span className="release-page__cover-face release-page__cover-face--back">
                          <img
                            src={flipBackUrl}
                            alt=""
                            className="release-page__cover release-page__cover--back"
                            draggable={false}
                          />
                        </span>
                      ) : null}
                    </span>
                  </button>
                  {!coverFlipped && galleryPath ? (
                    <button
                      type="button"
                      className="release-page__cover-zoom"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openCoverArtworkViewer();
                      }}
                      aria-label="Browse artwork"
                    >
                      <IconZoom />
                    </button>
                  ) : null}
                  {stacked && seasonLogoUrl ? (
                    <span className="series-subseries-page__season-logo-glass">
                      <img
                        className="series-subseries-page__season-logo series-subseries-page__season-logo--on-banner"
                        src={seasonLogoUrl}
                        alt={activeSeason?.title || ""}
                      />
                    </span>
                  ) : null}
                </span>
              </div>
            </div>

            {stacked && tab === "overview" ? (
              <button
                type="button"
                className={`series-subseries-page__more-info release-page__more-info--release${
                  moreInfoOpen ? " is-open" : ""
                }`}
                aria-expanded={moreInfoOpen}
                onClick={() => setMoreInfoOpen((v) => !v)}
              >
                {title}
              </button>
            ) : null}

            <MsDisclosure
              open={!stacked || (tab === "overview" && moreInfoOpen)}
            >
            <div
              className={`release-page__panel-meta${
                stacked ? " series-subseries-page__panel-meta--glass" : ""
              }`}
            >
              <div className="release-page__panel-body">
                {overview?.music_band_id && bandOverview ? (
                  <div className="release-page__brand-row">
                    {(() => {
                      const releaseDate =
                        detail?.date_iso ||
                        card?.date_iso ||
                        overviewDate ||
                        null;
                      const icon = artistBrandForRelease(
                        bandOverview,
                        releaseDate,
                        "icon"
                      );
                      const logo = artistBrandForRelease(
                        bandOverview,
                        releaseDate,
                        "logo"
                      );
                      const openArtist = () => {
                        const bandId = overview.music_band_id;
                        if (!bandId) return;
                        saveArtistEntryReferrer({
                          source: isFilm
                            ? "movies"
                            : isBook
                              ? "books"
                              : "series",
                          section: isFilm
                            ? "video"
                            : isBook
                              ? "library"
                              : "series",
                          franchiseId,
                          franchiseName,
                          filmId: variant === "film" ? subseriesId : undefined,
                          bookId: variant === "book" ? subseriesId : undefined,
                          backLabel: title || overview.name || franchiseName,
                          fromTab:
                            getMediaEntrySource() === "home"
                              ? "home"
                              : "catalog",
                        });
                        onOpenArtist?.(bandId);
                      };
                      if (icon || logo) {
                        return (
                          <button
                            type="button"
                            className="release-page__artist-link release-page__brand-row-btn"
                            onClick={openArtist}
                            aria-label={`Open ${bandOverview.name}`}
                          >
                            {icon ? (
                              <MediaBeatFrame variant="logo">
                                <img
                                  src={icon}
                                  alt=""
                                  className="release-page__meta-icon"
                                />
                              </MediaBeatFrame>
                            ) : null}
                            {logo ? (
                              <MediaBeatFrame variant="logo">
                                <img
                                  src={logo}
                                  alt=""
                                  className="release-page__meta-logo"
                                />
                              </MediaBeatFrame>
                            ) : null}
                          </button>
                        );
                      }
                      return (
                        <button
                          type="button"
                          className="release-page__artist-link release-page__artist-link--text"
                          onClick={openArtist}
                        >
                          {bandOverview.name}
                        </button>
                      );
                    })()}
                  </div>
                ) : null}
                <div className="release-page__panel-head">
                  {!hideSubseriesTitle ? (
                    <h1 className="release-page__album-title">{title}</h1>
                  ) : null}
                  {tab === "episodes" &&
                  activeSeason &&
                  !moviesExpanded &&
                  !extrasExpanded ? (
                    seasonLogoUrl && !stacked ? (
                      <img
                        className="series-subseries-page__season-logo"
                        src={seasonLogoUrl}
                        alt={activeSeason.title}
                      />
                    ) : !seasonLogoUrl ? (
                      <p className="series-subseries-page__season-line">
                        {activeSeason.title}
                      </p>
                    ) : null
                  ) : moviesExpanded && tab === "episodes" ? (
                    <p className="series-subseries-page__season-line">Movies</p>
                  ) : extrasExpanded && tab === "episodes" ? (
                    <p className="series-subseries-page__season-line">Extras</p>
                  ) : null}
                  {dateLabel ? (
                    <p className="release-page__date">{dateLabel}</p>
                  ) : null}
                  <p className="release-page__type-line">
                    <button
                      type="button"
                      className="release-page__type-link"
                      onClick={() =>
                        onBrowseCatalog?.({ mode: "name" })
                      }
                    >
                      {isBook
                        ? screenKindLabel("book", {
                            kindLabel: overview?.kind_label,
                            parentGenreNames: overview?.parent_genre_names,
                            genres:
                              overview?.genres ||
                              scopedMeta?.genres ||
                              [],
                          })
                        : isGame
                          ? "Video game"
                          : screenKindLabel(
                            variant === "film" ? "film" : "series",
                            {
                              kindLabel: overview?.kind_label,
                              parentGenreNames: overview?.parent_genre_names,
                              genres:
                                subseriesId && overview?.subseries_meta?.[subseriesId]
                                  ?.genres
                                  ? overview.subseries_meta[subseriesId]!.genres
                                  : overview?.genres,
                            }
                          )}
                    </button>
                    {creators.length ? (
                      <>
                        {" "}
                        by{" "}
                        {creators.map((w, i) => (
                          <span key={w}>
                            {i > 0 ? (i === creators.length - 1 ? " and " : ", ") : null}
                            <button
                              type="button"
                              className="release-page__artist-link release-page__artist-link--inline"
                              onClick={() =>
                                onBrowseCatalog?.(
                                  isGame
                                    ? { mode: "developer", developer: w }
                                    : { mode: "writer", writer: w }
                                )
                              }
                            >
                              {w}
                            </button>
                          </span>
                        ))}
                      </>
                    ) : null}
                  </p>
                  {isGame && uniqueDirectors.length ? (
                    <p className="release-page__type-line">
                      Directed by{" "}
                      {uniqueDirectors.map((name, i) => (
                        <span key={name}>
                          {i > 0
                            ? i === uniqueDirectors.length - 1
                              ? " and "
                              : ", "
                            : null}
                          <button
                            type="button"
                            className="release-page__artist-link release-page__artist-link--inline"
                            onClick={() =>
                              onBrowseCatalog?.({
                                mode: "writer",
                                writer: name,
                              })
                            }
                          >
                            {name}
                          </button>
                        </span>
                      ))}
                    </p>
                  ) : null}
                  {(() => {
                    // Artist-linked leaves already show the band logo under the
                    // cover — "Part of the … franchise" would be redundant/wrong.
                    if (overview?.music_band_id) return null;
                    const leafTitle = (title || card?.title || "").trim();
                    const parentName = (
                      franchiseName ||
                      workName ||
                      overview?.work?.name ||
                      overview?.name ||
                      ""
                    ).trim();
                    const sameAsParent =
                      Boolean(parentName) &&
                      Boolean(leafTitle) &&
                      slugMatch(parentName, leafTitle);
                    // Nested leaf under a franchise/work (subseries, film, book).
                    const nested =
                      Boolean(franchiseId) &&
                      Boolean(parentName) &&
                      Boolean(leafTitle) &&
                      !sameAsParent;
                    // Same-named leaves (e.g. show "Dragon Ball" under franchise
                    // "Dragon Ball") still show when sibling series exist.
                    const hasSiblings = siblings.some(
                      (s) =>
                        s.id !== subseriesId &&
                        !slugMatch(s.title || "", leafTitle)
                    );
                    if (
                      !nested &&
                      !(hasSiblings && parentName && Boolean(franchiseId))
                    )
                      return null;
                    if (!parentName) return null;
                    return (
                      <p className="release-page__type-line">
                        Part of the{" "}
                        <button
                          type="button"
                          className="release-page__artist-link release-page__artist-link--inline"
                          onClick={() =>
                            onNavigate({
                              franchiseId,
                              subseriesId: undefined,
                              section: "overview",
                              overviewTab: "about",
                            })
                          }
                        >
                          {parentName}
                        </button>{" "}
                        franchise
                      </p>
                    );
                  })()}
                  {(() => {
                    const memberships = leafUniverseMemberships;
                    if (!memberships.length) return null;
                    const plural = memberships.length > 1;
                    return (
                      <p className="release-page__type-line series-subseries-page__universe-line">
                        Part of the{" "}
                        {memberships.map((u, i) => (
                          <span key={u.id}>
                            {i > 0
                              ? i === memberships.length - 1
                                ? " and "
                                : ", "
                              : null}
                            <button
                              type="button"
                              className="release-page__artist-link release-page__artist-link--inline"
                              onClick={() => {
                                onOpenUniverseParent?.(u.id, u.name);
                              }}
                            >
                              {u.name}
                            </button>
                          </span>
                        ))}{" "}
                        {plural ? "universes" : "universe"}
                      </p>
                    );
                  })()}
                </div>
                {genres.length > 0 ? (
                  <div className="release-page__panel-credits">
                    <p className="release-page__subgenres">
                      {genres.map((g, i) => (
                        <span
                          key={String(g.id)}
                          className="release-page__subgenre-item"
                        >
                          {i > 0 && i % 2 === 0 ? <br /> : null}
                          {i > 0 && i % 2 !== 0 ? " · " : null}
                          <button
                            type="button"
                            className="release-page__genre-link"
                            onClick={() =>
                              onBrowseCatalog?.({
                                mode: "genre",
                                subgenreId:
                                  typeof g.id === "number" ? g.id : undefined,
                                genreName: g.name || undefined,
                              })
                            }
                          >
                            {g.name}
                          </button>
                        </span>
                      ))}
                    </p>
                  </div>
                ) : null}
                {country?.name ? (
                  <p className="release-page__track-panel-line series-subseries-page__country">
                    <span
                      className="series-subseries-page__meta-icon"
                      aria-label="Country"
                      title="Country"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle
                          cx="12"
                          cy="12"
                          r="9"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                        />
                        <path
                          d="M3 12h18M12 3c2.5 2.8 3.75 5.8 3.75 9S14.5 18.2 12 21c-2.5-2.8-3.75-5.8-3.75-9S9.5 5.8 12 3z"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                        />
                      </svg>
                    </span>{" "}
                    <button
                      type="button"
                      className="release-page__person-link series-subseries-page__country-link"
                      onClick={() =>
                        onBrowseCatalog?.({
                          mode: "country",
                          countryId: country.id,
                        })
                      }
                    >
                      {country.iso ? (
                        <span
                          className={`fi fi-${country.iso.toLowerCase()} series-subseries-page__country-flag`}
                          aria-hidden
                        />
                      ) : null}
                      {country.name}
                    </button>
                  </p>
                ) : null}
                {languageOpts.length ? (
                  <p className="release-page__track-panel-line series-subseries-page__lang-line">
                    <span
                      className="series-subseries-page__meta-icon"
                      aria-label="Languages"
                      title="Languages"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          d="M4 6.5h9.5a1.5 1.5 0 011.5 1.5v5a1.5 1.5 0 01-1.5 1.5H9l-3 3v-3H4A1.5 1.5 0 012.5 13V8A1.5 1.5 0 014 6.5z"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M12.5 4.5H20a1.5 1.5 0 011.5 1.5v5a1.5 1.5 0 01-1.5 1.5h-1.5v2.5l-2.5-2.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>{" "}
                    <span className="series-subseries-page__lang-pills">
                      {languageOpts.map((o, i) => (
                        <span key={o.code}>
                          {i > 0 ? (
                            <span className="series-subseries-page__lang-sep">
                              {" "}
                              ·{" "}
                            </span>
                          ) : null}
                          {languagesSwitchable ? (
                            <button
                              type="button"
                              className={`series-subseries-page__lang-pill${
                                activeLanguage &&
                                activeLanguage.toLowerCase() ===
                                  o.code.toLowerCase()
                                  ? " is-active"
                                  : ""
                              }`}
                              onClick={() => selectLanguage(o.code)}
                            >
                              {o.label}
                            </button>
                          ) : (
                            <span className="release-page__person-link--static">
                              {o.label}
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="release-page__panel-bottom">
                {isGame &&
                (canPlayGame ||
                  filmExtraItems.length > 0 ||
                  trailerItems.length > 0 ||
                  trailerUrl) ? (
                  <div className="series-film-play-actions">
                    {canPlayGame ? (
                      <div className="series-film-play-actions__primary">
                        {filmOpenUrl &&
                        /^https?:\/\//i.test(filmOpenUrl.trim()) ? (
                          <a
                            className="series-film-play-actions__btn series-film-play-actions__btn--primary"
                            href={filmOpenUrl.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <IconMediaGames className="series-film-play-actions__btn-icon" />
                            Play game
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="series-film-play-actions__btn series-film-play-actions__btn--primary"
                            onClick={() => playGame()}
                          >
                            <IconMediaGames className="series-film-play-actions__btn-icon" />
                            {mobileGamesPlay ? "Play on device" : "Play game"}
                          </button>
                        )}
                        {showLaunchOnPc ? (
                          <button
                            type="button"
                            className="series-film-play-actions__btn"
                            onClick={() => playGame({ launchOnPc: true })}
                          >
                            Launch on PC
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    {filmExtraItems.length > 0 ||
                    trailerItems.length > 0 ||
                    trailerUrl ? (
                      <div className="series-film-play-actions__secondary">
                        {trailerItems.length > 0 || trailerUrl ? (
                          <div
                            className="series-film-play-actions__trailer-row"
                            ref={trailerBubbleRef}
                          >
                            <button
                              type="button"
                              className="series-film-play-actions__btn"
                              onClick={toggleTrailersMenu}
                            >
                              <IconVideo className="series-film-play-actions__btn-icon" />
                              {stacked ? "Trailer" : "Play trailer"}
                            </button>
                          </div>
                        ) : null}
                        {filmExtraItems.length > 0 ? (
                          <div
                            className="series-film-play-actions__extras-wrap"
                            ref={extrasBubbleRef}
                          >
                            <button
                              type="button"
                              className="series-film-play-actions__btn"
                              onClick={toggleExtrasMenu}
                            >
                              <IconVideo className="series-film-play-actions__btn-icon" />
                              {stacked ? "Extras" : "Play extras"}
                            </button>
                            {extrasMenuOpen && filmExtraItems.length > 1 ? (
                              <div className="series-film-bubble series-film-bubble--extras">
                                {filmExtraItems.map((ep) => (
                                  <button
                                    key={ep.id}
                                    type="button"
                                    className="series-film-bubble__item"
                                    onClick={() => playExtra(ep)}
                                  >
                                    {ep.title}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {isBook && canPlayFilm && filmPlayUrl && filmVersions.length <= 1 ? (
                  <div className="series-film-play-actions">
                    <div className="series-film-play-actions__primary">
                      <button
                        type="button"
                        className="series-film-play-actions__btn series-film-play-actions__btn--primary"
                        onClick={() => playFilmInTab(filmPlayUrl)}
                      >
                        {stacked ? "Read" : "Read"}
                      </button>
                    </div>
                  </div>
                ) : null}

                {isFilm &&
                !isBook &&
                (canPlayFilm ||
                  filmExtraItems.length > 0 ||
                  trailerUrl ||
                  isAdmin) ? (
                  <div className="series-film-play-actions">
                    {canPlayFilm && filmPlayUrl ? (
                      <div className="series-film-play-actions__primary">
                        <button
                          type="button"
                          className="series-film-play-actions__btn series-film-play-actions__btn--primary"
                          onClick={() => playFilmInTab(filmPlayUrl)}
                        >
                          <IconVideo className="series-film-play-actions__btn-icon" />
                          {isBook
                            ? stacked
                              ? "Read"
                              : "Read"
                            : stacked
                              ? "Play"
                              : "Play video"}
                        </button>
                      </div>
                    ) : null}
                    {filmExtraItems.length > 0 ||
                    trailerUrl ||
                    isAdmin ? (
                      <div className="series-film-play-actions__secondary">
                        {filmExtraItems.length > 0 ? (
                          <div
                            className="series-film-play-actions__extras-wrap"
                            ref={extrasBubbleRef}
                          >
                            <button
                              type="button"
                              className="series-film-play-actions__btn"
                              onClick={toggleExtrasMenu}
                            >
                              <IconVideo className="series-film-play-actions__btn-icon" />
                              {stacked ? "Extras" : "Play extras"}
                            </button>
                            {extrasMenuOpen && filmExtraItems.length > 1 ? (
                              <div className="series-film-bubble series-film-bubble--extras">
                                {filmExtraItems.map((ep) => (
                                  <button
                                    key={ep.id}
                                    type="button"
                                    className="series-film-bubble__item"
                                    onClick={() => playExtra(ep)}
                                  >
                                    {ep.title}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                        {trailerUrl ? (
                          <div
                            className="series-film-play-actions__trailer-row"
                            ref={trailerBubbleRef}
                          >
                            <button
                              type="button"
                              className="series-film-play-actions__btn"
                              onClick={() =>
                                window.open(
                                  trailerUrl,
                                  "_blank",
                                  "noopener,noreferrer"
                                )
                              }
                            >
                              <IconVideo className="series-film-play-actions__btn-icon" />
                              {stacked ? "Trailer" : "Play trailer"}
                            </button>
                            {isAdmin ? (
                              <button
                                type="button"
                                className="series-film-play-actions__edit"
                                onClick={openTrailerEditor}
                                aria-label="Edit trailer URL"
                                title="Edit trailer URL"
                              >
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                  <path
                                    d="M4 17.25V20h2.75L17.81 8.94l-2.75-2.75L4 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 2.75 2.75 1.83-1.83z"
                                    fill="currentColor"
                                  />
                                </svg>
                              </button>
                            ) : null}
                            {trailerEditorOpen ? (
                              <div className="series-film-bubble series-film-bubble--trailer">
                                <div className="series-film-bubble__row">
                                  <input
                                    className="series-film-bubble__input"
                                    type="url"
                                    value={trailerDraft}
                                    placeholder="YouTube trailer URL"
                                    style={{
                                      width: `${Math.max(
                                        16,
                                        Math.min(48, trailerDraft.length + 2)
                                      )}ch`,
                                    }}
                                    onChange={(e) =>
                                      setTrailerDraft(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") saveTrailer();
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="series-film-bubble__save"
                                    onClick={saveTrailer}
                                    aria-label="Save trailer URL"
                                  >
                                    <IconCheck />
                                  </button>
                                </div>
                                {trailerSaveError ? (
                                  <p className="series-film-bubble__error muted">
                                    {trailerSaveError}
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        ) : isAdmin ? (
                          <div
                            className="series-film-play-actions__trailer-row"
                            ref={trailerBubbleRef}
                          >
                            <button
                              type="button"
                              className="series-film-play-actions__btn series-film-play-actions__btn--muted"
                              onClick={openTrailerEditor}
                            >
                              <IconVideo className="series-film-play-actions__btn-icon" />
                              Add trailer
                            </button>
                            {trailerEditorOpen ? (
                              <div className="series-film-bubble series-film-bubble--trailer">
                                <div className="series-film-bubble__row">
                                  <input
                                    className="series-film-bubble__input"
                                    type="url"
                                    value={trailerDraft}
                                    placeholder="YouTube trailer URL"
                                    style={{
                                      width: `${Math.max(
                                        16,
                                        Math.min(48, trailerDraft.length + 2)
                                      )}ch`,
                                    }}
                                    onChange={(e) =>
                                      setTrailerDraft(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") saveTrailer();
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="series-film-bubble__save"
                                    onClick={saveTrailer}
                                    aria-label="Save trailer URL"
                                  >
                                    <IconCheck />
                                  </button>
                                </div>
                                {trailerSaveError ? (
                                  <p className="series-film-bubble__error muted">
                                    {trailerSaveError}
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {publisher ? (
                  <div className="release-page__label">
                    <button
                      type="button"
                      className="release-page__label-logo-btn"
                      onClick={() =>
                        onBrowseCatalog?.({
                          mode: "publisher",
                          publisher,
                        })
                      }
                      aria-label={
                        isGame
                          ? `Published by ${publisher}`
                          : `Distributed by ${publisher}`
                      }
                      title={
                        isGame
                          ? `Published by ${publisher}`
                          : `Distributed by ${publisher}`
                      }
                    >
                      <img
                        src={distributor?.logo || DEFAULT_LABEL_URL}
                        alt={publisher}
                        className="release-page__label-logo"
                        onError={(e) => {
                          const el = e.currentTarget;
                          if (!el.src.includes("/default/label")) {
                            el.src = DEFAULT_LABEL_URL;
                          }
                        }}
                      />
                    </button>
                  </div>
                ) : null}
                {!stacked ? (
                  <div className="release-page__panel-footer">
                    <div className="release-page__panel-bottom-bar">
                      {prevNeighbor ? (
                        <NeighborLink
                          label={prevNeighbor.label}
                          direction="prev"
                          onClick={prevNeighbor.onClick}
                        />
                      ) : (
                        <span className="release-page__neighbor-spacer" />
                      )}
                      {nextNeighbor ? (
                        <NeighborLink
                          label={nextNeighbor.label}
                          direction="next"
                          onClick={nextNeighbor.onClick}
                        />
                      ) : (
                        <span className="release-page__neighbor-spacer" />
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
            </MsDisclosure>

            {stacked ? (
              <div className="release-page__panel-footer series-subseries-page__neighbors">
                <div className="release-page__panel-bottom-bar">
                  {prevNeighbor ? (
                    <NeighborLink
                      label={prevNeighbor.label}
                      direction="prev"
                      onClick={prevNeighbor.onClick}
                    />
                  ) : (
                    <span className="release-page__neighbor-spacer" />
                  )}
                  {nextNeighbor ? (
                    <NeighborLink
                      label={nextNeighbor.label}
                      direction="next"
                      onClick={nextNeighbor.onClick}
                    />
                  ) : (
                    <span className="release-page__neighbor-spacer" />
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </aside>

        <main className="release-page__main">
          {loading && !card && !detail ? (
            <PlaylistBoot
              className="playlist-boot--compact"
              label={isFilm ? "Loading film…" : "Loading subseries…"}
            />
          ) : null}
          {error ? (
            <p className="error artist-section-empty">{error}</p>
          ) : null}

          {!error &&
          (card || detail || overview) &&
          tab === "overview" &&
          overviewTab === "about" ? (
            <div className="release-page__overview release-page__overview--no-singles series-subseries-overview">
              <div className="release-page__overview-top" ref={overviewTopRef}>
                <div className="release-page__desc-block">
                  <div
                    className={`release-page__desc-scroll${
                      stacked || mobileLandscape
                        ? overviewDescExpanded
                          ? " release-page__desc-scroll--expanded"
                          : " release-page__desc-scroll--collapsed"
                        : ""
                    }`}
                  >
                    {overviewBio ? (
                      overviewBio.split(/\n+/).map((p, i) => (
                        <p key={i} className="release-page__desc-para">
                          {p}
                        </p>
                      ))
                    ) : loading || !overview ? null : (
                      <p className="muted">No description yet.</p>
                    )}
                  </div>
                  {(stacked || mobileLandscape) && overviewBio ? (
                    <button
                      type="button"
                      className="release-page__desc-toggle"
                      onClick={() => setOverviewDescExpanded((o) => !o)}
                    >
                      {overviewDescExpanded ? "Show less" : "Read more"}
                    </button>
                  ) : null}
                </div>
                {photocards ? (
                  <div className="release-page__overview-side">
                    <div className="release-page__photocards" ref={overviewPhotocardsRef}>
                      <ReleasePhotocardGroup cards={photocards} />
                    </div>
                  </div>
                ) : null}
              </div>

              {overview && (showCastBlock || addCastOpen) ? (
                <div className="release-page__overview-bottom series-subseries-overview__cast">
                  {showCastBlock ? (
                    <div className="series-subseries-overview__cast-tabs">
                      {hasArtistLineup ? (
                        <button
                          type="button"
                          className={castTab === "lineup" ? "active" : ""}
                          onClick={() => setCastTab("lineup")}
                        >
                          Lineup
                        </button>
                      ) : null}
                      {hasCharacters ? (
                        <button
                          type="button"
                          className={castTab === "characters" ? "active" : ""}
                          onClick={() => setCastTab("characters")}
                        >
                          Characters
                        </button>
                      ) : null}
                      {hasStaff ? (
                        <button
                          type="button"
                          className={castTab === "staff" ? "active" : ""}
                          onClick={() => setCastTab("staff")}
                        >
                          Staff
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {castTab === "lineup" && hasArtistLineup && !addCastOpen ? (
                    <section
                      ref={castGlassRef}
                      className="release-page__section-glass release-page__lineup"
                      style={
                        castGlassMin > 0
                          ? ({
                              ["--series-cast-glass-min" as string]: `${castGlassMin}px`,
                              minHeight: castGlassMin,
                            } as CSSProperties)
                          : undefined
                      }
                    >
                      <div className="release-page__lineup-grid">
                        {lineupMembers.map((m) => (
                          <LineupMiniCard
                            key={m.id}
                            member={m}
                            onSelect={setLineupMemberId}
                          />
                        ))}
                      </div>
                    </section>
                  ) : (
                    <section
                      ref={castGlassRef}
                      className="release-page__section-glass release-page__lineup"
                      style={
                        castGlassMin > 0
                          ? ({
                              ["--series-cast-glass-min" as string]: `${castGlassMin}px`,
                              minHeight: castGlassMin,
                            } as CSSProperties)
                          : undefined
                      }
                    >
                      <SeriesCast
                        franchiseId={franchiseId}
                        franchiseName={overview.name}
                        cast={
                          overview.cast || {
                            characters: [],
                            staff: [],
                            animated: [],
                            people: [],
                          }
                        }
                        languages={languages}
                        languageOptions={
                          overview.cast_languages || overview.language_options
                        }
                        originLanguage={overview.origin_language}
                        activeLanguage={activeLanguage}
                        subseries={overview.subseries || []}
                        castSubFilter={isFilm ? "all" : subseriesId}
                        layout={
                          mobilePortrait || stacked ? "grid" : "row"
                        }
                        tab={castTab === "lineup" ? "characters" : castTab}
                        isAdmin={isAdmin}
                        onDataChanged={() => void loadCard()}
                        castApi={
                          isGame
                            ? "games"
                            : isBook
                              ? "books"
                              : isFilm
                                ? "movies"
                                : "series"
                        }
                        filmId={
                          isGame || isFilm || isBook ? subseriesId : undefined
                        }
                        characterOnly={false}
                        addOpen={addCastOpen}
                        onAddClose={() => setAddCastOpen(false)}
                        onOpenCastProject={({ subseriesId: id }) => {
                          if (id && id !== subseriesId) {
                            onNavigate({
                              franchiseId,
                              subseriesId: id,
                              seasonId: undefined,
                              section: "overview",
                              overviewTab: "about",
                            });
                            return;
                          }
                          if (!id) {
                            onNavigate({
                              franchiseId,
                              subseriesId: undefined,
                              seasonId: undefined,
                              section: "overview",
                              overviewTab: "about",
                            });
                          }
                        }}
                      />
                    </section>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          {!error &&
          overview &&
          tab === "overview" &&
          showLeafOverviewSubbar &&
          overviewTab === "links" ? (
            <>
              {(overview.links?.categories || []).length > 1 ? (
                <nav
                  className="artist-page__subtabs"
                  aria-label="Link categories"
                >
                  {(overview.links?.categories || []).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={linkTab === c.id ? "active" : ""}
                      onClick={() => setLinkTab(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </nav>
              ) : null}
              <SeriesLinks
                franchiseId={franchiseId}
                links={overview.links}
                tab={
                  linkTab ||
                  overview.links?.categories?.[0]?.id ||
                  "databases"
                }
                isAdmin={isAdmin}
                linkApi={isBook ? "books" : isFilm ? "movies" : "series"}
                leafId={isFilm || isBook ? subseriesId : null}
                addOpen={addLinkOpen}
                onAddClose={() => setAddLinkOpen(false)}
                onDataChanged={() => void loadCard()}
              />
            </>
          ) : null}

          {!error &&
          overview &&
          tab === "overview" &&
          showLeafOverviewSubbar &&
          overviewTab === "related" ? (
            relatedTab === "universe" && relatedUniverseRows.length > 0 ? (
              (() => {
                const orient: CardOrientation =
                  cardOrientation === "badge" ? "banner" : cardOrientation;
                const activeUniverseId =
                  universeId ?? relatedUniverseRows[0]?.[3] ?? null;
                const members = (overview.related?.universe || []).filter(
                  (c) =>
                    activeUniverseId == null ||
                    c.universe_id == null ||
                    c.universe_id === activeUniverseId
                );
                if (!members.length) {
                  return (
                    <p className="muted artist-section-empty">
                      No other members in this universe yet.
                    </p>
                  );
                }
                const openUniverseMember = (u: (typeof members)[number]) => {
                  const leaf = u.leaf_id || u.id || "";
                  const fid = u.franchise_id || franchiseId;
                  const mod = u.module || (isFilm ? "movies" : "series");
                  if (onOpenUniverseLeaf) {
                    onOpenUniverseLeaf({
                      module: mod === "movies" ? "movies" : "series",
                      franchiseId: fid,
                      leafId: leaf,
                      title: u.title || u.name || undefined,
                    });
                    return;
                  }
                  onNavigate({
                    franchiseId: fid,
                    subseriesId: leaf,
                    seasonId: undefined,
                    section: "overview",
                    overviewTab: "about",
                    universeId: u.universe_id ?? activeUniverseId ?? undefined,
                  });
                };
                return (
                  <div className="series-related artist-related">
                    <div
                      className={`artist-grid artist-grid--${orient} artist-related__grid`}
                    >
                      {members.map((u) => {
                        const leaf = u.leaf_id || u.id || "";
                        const fid = u.franchise_id || "";
                        const cardId = `${u.module}:${fid}:${leaf}`;
                        const titleText = u.title || u.name || "Untitled";
                        const portrait =
                          u.portrait_url || u.cover_url || null;
                        const landscape =
                          u.landscape_url || u.banner_url || portrait;
                        const banner =
                          u.banner_url || u.landscape_url || portrait;
                        const photo =
                          orient === "banner"
                            ? banner
                            : orient === "landscape"
                              ? landscape
                              : orient === "icons"
                                ? null
                                : portrait;
                        const year =
                          u.date_iso && u.date_iso.length >= 4
                            ? Number(u.date_iso.slice(0, 4)) || null
                            : null;
                        const cardItem: ArtistCardType = {
                          id: 0,
                          name: titleText,
                          photo_url: photo,
                          logo_url: u.logo_url || null,
                          icon_url: null,
                          era_year: year,
                          show_name_on_hover: true,
                          starting_dates: u.date_iso || null,
                        };
                        return (
                          <div
                            key={cardId}
                            className="artist-related-card-wrap"
                          >
                            <ArtistCard
                              artist={cardItem}
                              orientation={orient}
                              showDateOnHover
                              tapReveal={mobilePortrait}
                              revealed={
                                mobilePortrait &&
                                universeRevealedId === cardId
                              }
                              onClick={() => {
                                if (mobilePortrait) {
                                  if (universeRevealedId === cardId) {
                                    openUniverseMember(u);
                                  } else {
                                    setUniverseRevealedId(cardId);
                                  }
                                  return;
                                }
                                openUniverseMember(u);
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            ) : (
              <SeriesRelatedPanel
                franchiseId={franchiseId}
                creator={overview.related?.creator || []}
                similar={overview.related?.similar || []}
                tab={relatedTab === "universe" ? "creator" : relatedTab}
                orientation={
                  cardOrientation === "badge" ? "banner" : cardOrientation
                }
                tmdbKind={isFilm ? "movie" : "tv"}
                showTmdbId={!isGame}
                fallbackViaMembers={creators}
                talentOptions={creators}
                talentLabel={
                  isBook
                    ? "Author"
                    : isGame
                      ? "Developer"
                      : isFilm
                        ? "Director / writer"
                        : "Creator"
                }
                isAdmin={isAdmin}
                relatedApi={
                  isBook
                    ? "books"
                    : isGame
                      ? "games"
                      : isFilm
                        ? "movies"
                        : "series"
                }
                leafId={isFilm || isBook || isGame ? subseriesId : null}
                addOpen={addRelatedOpen}
                onAddClose={() => setAddRelatedOpen(false)}
                onDataChanged={() => void loadCard()}
                onOpenLocal={onOpenRelatedLocal}
              />
            )
          ) : null}

          {!error && (card || detail) && tab === "videos" && isFilm && !isBook ? (
            <div className="release-tracklist series-subseries-episodes">
              <div className="release-tracklist__body">
                <SeriesEpisodeList
                  episodes={filmVideoRows}
                  emptyLabel="No videos linked for this film."
                  activeId={activeEpisodeId}
                  onSelect={(ep) => setActiveEpisodeId(ep.id)}
                  activityContext={wrappedActivityContext}
                />
              </div>
            </div>
          ) : null}

          {!error && (card || detail) && tab === "episodes" && isBook ? (
            <div className="release-tracklist series-subseries-episodes series-book-volumes">
              <div className="release-tracklist__body">
                {filmVersions.length === 0 ? (
                  <p className="muted artist-section-empty">
                    No PDF volumes found in this book folder.
                  </p>
                ) : (
                  <ul className="series-book-volumes__list">
                    {filmVersions.map((v, i) => {
                      const meta = v as {
                        id: string;
                        label?: string;
                        file_name?: string;
                        file_url?: string | null;
                        display_date?: string | null;
                        number?: number | null;
                        cover_url?: string | null;
                        portrait_url?: string | null;
                        banner_url?: string | null;
                        landscape_url?: string | null;
                        page_count?: number | null;
                        pages?: string | null;
                      };
                      const pagesLabel =
                        meta.pages ||
                        (meta.page_count != null && meta.page_count > 0
                          ? `${meta.page_count} page${
                              meta.page_count === 1 ? "" : "s"
                            }`
                          : null);
                      const isRemoteVol =
                        (meta as { source?: string }).source === "remote" ||
                        Boolean((meta as { open_url?: string }).open_url) ||
                        !pagesLabel;
                      const title =
                        meta.label ||
                        meta.file_name ||
                        `Volume ${i + 1}`;
                      const volNum =
                        meta.number != null && meta.number > 0
                          ? meta.number
                          : i + 1;
                      const active = activeVolumeId === meta.id;
                      return (
                        <li key={meta.id || String(i)}>
                          <button
                            type="button"
                            className={`series-book-volumes__row${
                              active ? " is-active" : ""
                            }${
                              isRemoteVol && !pagesLabel
                                ? " series-book-volumes__row--link-action"
                                : ""
                            }`}
                            onClick={() => selectVolumeCover(meta)}
                            title={
                              isRemoteVol && !pagesLabel
                                ? `Read: ${title}`
                                : title
                            }
                          >
                            <span className="series-book-volumes__leading">
                              {meta.cover_url || meta.portrait_url ? (
                                <span
                                  className="series-book-volumes__cover"
                                  style={{
                                    backgroundImage: `url("${
                                      meta.cover_url || meta.portrait_url
                                    }")`,
                                  }}
                                />
                              ) : (
                                <span className="series-book-volumes__cover series-book-volumes__cover--empty" />
                              )}
                              <span className="series-book-volumes__meta">
                                <span className="series-book-volumes__title">
                                  {`${String(volNum).padStart(2, "0")}. `}
                                  {title}
                                </span>
                                {meta.display_date ? (
                                  <span className="series-book-volumes__date series-book-volumes__date--under">
                                    {meta.display_date}
                                  </span>
                                ) : null}
                              </span>
                            </span>
                            {meta.display_date ? (
                              <span className="series-book-volumes__date series-book-volumes__date--center">
                                {meta.display_date}
                              </span>
                            ) : (
                              <span />
                            )}
                            <span className="series-book-volumes__pages">
                              {pagesLabel || ""}
                              {!pagesLabel ? (
                                <span className="series-book-volumes__hover-action">
                                  Read
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : null}

          {!error && (card || detail) && tab === "episodes" && !isBook ? (
            <div className="release-tracklist series-subseries-episodes">
              <div className="release-tracklist__body">
                {showEpisodeTagBar ? (
                  <div
                    className="series-episode-tag-bar"
                    role="tablist"
                    aria-label="Episode tags"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!episodeTagFilter}
                      className={`series-episode-tag-bar__chip${
                        !episodeTagFilter ? " is-active" : ""
                      }`}
                      onClick={() => setEpisodeTagFilter(null)}
                    >
                      All
                    </button>
                    {(episodeTags?.tags || []).map((t) => (
                      <button
                        key={t.label.toLowerCase()}
                        type="button"
                        role="tab"
                        aria-selected={
                          episodeTagFilter?.toLowerCase() ===
                          t.label.toLowerCase()
                        }
                        className={`series-episode-tag-bar__chip${
                          episodeTagFilter?.toLowerCase() ===
                          t.label.toLowerCase()
                            ? " is-active"
                            : ""
                        }`}
                        onClick={() => setEpisodeTagFilter(t.label)}
                      >
                        {t.label}
                        <span className="series-episode-tag-bar__count">
                          {t.count}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
                {seasons.length === 0 && episodeMovies.length === 0 && rootEpisodes.length === 0 ? (
                  <p className="muted artist-section-empty">
                    No seasons or movies found under this subseries.
                  </p>
                ) : episodeTagFilter ? (
                  <div className="release-tracklist__content">
                    <SeriesEpisodeList
                      episodes={taggedFlatEpisodes}
                      activeId={activeEpisodeId}
                      emptyLabel={`No episodes tagged “${episodeTagFilter}”.`}
                      onSelect={(ep) => setActiveEpisodeId(ep.id)}
                      {...episodeListTagProps}
                    />
                  </div>
                ) : (
                  <div className="release-tracklist__content">
                    {isVideoCollection && rootEpisodes.length > 0 ? (
                      <SeriesEpisodeList
                        episodes={rootEpisodes}
                        showReleaseDate
                        activeId={activeEpisodeId}
                        emptyLabel="No videos found in this collection."
                        onSelect={(ep) => {
                          setActiveEpisodeId(ep.id);
                          const url = ep.cover_url || baseCover;
                          setFocusCoverUrl(url);
                          setFocusBgUrl(url);
                        }}
                        {...episodeListTagProps}
                      />
                    ) : null}

                    {!isVideoCollection
                      ? seasons.map((s) => {
                      const open =
                        expandedSeasonId === s.id &&
                        !moviesExpanded &&
                        !extrasExpanded;
                      const eps = seasonEpisodes[s.id] || [];
                      const count = eps.length || s.episode_count || 0;
                      const seasonDate =
                        s.display_date || formatTrackDate(s.date_iso);
                      return (
                        <div
                          key={s.id}
                          className="release-tracklist__edition-block series-season-block"
                        >
                          <button
                            type="button"
                            className={`release-tracklist__edition-title series-season-block__header${
                              open ? " is-open" : ""
                            }`}
                            onClick={() => toggleSeason(s)}
                            aria-expanded={open}
                          >
                            <span>{s.title}</span>
                            <span className="release-tracklist__title-suffix">
                              {" "}
                              · {count} episode{count === 1 ? "" : "s"}
                              {seasonDate ? ` · ${seasonDate}` : ""}
                            </span>
                          </button>
                          <MsDisclosure open={open}>
                            <SeriesEpisodeList
                              episodes={eps}
                              activeId={activeEpisodeId}
                              emptyLabel="No episode video files in this season folder."
                              onSelect={(ep) => {
                                setActiveEpisodeId(ep.id);
                                selectSeasonCover(s);
                              }}
                              {...episodeListTagProps}
                            />
                          </MsDisclosure>
                        </div>
                      );
                    })
                      : null}

                    {!isVideoCollection && episodeMovies.length > 0 ? (
                      <div className="release-tracklist__edition-block series-season-block">
                        <button
                          type="button"
                          className={`release-tracklist__edition-title series-season-block__header${
                            moviesExpanded && !extrasExpanded ? " is-open" : ""
                          }`}
                          onClick={() => {
                            if (moviesExpanded) {
                              setMoviesExpanded(false);
                              const url =
                                episodeMovies[0]?.cover_url || baseCover;
                              setFocusCoverUrl(url);
                              setFocusBgUrl(url);
                              return;
                            }
                            selectMovieBlock();
                          }}
                          aria-expanded={moviesExpanded && !extrasExpanded}
                        >
                          <span>Movies</span>
                          <span className="release-tracklist__title-suffix">
                            {" "}
                            · {episodeMovies.length}
                          </span>
                        </button>
                        <MsDisclosure open={moviesExpanded && !extrasExpanded}>
                          <SeriesEpisodeList
                            episodes={episodeMovies}
                            showReleaseDate
                            activeId={activeEpisodeId}
                            emptyLabel="No movies found."
                            onSelect={(ep) => {
                              setActiveEpisodeId(ep.id);
                              const url = ep.cover_url || baseCover;
                              setFocusCoverUrl(url);
                              setFocusBgUrl(url);
                            }}
                            {...episodeListTagProps}
                          />
                        </MsDisclosure>
                      </div>
                    ) : null}
                    {(() => {
                      const allExtras = [
                        ...openingVideos,
                        ...endingVideos,
                        ...extraVideos,
                      ];
                      if (!allExtras.length) return null;
                      return (
                        <div className="release-tracklist__edition-block series-season-block">
                          <button
                            type="button"
                            className={`release-tracklist__edition-title series-season-block__header${
                              extrasExpanded ? " is-open" : ""
                            }`}
                            onClick={toggleExtras}
                            aria-expanded={extrasExpanded}
                          >
                            <span>Extras</span>
                            <span className="release-tracklist__title-suffix">
                              {" "}
                              · {allExtras.length}
                            </span>
                          </button>
                          <MsDisclosure open={extrasExpanded}>
                            <SeriesEpisodeList
                              episodes={allExtras}
                              activeId={activeEpisodeId}
                              emptyLabel="No extras found."
                              onSelect={(ep) => setActiveEpisodeId(ep.id)}
                              {...episodeListTagProps}
                            />
                          </MsDisclosure>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {!error && (card || detail) && tab === "series" ? (
              <SeriesMediaGrid
                items={visibleSeriesCards}
                loading={
                  mediaLoading &&
                  (!isFilm && !isBook
                    ? siblings.length <= 1
                    : seriesCards.length === 0)
                }
                emptyMessage={
                  !isFilm && !isBook
                    ? "No other series in this franchise."
                    : isFilm
                      ? "No matching Series franchise for this work name."
                      : "No series linked yet."
                }
                cardLayout={cardLayout}
                coverAspect="portrait"
                onOpen={
                  !isFilm && !isBook
                    ? (item) => openSibling(item.id)
                    : openMediaCard
                }
              />
          ) : null}

          {!error && (card || detail) && tab === "movies" ? (
              <SeriesMediaGrid
                items={visibleMovieCards}
                loading={mediaLoading && movieCards.length === 0}
                emptyMessage={
                  isBook
                    ? "No movies linked to this franchise yet."
                    : isFilm
                      ? "No other movies in this franchise."
                      : "No movies linked to this series yet."
                }
                cardLayout={cardLayout}
                coverAspect="portrait"
                onOpen={
                  isFilm && !isBook
                    ? (item) => openSiblingFilm(item.id)
                    : openMediaCard
                }
              />
          ) : null}

          {!error && (card || detail) && tab === "audio" ? (
            audioEmbed.mode === "oped" ? (
              <SeriesOpeningsEndingsPage
                franchiseId={franchiseId}
                franchiseName={overview?.name || franchiseName}
                onBack={() =>
                  onNavigate({ section: "overview", overviewTab })
                }
                onImport={onImport}
                onSync={onSync}
                onChooseSource={onChooseSource}
                onSwitchProfile={onSwitchProfile}
                onEditProfile={onEditProfile}
                isAdmin={isAdmin}
                userId={userId}
                onOpenMusicRelease={onOpenMusicRelease}
                onOpenArtist={onOpenArtist}
              />
            ) : (
              <SeriesMediaGrid
                items={filteredAudio}
                loading={mediaLoading && filteredAudio.length === 0}
                emptyMessage={
                  isGame
                    ? "No audio for this game yet."
                    : isFilm
                      ? "No audio for this movie yet."
                      : isBook
                        ? "No audio for this book yet."
                        : "No audio for this series yet."
                }
                cardLayout={cardLayout}
                squareCovers={cardLayout === "cover"}
                coverAspect="square"
                onOpen={openMediaCard}
              />
            )
          ) : null}

          {!error && (card || detail) && tab === "library" ? (
              <SeriesMediaGrid
                items={visibleLibraryCards}
                loading={mediaLoading && libraryCards.length === 0}
                emptyMessage={
                  isBook
                    ? "No other books in this franchise."
                    : isFilm
                      ? "No books matched this movie."
                      : "No books linked to this series."
                }
                cardLayout={cardLayout}
                coverAspect="portrait"
                onOpen={
                  isBook
                    ? (item) => openSiblingFilm(item.id)
                    : openMediaCard
                }
              />
          ) : null}

          {!error && (card || detail) && tab === "games" ? (
            <SeriesMediaGrid
              items={filteredGames}
              loading={mediaLoading && filteredGames.length === 0}
              emptyMessage={
                isGame
                  ? "No other games in this franchise."
                  : isBook
                    ? "No games linked to this book yet."
                    : isFilm
                      ? "No games linked to this movie yet."
                      : "No games linked to this series yet."
              }
              cardLayout={cardLayout}
              coverAspect="portrait"
              onOpen={
                isGame
                  ? (item) => openSibling(item.id)
                  : openMediaCard
              }
            />
          ) : null}

          {!error &&
          detail?.folder_path &&
          tab === "quiz" &&
          quizAvailability ? (
            <FranchiseQuiz
              franchiseId={franchiseId}
              scopePath={detail.folder_path}
              initialAvailability={quizAvailability}
              onAvailabilityChange={setQuizAvailability}
            />
          ) : null}

          {!error && (card || detail) && tab === "gallery" && galleryPath ? (
            <SeriesGalleryPanel
              folderPath={galleryPath}
              hideSubbar
              sectionKey={gallerySectionKey}
              onSectionKeyChange={setGallerySectionKey}
              onSectionsChange={(secs) => setGallerySections(secs)}
              personKey={galleryPersonKey}
              onPersonKeyChange={setGalleryPersonKey}
              onPeopleChange={setGalleryPeople}
              subsectionKey={gallerySubsectionKey}
              onSubsectionKeyChange={setGallerySubsectionKey}
              onSubsectionsChange={setGallerySubsections}
            />
          ) : null}
        </main>
          </>
        )}
      </div>

      {aboutEditOpen && overview ? (
        <SeriesAboutEditModal
          franchiseId={franchiseId}
          data={overview}

          subseriesId={subseriesId}
          filmId={isFilm || isBook || isGame ? subseriesId : undefined}
          variant={
            isGame ? "game" : isBook ? "book" : isFilm ? "film" : "series"
          }
          onClose={() => setAboutEditOpen(false)}
          onSaved={(result) => {
            setAboutEditOpen(false);
            deleteCachedLeafPage(
              cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
            );
            const nextGameId =
              isGame && result?.game_id && result.game_id !== subseriesId
                ? result.game_id
                : null;
            if (nextGameId) {
              onNavigate?.({ subseriesId: nextGameId });
              return;
            }
            void loadCard();
          }}
          onCastChanged={() => void loadCard()}
          isAdmin={isAdmin}
        />
      ) : null}

      {remoteMediaOpen && isAdmin && (detail?.folder_path || card?.folder_path) ? (
        isBook ? (
          <RemoteBookVolumesModal
            folderPath={detail?.folder_path || card?.folder_path || ""}
            title={detail?.title || card?.title}
            onClose={() => setRemoteMediaOpen(false)}
            onSaved={() => {
              setRemoteMediaOpen(false);
              deleteCachedLeafPage(
                cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
              );
              setRescanTick((t) => t + 1);
              void loadCard();
            }}
          />
        ) : isFilm ? (
          <RemoteMovieLinksModal
            folderPath={detail?.folder_path || card?.folder_path || ""}
            title={detail?.title || card?.title}
            onClose={() => setRemoteMediaOpen(false)}
            onSaved={() => {
              setRemoteMediaOpen(false);
              deleteCachedLeafPage(
                cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
              );
              setRescanTick((t) => t + 1);
              void loadCard();
            }}
          />
        ) : isGame ? (
          <RemoteGameVideosModal
            folderPath={detail?.folder_path || card?.folder_path || ""}
            title={detail?.title || card?.title}
            onClose={() => setRemoteMediaOpen(false)}
            onSaved={() => {
              setRemoteMediaOpen(false);
              deleteCachedLeafPage(
                cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
              );
              setRescanTick((t) => t + 1);
              void loadCard();
            }}
          />
        ) : (
          <RemoteSeriesEpisodesModal
            folderPath={detail?.folder_path || card?.folder_path || ""}
            title={detail?.title || card?.title}
            onClose={() => setRemoteMediaOpen(false)}
            onSaved={() => {
              setRemoteMediaOpen(false);
              deleteCachedLeafPage(
                cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
              );
              setSeasonEpisodes({});
              setRescanTick((t) => t + 1);
              void loadCard();
            }}
          />
        )
      ) : null}

      {lineupMemberId != null && overview?.music_band_id && bandOverview ? (
        <ArtistMemberModal
          artistId={lineupMemberId}
          bandId={overview.music_band_id}
          bandName={bandOverview.name}
          isAdmin={isAdmin}
          onClose={() => setLineupMemberId(null)}
          onOpenArtist={(id) => onOpenArtist?.(id)}
          onDataChanged={() => {
            const bandId = overview.music_band_id;
            if (!bandId) return;
            void fetchBandOverview(bandId).then(setBandOverview).catch(() => {});
          }}
        />
      ) : null}

      {addUniverseOpen && isAdmin ? (
        <AddToUniverseModal
          module={
            isGame ? "games" : isBook ? "books" : isFilm ? "movies" : "series"
          }
          franchiseId={franchiseId}
          leafId={subseriesId}
          leafLabel={title || subseriesId}
          onClose={() => setAddUniverseOpen(false)}
          onSaved={() => {
            void lookupUniverse(
              isGame
                ? "games"
                : isBook
                  ? "books"
                  : isFilm
                    ? "movies"
                    : "series",
              franchiseId,
              subseriesId
            )
              .then((res) => {
                const many = res.universes?.length
                  ? res.universes
                  : res.universe
                    ? [res.universe]
                    : [];
                setLeafUniverses(many);
                setLeafUniversesReady(true);
                setOverview((prev) =>
                  prev
                    ? {
                        ...prev,
                        universes: many,
                        universe: many[0] ?? null,
                      }
                    : prev
                );
                setUniverseInfo((prev) =>
                  prev && !many.some((u) => u.id === prev.id) ? null : prev
                );
              })
              .catch(() => {
                setLeafUniverses([]);
                setLeafUniversesReady(true);
              });
            deleteCachedLeafPage(
              cacheKey(isFilm, franchiseId, subseriesId, isBook, isGame)
            );
            void loadCard();
          }}
        />
      ) : null}

      {coverViewerItems.length > 0 ? (
        <GalleryViewerModal
          items={coverViewerItems}
          index={coverViewerIndex}
          onIndexChange={setCoverViewerIndex}
          onClose={() => setCoverViewerItems([])}
        />
      ) : null}

      {signedGalleryNudge ? (
        <ConfirmDialog
          title="Signed copy"
          message="Open Gallery to review signed photos for this title?"
          confirmLabel="Open Gallery"
          cancelLabel="Not now"
          onClose={() => setSignedGalleryNudge(false)}
          onConfirm={() => {
            setSignedGalleryNudge(false);
            setTab("gallery");
          }}
        />
      ) : null}
    </div>
  );
}
