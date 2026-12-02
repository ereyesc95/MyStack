import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { isPhoneLayout, useDeviceLayout } from "./usePhoneLayout";

import {
  fetchAppSettings,
  fetchSession,
  importSql,
  regenerateMediaModuleIcons,
  syncFolders,
} from "./api";
import {
  MediaSwitchProvider,
  type MediaSwitchKind,
} from "./mediaSwitchContext";
import {
  clearBooksDashboardCache,
  prefetchBooksDashboard,
} from "./booksDashboardCache";
import { prefetchCollectionPresence } from "./collectionPresenceCache";
import { prefetchAllMediaCollections } from "./mediaCollectionsCache";
import {
  clearGamesDashboardCache,
  prefetchGamesDashboard,
} from "./gamesDashboardCache";
import {
  clearMoviesDashboardCache,
  prefetchMoviesDashboard,
} from "./moviesDashboardCache";
import {
  clearMusicDashboardCache,
  prefetchMusicDashboard,
} from "./musicDashboardCache";
import {
  clearSeriesDashboardCache,
  prefetchSeriesDashboard,
} from "./seriesDashboardCache";
import {
  clearProfile,
  getProfileToken,
  getStoredProfile,
  PROFILE_REQUIRED_EVENT,
  saveProfile,
  type ProfileUser,
} from "./auth";
import { AdminSetupProvider } from "./adminSetupContext";
import { PlayVideosProvider } from "./playVideosPreference";

import AppMenu from "./components/AppMenu";
import ConfirmDialog from "./components/ConfirmDialog";
import HubBrand from "./components/HubBrand";
import AdminAppSettingsModal from "./components/AdminAppSettingsModal";
import ApiCredentialsModal from "./components/ApiCredentialsModal";
import MediaSourceModal from "./components/MediaSourceModal";
import ProfileEditModal from "./components/ProfileEditModal";
import ProfilePickerModal from "./components/ProfilePickerModal";

import HubPage from "./components/HubPage";

import { suppressDashHoverUntilPointerMove } from "./components/DashHoverTitle";
import LocalVideoPlayerHost from "./components/LocalVideoPlayer";
import GlobalMusicBar from "./components/GlobalMusicBar";
import ScreensaverOverlay from "./components/ScreensaverOverlay";
import VisualizerOverlay from "./components/music/VisualizerOverlay";
import type { MediaOption } from "./components/ModuleTopBar";
import {
  getGlobalMusicSnapshot,
  globalMusicClear,
  globalMusicSetVisualizerOpen,
  initGlobalMusicPlayer,
  setGlobalMusicUserId,
  subscribeGlobalMusic,
} from "./globalMusicPlayer";
import {
  isLocalVideoOpen,
  subscribeLocalVideoOpen,
} from "./localVideoGate";
import { screensaverContextFromView } from "./screensaverContext";
import { useIdleGate } from "./useIdleGate";

import MusicModule from "./components/music/MusicModule";
import MoviesModule from "./components/movies/MoviesModule";
import BooksModule from "./components/books/BooksModule";
import GamesModule from "./components/games/GamesModule";
import PhotosModule from "./components/photos/PhotosModule";
import FilesModule from "./components/files/FilesModule";
import HobbiesModule from "./components/hobbies/HobbiesModule";
import SeriesModule from "./components/series/SeriesModule";

import { applyProfilePreferences, getStoredOrientation, saveOrientation } from "./themes";
import { hydrateReleaseCardLayout } from "./releaseCardLayoutStore";
import {
  applyStoredThemeOrKeepAdaptive,
  beginProfileSwitchTheme,
  clearMediaTheme,
  endProfileSwitchTheme,
} from "./mediaTheme";
import { parsePlaylistsGridPath, parseUserPlaylistPath, pushArtistRoute, pushMusicCollectionRoute, pushMusicRootRoute, pushPlaylistsGridRoute, pushUserPlaylistRoute, saveReleaseReferrer } from "./musicRoute";
import {
  pushMoviesCatalogRoute,
  pushMoviesRootRoute,
  pushMoviesRoute,
} from "./moviesRoute";
import {
  pushBooksCatalogRoute,
  pushBooksRootRoute,
  pushBooksRoute,
} from "./booksRoute";
import { pushGamesCatalogRoute, pushGamesRootRoute, pushGamesRoute } from "./gamesRoute";
import { pushPhotosRootRoute } from "./photosRoute";
import {
  parseFilesTabPath,
  pushFilesRootRoute,
  pushFilesTabRoute,
} from "./filesRoute";
import {
  parseHobbiesCollectionPath,
  parseHobbiesThemesPath,
  pushHobbiesCollectionRoute,
  pushHobbiesRootRoute,
} from "./hobbiesRoute";
import {
  pushSeriesCatalogRoute,
  pushSeriesRootRoute,
  pushSeriesRoute,
  saveSeriesEntryReferrer,
} from "./seriesRoute";
import {
  pushUniverseRoute,
} from "./universeRoute";
import { parsePathToViewSync, resolvePathToView } from "./routeResolve";
import { prefetchUniverses } from "./universesCache";
import {
  getMediaEntrySource,
  getUniverseReturnTarget,
  setMediaEntrySource,
  setPendingCatalogBrowse,
  setPendingCollectionsTab,
  setUniverseReturnTarget,
} from "./mediaEntry";
import { seriesLeafFromFolderPath } from "./openMediaFromPath";
import { clearAllDashboardCaches } from "./dashboardCaches";
import type { CardOrientation, MusicTab, View } from "./types";
import UniversePage from "./components/UniversePage";



const MEDIA_ROOT_CONFIGURED_KEY = "mystack-media-root-configured";

function readCachedMediaRootConfigured(): boolean | null {
  try {
    const value = sessionStorage.getItem(MEDIA_ROOT_CONFIGURED_KEY);
    if (value === "1") return true;
    if (value === "0") return false;
  } catch {
    /* ignore */
  }
  return null;
}

function rememberMediaRootConfigured(configured: boolean) {
  try {
    sessionStorage.setItem(MEDIA_ROOT_CONFIGURED_KEY, configured ? "1" : "0");
  } catch {
    /* ignore */
  }
}

const MEDIA_OPTIONS: MediaOption[] = [

  { id: 200, kind: "music", label: "Music" },

  { id: 400, kind: "series", label: "Series" },

  { id: 300, kind: "movies", label: "Movies" },

  { id: 500, kind: "books", label: "Books" },

  { id: 600, kind: "games", label: "Games" },

  { id: 700, kind: "photos", label: "Photos" },

  { id: 750, kind: "hobbies", label: "Hobbies" },

  { id: 800, kind: "files", label: "Files" },

];

function viewFromLocationPath(pathname: string): View {
  const path = (pathname || "/").split("?")[0].toLowerCase();
  if (path === "/" || path === "") return { kind: "hub" };
  if (path === "/music/collection" || path === "/music/collection/") {
    return { kind: "music", tab: "collection" };
  }
  if (path.startsWith("/music")) return { kind: "music", tab: "home" };
  if (path.startsWith("/series")) return { kind: "series" };
  if (path.startsWith("/movies")) return { kind: "movies" };
  if (path.startsWith("/books")) return { kind: "books" };
  if (path.startsWith("/games")) return { kind: "games" };
  if (path.startsWith("/photos")) return { kind: "photos" };
  if (path.startsWith("/files")) {
    const tabId = parseFilesTabPath(path);
    return {
      kind: "files",
      ...(tabId != null ? { tabId } : {}),
    };
  }
  if (path.startsWith("/hobbies")) {
    if (parseHobbiesThemesPath(path)) {
      return { kind: "hobbies", tab: "franchises" };
    }
    const collectionId = parseHobbiesCollectionPath(path);
    return {
      kind: "hobbies",
      tab: "home",
      ...(collectionId != null ? { collectionId } : {}),
    };
  }
  if (path.startsWith("/universe")) return { kind: "universe", universeId: 0 };
  return { kind: "hub" };
}

export default function App() {
  const deviceLayout = useDeviceLayout();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-device-layout", deviceLayout);
    if (isPhoneLayout(deviceLayout)) root.setAttribute("data-phone", "");
    else root.removeAttribute("data-phone");
  }, [deviceLayout]);

  const [view, setView] = useState<View>(() => {
    if (typeof window === "undefined") return { kind: "hub" };
    return (
      parsePathToViewSync(window.location.pathname, window.location.search) ??
      viewFromLocationPath(window.location.pathname)
    );
  });

  const [cardOrientation, setCardOrientation] =
    useState<CardOrientation>("landscape");

  const [busy, setBusy] = useState("");

  const [syncTick, setSyncTick] = useState(0);

  const [error, setError] = useState<string | null>(null);

  const [mediaRootConfigured, setMediaRootConfigured] = useState<boolean | null>(
    readCachedMediaRootConfigured
  );

  const [sourceModal, setSourceModal] = useState<
    "welcome" | "settings" | "create" | null
  >(null);
  const [apiCredentialsOpen, setApiCredentialsOpen] = useState(false);
  const [adminAppSettingsOpen, setAdminAppSettingsOpen] = useState(false);
  const [playVideosLocally, setPlayVideosLocally] = useState(true);

  const [profile, setProfile] = useState<ProfileUser | null | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    const token = getProfileToken();
    if (!token) return null;
    return getStoredProfile() ?? undefined;
  });

  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [highlightProfileId, setHighlightProfileId] = useState<number | null>(
    null
  );
  const [switchingProfile, setSwitchingProfile] = useState(false);
  const [moduleIconsConfirmOpen, setModuleIconsConfirmOpen] = useState(false);
  const [moduleIconsBusy, setModuleIconsBusy] = useState(false);
  const [screensaverOpen, setScreensaverOpen] = useState(false);
  const musicSnap = useSyncExternalStore(
    subscribeGlobalMusic,
    getGlobalMusicSnapshot,
    getGlobalMusicSnapshot
  );
  const localVideoOpen = useSyncExternalStore(
    subscribeLocalVideoOpen,
    isLocalVideoOpen,
    () => false
  );

  useEffect(() => {
    let cancelled = false;

    async function applyLocationRoute() {
      const resolved = await resolvePathToView(
        window.location.pathname,
        window.location.search
      );
      if (cancelled) return;
      if (resolved) {
        setView(resolved.view);
        if (
          resolved.canonicalPath &&
          resolved.canonicalPath !==
            window.location.pathname + window.location.search
        ) {
          window.history.replaceState(null, "", resolved.canonicalPath);
        }
      }
    }

    async function init() {
      void applyLocationRoute();
      const token = getProfileToken();
      if (token) {
        try {
          const session = await fetchSession();
          if (session.user) {
            applyStoredThemeOrKeepAdaptive(session.user.user_id);
            setCardOrientation(getStoredOrientation(session.user.user_id));
            hydrateReleaseCardLayout(session.user.user_id);
            setProfile(session.user);
            if (session.token) {
              saveProfile(session.user, session.token);
            }
          } else {
            clearProfile();
            setProfile(null);
          }
        } catch {
          // Keep the stored profile on transient session failures (common when
          // leaf/home APIs are slow on refresh). Only force the picker when
          // there is no cached profile to fall back on.
          const stored = getStoredProfile();
          if (stored) {
            setProfile(stored);
          } else {
            clearProfile();
            setProfile(null);
          }
        }
      } else {
        const stored = getStoredProfile();
        if (stored) {
          clearProfile();
        }
        setProfile(null);
      }

      try {
        const s = await fetchAppSettings();
        setMediaRootConfigured(s.media_root_configured);
        rememberMediaRootConfigured(s.media_root_configured);
        if (typeof s.play_videos_locally === "boolean") {
          setPlayVideosLocally(s.play_videos_locally);
        }
        if (!s.media_root_chosen) {
          setSourceModal("welcome");
        }
      } catch {
        // API down (e.g. only Vite running) — keep any cached flag and do not
        // reopen the welcome picker as if the media root was cleared.
        const cached = readCachedMediaRootConfigured();
        if (cached != null) {
          setMediaRootConfigured(cached);
        }
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (mediaRootConfigured !== true || profile == null) return;
    // Warm home panes in the background so first open isn't empty-chrome-only.
    void prefetchMusicDashboard();
    void prefetchSeriesDashboard();
    void prefetchMoviesDashboard();
    void prefetchBooksDashboard();
    void prefetchGamesDashboard();
    void prefetchCollectionPresence();
    void prefetchAllMediaCollections(profile.user_id);
    void prefetchUniverses("movies");
    void prefetchUniverses("series");
    void prefetchUniverses("books");
    void prefetchUniverses("games");
  }, [mediaRootConfigured, profile]);

  useEffect(() => {
    initGlobalMusicPlayer();
  }, []);

  useEffect(() => {
    setGlobalMusicUserId(profile?.user_id);
  }, [profile?.user_id]);

  useEffect(() => {
    function onProfileRequired() {
      globalMusicClear();
      setSwitchingProfile(false);
      setHighlightProfileId(null);
      setEditProfileOpen(false);
      setProfile(null);
    }
    window.addEventListener(PROFILE_REQUIRED_EVENT, onProfileRequired);
    return () => {
      window.removeEventListener(PROFILE_REQUIRED_EVENT, onProfileRequired);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function onPopState() {
      const sync = parsePathToViewSync(
        window.location.pathname,
        window.location.search
      );
      if (sync) setView(sync);
      const resolved = await resolvePathToView(
        window.location.pathname,
        window.location.search
      );
      if (cancelled) return;

      if (resolved) {
        setView(resolved.view);
        if (
          resolved.canonicalPath &&
          resolved.canonicalPath !==
            window.location.pathname + window.location.search
        ) {
          window.history.replaceState(null, "", resolved.canonicalPath);
        }
        return;
      }

      if (window.location.pathname === "/" || window.location.pathname === "") {
        setView({ kind: "hub" });
      }
    }

    function onRestoreRoute(e: Event) {
      const href = (e as CustomEvent<{ href?: string }>).detail?.href;
      if (!href || typeof href !== "string") return;
      const cur =
        window.location.pathname +
        window.location.search +
        window.location.hash;
      if (cur === href) {
        void onPopState();
        return;
      }
      window.history.pushState(null, "", href);
      void onPopState();
    }

    window.addEventListener("popstate", onPopState);
    window.addEventListener(
      "mystack-restore-route",
      onRestoreRoute as EventListener
    );
    return () => {
      cancelled = true;
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener(
        "mystack-restore-route",
        onRestoreRoute as EventListener
      );
    };
  }, []);

  useEffect(() => {
    function onOpenUserPlaylist(e: Event) {
      const detail = (e as CustomEvent<{ playlistId?: number; module?: string }>)
        .detail;
      const id = detail?.playlistId;
      if (typeof id !== "number" || !Number.isFinite(id)) return;
      pushUserPlaylistRoute(id);
      setView({ kind: "music", tab: "playlists", playlistId: id });
    }
    function onOpenModuleHome(e: Event) {
      const mod = String(
        (e as CustomEvent<{ module?: string }>).detail?.module || ""
      ).toLowerCase();
      if (mod === "series") {
        pushSeriesRootRoute();
        setView({
          kind: "series",
          franchiseId: undefined,
          subseriesId: undefined,
          section: undefined,
          overviewTab: undefined,
          universeId: undefined,
        });
        return;
      }
      if (mod === "movies") {
        pushMoviesRootRoute();
        setView({
          kind: "movies",
          franchiseId: undefined,
          filmId: undefined,
          section: undefined,
          overviewTab: undefined,
          universeId: undefined,
        });
        return;
      }
      if (mod === "books") {
        pushBooksRootRoute();
        setView({
          kind: "books",
          franchiseId: undefined,
          bookId: undefined,
          section: undefined,
          overviewTab: undefined,
          universeId: undefined,
        });
        return;
      }
      if (mod === "games") {
        pushGamesRootRoute();
        setView({
          kind: "games",
          franchiseId: undefined,
          gameId: undefined,
          section: undefined,
          overviewTab: undefined,
          universeId: undefined,
        });
        return;
      }
      pushMusicRootRoute();
      setView({ kind: "music", tab: "home", playlistId: undefined });
    }
    window.addEventListener(
      "mystack:open-user-playlist",
      onOpenUserPlaylist as EventListener
    );
    window.addEventListener(
      "mystack:open-module-home",
      onOpenModuleHome as EventListener
    );
    return () => {
      window.removeEventListener(
        "mystack:open-user-playlist",
        onOpenUserPlaylist as EventListener
      );
      window.removeEventListener(
        "mystack:open-module-home",
        onOpenModuleHome as EventListener
      );
    };
  }, []);

  useEffect(() => {
    if (view.kind === "hub") {
      // Hub uses the fixed menu theme; Adaptive stays preferred for modules.
      clearMediaTheme(profile?.user_id, { restoreHomeAdaptive: false });
    }
  }, [view.kind, profile?.user_id]);

  function handleProfileSelected(user: ProfileUser, token: string) {
    setSwitchingProfile(false);
    clearAllDashboardCaches();
    // Persist session first so theme scope can read nsfw_unlocked for Admin.
    saveProfile(user, token);
    applyProfilePreferences(user.user_id, user.nsfw_unlocked);
    setCardOrientation(getStoredOrientation(user.user_id));
    hydrateReleaseCardLayout(user.user_id);
    setProfile(user);
    setHighlightProfileId(null);
    if (parsePlaylistsGridPath(window.location.pathname)) {
      setView({ kind: "music", tab: "playlists" });
    } else if (parseUserPlaylistPath(window.location.pathname) != null) {
      setView({
        kind: "music",
        tab: "playlists",
        playlistId: parseUserPlaylistPath(window.location.pathname) ?? undefined,
      });
    } else {
      setView({ kind: "hub" });
    }
  }

  function handleProfileUpdated(user: ProfileUser) {
    const token = getProfileToken();
    if (token) {
      saveProfile(user, token);
    }
    setProfile(user);
  }

  function handleSwitchProfile() {
    globalMusicClear();
    if (profile?.user_id) {
      setHighlightProfileId(profile.user_id);
      beginProfileSwitchTheme(profile.user_id);
    } else {
      beginProfileSwitchTheme();
    }
    setSwitchingProfile(true);
    setSourceModal(null);
  }

  function handleSourceChosen(path: string) {
    setMediaRootConfigured(true);
    setSourceModal(null);
    setError(null);
    if (path) setBusy("");
    clearAllDashboardCaches();
    if (window.location.pathname !== "/" && window.location.pathname !== "") {
      window.history.pushState(null, "", "/");
    }
    setView({ kind: "hub" });
  }



  const setOrientation = (next: CardOrientation) => {
    setCardOrientation(next);
    if (profile?.user_id) {
      saveOrientation(profile.user_id, next);
    }
  };



  async function handleImport() {

    setBusy("Importing…");

    setError(null);

    try {

      await importSql(false);

      setBusy("Import done");

    } catch (e) {

      setError(e instanceof Error ? e.message : String(e));

      setBusy("");

    }

  }



  async function handleRegenerateModuleIcons() {
    setModuleIconsBusy(true);
    setError(null);
    try {
      const stats = await regenerateMediaModuleIcons(true);
      const modules = stats.modules || [];
      const written = modules.filter((m) => m.ico === "written").length;
      const missing = modules.filter((m) => m.ico === "skipped_no_source").length;
      setBusy(
        missing
          ? `Module icons: ${written} written, ${missing} missing asset`
          : `Module icons: ${written} written`
      );
      window.setTimeout(() => setBusy(""), 4000);
      setModuleIconsConfirmOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setModuleIconsBusy(false);
    }
  }

  async function handleSync() {
    setBusy("Syncing…");
    try {
      await syncFolders("all");
      setBusy("Sync done");
      window.setTimeout(() => setBusy(""), 2500);
      // Folder sync already rebuilds the franchise index; refresh dashboards.
      clearMusicDashboardCache();
      clearSeriesDashboardCache();
      clearMoviesDashboardCache();
      clearBooksDashboardCache();
      clearGamesDashboardCache();
      void prefetchMusicDashboard({ force: true });
      void prefetchSeriesDashboard({ force: true });
      void prefetchMoviesDashboard({ force: true });
      void prefetchBooksDashboard({ force: true });
      void prefetchGamesDashboard({ force: true });
      setSyncTick((t) => t + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy("");
    }
  }

  const openMusic = useCallback((patch: Partial<Extract<View, { kind: "music" }>>) => {

    setView((v) =>

      v.kind === "music"

        ? { ...v, ...patch }

        : { kind: "music", tab: "home", ...patch }

    );

  }, []);



  function selectMedia(opt: MediaOption) {
    clearMediaTheme(profile?.user_id);
    // Cursor often sits over the first home pane after the media menu closes.
    suppressDashHoverUntilPointerMove();

    if (opt.kind === "music") {
      pushMusicRootRoute();
      setView({ kind: "music", tab: "home" });
      return;
    }

    if (opt.kind === "series") {
      pushSeriesRootRoute();
      setView({ kind: "series" });
      return;
    }

    if (opt.kind === "movies") {
      pushMoviesRootRoute();
      setView({ kind: "movies" });
      return;
    }

    if (opt.kind === "books") {
      pushBooksRootRoute();
      setView({ kind: "books" });
      return;
    }

    if (opt.kind === "games") {
      pushGamesRootRoute();
      setView({ kind: "games" });
      return;
    }

    if (opt.kind === "photos") {
      pushPhotosRootRoute();
      setView({ kind: "photos" });
      return;
    }

    if (opt.kind === "files") {
      pushFilesRootRoute();
      setView({ kind: "files" });
      return;
    }

    if (opt.kind === "hobbies") {
      pushHobbiesRootRoute();
      setView({ kind: "hobbies", tab: "home" });
    }
  }

  function openUniversePage(
    universeId: number,
    fromModule: "series" | "movies" | "books" | "games",
    from: "home" | "catalog" = "catalog",
    universeName?: string
  ) {
    setMediaEntrySource(from);
    setUniverseReturnTarget({
      module: fromModule,
      source: from,
      universeId,
      universeName,
    });
    pushUniverseRoute({
      universeId,
      universeName,
      section: "overview",
      overviewTab: "about",
    });
    setView({
      kind: "universe",
      universeId,
      section: "overview",
      overviewTab: "about",
    });
  }

  function backFromUniverse() {
    const ret = getUniverseReturnTarget();
    const from = getMediaEntrySource() || ret.source;
    clearMediaTheme(profile?.user_id);
    if (ret.module === "movies") {
      if (from === "home") pushMoviesRootRoute();
      else pushMoviesCatalogRoute();
      setView({ kind: "movies" });
      return;
    }
    if (ret.module === "books") {
      if (from === "home") pushBooksRootRoute();
      else pushBooksCatalogRoute();
      setView({ kind: "books" });
      return;
    }
    if (ret.module === "games") {
      if (from === "home") pushGamesRootRoute();
      else pushGamesCatalogRoute();
      setView({ kind: "games" });
      return;
    }
    if (from === "home") pushSeriesRootRoute();
    else pushSeriesCatalogRoute();
    setView({ kind: "series" });
  }



  const isMusic = view.kind === "music";

  const musicTab = isMusic ? (view.tab ?? "home") : undefined;



  const isAdmin = profile?.is_admin === true;
  const isPrimaryAdmin =
    profile?.is_primary_admin === true || profile?.user_id === 1;
  const profileReady = profile != null && profile !== undefined;
  const showProfilePicker = profile === null || switchingProfile;

  const adminSetupMenuProps = isAdmin
    ? {
        onChooseSource: () => setSourceModal("settings"),
        onCreateLibrary: undefined as (() => void) | undefined,
        onApiCredentials: () => setApiCredentialsOpen(true),
        onAdminAppSettings: () => setAdminAppSettingsOpen(true),
      }
    : {
        onChooseSource: undefined as (() => void) | undefined,
        onCreateLibrary: undefined as (() => void) | undefined,
        onApiCredentials: undefined as (() => void) | undefined,
        onAdminAppSettings: undefined as (() => void) | undefined,
      };

  const hubMenu = (
    <AppMenu
      onImport={handleImport}
      onSync={handleSync}
      {...adminSetupMenuProps}
      onRegenerateModuleIcons={
        isAdmin ? () => setModuleIconsConfirmOpen(true) : undefined
      }
      isAdmin={isAdmin}
      userId={profile?.user_id}
      nsfwUnlocked={Boolean(profile?.nsfw_unlocked)}
      profileName={profile?.username}
      onSwitchProfile={handleSwitchProfile}
      onEditProfile={
        profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
      }
    />
  );

  const appReady = profileReady && mediaRootConfigured === true;
  const showApp = appReady;
  const booting =
    profile === undefined ||
    (profileReady && mediaRootConfigured === null);

  const showSourceModal =
    profileReady &&
    (sourceModal === "settings" ||
      sourceModal === "create" ||
      (sourceModal === "welcome" && !mediaRootConfigured));

  const screensaverCtx = useMemo(
    () => (view.kind === "hub" ? null : screensaverContextFromView(view)),
    [view]
  );
  const idleBlocked =
    !appReady ||
    showProfilePicker ||
    editProfileOpen ||
    moduleIconsConfirmOpen ||
    apiCredentialsOpen ||
    adminAppSettingsOpen ||
    Boolean(sourceModal) ||
    musicSnap.visualizerOpen ||
    localVideoOpen ||
    screensaverOpen;

  // Module screensaver after 90s; hub → profile picker after 3 min.
  const moduleIdle = useIdleGate({
    idleMs: 90_000,
    enabled: Boolean(appReady && screensaverCtx && !showProfilePicker),
    paused: idleBlocked,
  });
  const hubIdle = useIdleGate({
    idleMs: 180_000,
    enabled: Boolean(appReady && view.kind === "hub" && !showProfilePicker),
    paused:
      showProfilePicker ||
      editProfileOpen ||
      moduleIconsConfirmOpen ||
      apiCredentialsOpen ||
      adminAppSettingsOpen ||
      Boolean(sourceModal) ||
      localVideoOpen,
  });

  const dismissScreensaver = useCallback(() => setScreensaverOpen(false), []);

  const moduleIdlePrev = useRef(false);
  useEffect(() => {
    const rising = moduleIdle && !moduleIdlePrev.current;
    moduleIdlePrev.current = moduleIdle;
    if (!rising || !screensaverCtx) return;
    // Playing music → Visualizer instead of screensaver.
    if (musicSnap.playing && musicSnap.hasTrack) {
      globalMusicSetVisualizerOpen(true);
      return;
    }
    if (musicSnap.visualizerOpen || localVideoOpen) return;
    setScreensaverOpen(true);
  }, [
    moduleIdle,
    screensaverCtx,
    musicSnap.playing,
    musicSnap.hasTrack,
    musicSnap.visualizerOpen,
    localVideoOpen,
  ]);

  useEffect(() => {
    if (!hubIdle || view.kind !== "hub") return;
    handleSwitchProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot on hub idle
  }, [hubIdle, view.kind]);

  useEffect(() => {
    if (musicSnap.visualizerOpen || localVideoOpen) {
      dismissScreensaver();
    }
  }, [musicSnap.visualizerOpen, localVideoOpen, dismissScreensaver]);

  // Leave screensaver when navigating away from its context.
  useEffect(() => {
    dismissScreensaver();
  }, [view, dismissScreensaver]);

  const mediaSwitchValue = useMemo(
    () => ({
      currentKind: view.kind,
      selectMedia: (kind: MediaSwitchKind) => {
        selectMedia(
          MEDIA_OPTIONS.find((o) => o.kind === kind) ?? {
            id: 0,
            kind,
            label: kind,
          }
        );
      },
      showSwitchMedia: view.kind !== "hub",
    }),
    [view.kind]
  );

  return (
    <MediaSwitchProvider value={mediaSwitchValue}>
    <AdminSetupProvider value={adminSetupMenuProps}>
    <PlayVideosProvider
      initialPlayLocally={playVideosLocally}
      isAdmin={isAdmin}
      menuModuleActive={view.kind === "movies" || view.kind === "series"}
    >
    <div className={`app ${view.kind === "hub" ? "app--hub" : "app--module-view"}`}>

      {booting && (
        <div className="app-boot" role="status" aria-live="polite" aria-busy="true" />
      )}

      {showProfilePicker && (
        <ProfilePickerModal
          onSelected={handleProfileSelected}
          highlightUserId={highlightProfileId}
          backProfileName={
            switchingProfile
              ? view.kind === "hub"
                ? "hub"
                : profile?.username
              : null
          }
          onBack={
            switchingProfile
              ? () => {
                  endProfileSwitchTheme(profile?.user_id);
                  setSwitchingProfile(false);
                  setHighlightProfileId(null);
                }
              : undefined
          }
        />
      )}

      {editProfileOpen && profile && (
        <ProfileEditModal
          profile={profile}
          lockName={Boolean(isPrimaryAdmin)}
          onClose={() => setEditProfileOpen(false)}
          onSaved={(user) => {
            handleProfileUpdated(user);
            setEditProfileOpen(false);
          }}
        />
      )}

      {showSourceModal && (
        <MediaSourceModal
          required={sourceModal === "welcome"}
          canConfigure={isAdmin}
          initialMode={sourceModal === "create" ? "create" : "choose"}
          title={sourceModal === "welcome" ? undefined : "Media folder"}
          onDone={handleSourceChosen}
          onClose={
            sourceModal === "welcome" ? undefined : () => setSourceModal(null)
          }
          onSwitchProfile={handleSwitchProfile}
        />
      )}

      {apiCredentialsOpen && isAdmin ? (
        <ApiCredentialsModal onClose={() => setApiCredentialsOpen(false)} />
      ) : null}

      {adminAppSettingsOpen && isAdmin ? (
        <AdminAppSettingsModal onClose={() => setAdminAppSettingsOpen(false)} />
      ) : null}

      {moduleIconsConfirmOpen && (
        <ConfirmDialog
          title="Refresh icons?"
          message="Overwrite desktop.ini and folder.ico for all media modules?"
          confirmLabel="Refresh icons"
          busy={moduleIconsBusy}
          onConfirm={() => void handleRegenerateModuleIcons()}
          onClose={() => !moduleIconsBusy && setModuleIconsConfirmOpen(false)}
        />
      )}

      {appReady && view.kind === "hub" && (

        <header className="header header--hub">

          <HubBrand />

          <span className="spacer" />

          {busy && <span className="status-bar">{busy}</span>}

          {hubMenu}

        </header>

      )}



      <main className={`main ${view.kind === "hub" ? "main--hub" : "main--module"}`}>

        {appReady && error && <div className="error">{error}</div>}



        {appReady && view.kind === "hub" && (

          <HubPage

            onSelect={(id) => {

              const opt = MEDIA_OPTIONS.find((m) => m.id === id);

              if (opt) selectMedia(opt);

            }}

          />

        )}



        {showApp && view.kind === "music" && (

          <MusicModule
            key={profile.user_id}
            tab={musicTab ?? "home"}

            bandId={view.bandId}

            artistSection={view.artistSection}

            artistOverviewTab={view.artistOverviewTab}

            releaseId={view.releaseId}

            releaseTab={view.releaseTab}

            mediaItemId={view.mediaItemId}

            tourSlug={view.tourSlug}

            showSlug={view.showSlug}

            showTab={view.showTab}

            playlistSlug={view.playlistSlug}

            playlistId={view.playlistId}

            genreFilterId={view.genreFilterId}

            countryFilterId={view.countryFilterId}

            countryFilterName={view.countryFilterName}

            cardOrientation={cardOrientation}

            mediaOptions={MEDIA_OPTIONS}

            busy={busy}

            syncTick={syncTick}

            onImport={handleImport}

            onSync={handleSync}

            onSetOrientation={setOrientation}

            onTab={(tab: MusicTab) => {
              if (tab === "playlists") {
                pushPlaylistsGridRoute();
              } else if (tab === "home") {
                pushMusicRootRoute();
              } else if (tab === "collection") {
                pushMusicCollectionRoute();
              }
              openMusic({ tab, bandId: undefined, playlistId: undefined });
            }}

            onBand={(id, artistSection = "overview") =>
              openMusic(
                id !== undefined
                  ? {
                      bandId: id,
                      tab: "artists",
                      artistSection,
                      artistOverviewTab: "about",
                      releaseId: undefined,
                      releaseTab: undefined,
                    }
                  : {
                      bandId: undefined,
                      tab: "artists",
                      artistSection: undefined,
                      artistOverviewTab: undefined,
                      releaseId: undefined,
                      releaseTab: undefined,
                    }
              )
            }

            onArtistNavigate={(section, overviewTab) =>
              openMusic({
                artistSection: section,
                artistOverviewTab: overviewTab,
                releaseId: undefined,
                releaseTab: undefined,
                mediaItemId: undefined,
                tourSlug: undefined,
                showSlug: undefined,
                showTab: undefined,
                playlistSlug: undefined,
              })
            }

            onTourNavigate={(next) =>
              openMusic({
                artistSection: "tours",
                tourSlug: next.tourSlug,
                showSlug: next.showSlug,
                showTab: next.showTab,
                releaseId: undefined,
                releaseTab: undefined,
                mediaItemId: undefined,
                playlistSlug: undefined,
              })
            }

            onPlaylistNavigate={(slug) =>
              openMusic({
                artistSection: "audio",
                playlistSlug: slug,
                releaseId: undefined,
                releaseTab: undefined,
                mediaItemId: undefined,
              })
            }

            onMediaItemNavigate={(itemId, section) =>
              openMusic({
                mediaItemId: itemId,
                artistSection: section ?? view.artistSection ?? "video",
                tab: "artists",
                releaseId: undefined,
                releaseTab: undefined,
              })
            }

            onOpenSeriesFolder={(folderPath) => {
              void seriesLeafFromFolderPath(folderPath).then((leaf) => {
                if (!leaf) return;
                const bandId = view.kind === "music" ? view.bandId : undefined;
                if (bandId != null) {
                  saveSeriesEntryReferrer({
                    kind: "music",
                    bandId,
                    artistSection: "series",
                    title: leaf.franchiseName,
                  });
                }
                pushSeriesRoute({
                  franchiseId: leaf.franchiseId,
                  franchiseName: leaf.franchiseName,
                  subseriesId: leaf.subseriesId,
                  subseriesTitle: leaf.subseriesTitle,
                  section: "overview",
                  overviewTab: "about",
                });
                setView({
                  kind: "series",
                  franchiseId: leaf.franchiseId,
                  subseriesId: leaf.subseriesId,
                  section: "overview",
                  overviewTab: "about",
                });
              });
            }}

            onOpenMoviesLeaf={(franchiseId, filmId, opts) => {
              const bandId = view.kind === "music" ? view.bandId : undefined;
              if (bandId != null) {
                saveSeriesEntryReferrer({
                  kind: "music",
                  bandId,
                  artistSection: "video",
                  title: opts?.franchiseName,
                });
              }
              pushMoviesRoute({
                franchiseId,
                franchiseName: opts?.franchiseName,
                filmId,
                filmTitle: opts?.filmTitle,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "movies",
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
              });
            }}

            onOpenBooksLeaf={(franchiseId, bookId, opts) => {
              const bandId = view.kind === "music" ? view.bandId : undefined;
              if (bandId != null) {
                saveSeriesEntryReferrer({
                  kind: "music",
                  bandId,
                  artistSection: "library",
                  title: opts?.franchiseName,
                });
              }
              pushBooksRoute({
                franchiseId,
                franchiseName: opts?.franchiseName,
                bookId,
                bookTitle: opts?.bookTitle,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "books",
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
              });
            }}

            onOpenGamesLeaf={(franchiseId, gameId, opts) => {
              const bandId = view.kind === "music" ? view.bandId : undefined;
              if (bandId != null) {
                saveSeriesEntryReferrer({
                  kind: "music",
                  bandId,
                  artistSection: "overview",
                  title: opts?.franchiseName,
                });
              }
              pushGamesRoute({
                franchiseId,
                franchiseName: opts?.franchiseName,
                gameId,
                gameTitle: opts?.gameTitle,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: "overview",
                overviewTab: "about",
              });
            }}

            onReleaseNavigate={(releaseId, releaseTab, patchBandId) =>
              openMusic({
                releaseId,
                releaseTab: releaseTab ?? "overview",
                artistSection: "audio",
                tab: "artists",
                playlistSlug: undefined,
                mediaItemId: undefined,
                ...(patchBandId !== undefined ? { bandId: patchBandId } : {}),
              })
            }

            onPlaylist={(id) => {
              if (id != null) {
                window.history.pushState(null, "", `/music/playlists/${id}`);
              } else if (window.location.pathname.startsWith("/music/playlists/")) {
                pushPlaylistsGridRoute();
              }
              openMusic({ playlistId: id, tab: "playlists", bandId: undefined });
            }}

            onGenreFilter={(id) =>
              openMusic(
                id !== undefined
                  ? {
                      genreFilterId: id,
                      countryFilterId: undefined,
                      countryFilterName: undefined,
                      tab: "artists",
                      bandId: undefined,
                      playlistId: undefined,
                    }
                  : { genreFilterId: undefined }
              )
            }

            onCountryFilter={(id, name) =>
              openMusic(
                id != null || name
                  ? {
                      countryFilterId: id ?? undefined,
                      countryFilterName: id == null ? name : undefined,
                      genreFilterId: undefined,
                      tab: "artists",
                      bandId: undefined,
                      playlistId: undefined,
                    }
                  : {
                      countryFilterId: undefined,
                      countryFilterName: undefined,
                    }
              )
            }

            onSelectMedia={selectMedia}

            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            userId={profile?.user_id}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            onBackToSeries={(franchiseId, subseriesId, restore) => {
              // Empty franchiseId → Series home/catalog (artist opened from a music-linked card).
              if (!franchiseId) {
                if (restore?.tab === "home") {
                  pushSeriesRootRoute();
                  setView({
                    kind: "series",
                    franchiseId: undefined,
                    subseriesId: undefined,
                    section: "overview",
                    overviewTab: "about",
                  });
                  return;
                }
                setPendingCatalogBrowse({
                  module: "series",
                  mode: "name",
                  letter: restore?.letter || "A",
                });
                pushSeriesCatalogRoute();
                setView({
                  kind: "series",
                  franchiseId: undefined,
                  subseriesId: undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              pushSeriesRoute({
                franchiseId,
                subseriesId,
                section: "audio",
                overviewTab: "about",
              });
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                section: "audio",
                overviewTab: "about",
              });
            }}
            onBackToMovies={(franchiseId, restore, filmId, filmTitle) => {
              // Leaf film → return to that film (e.g. opened Artist from film MUSIC).
              if (franchiseId && filmId) {
                pushMoviesRoute({
                  franchiseId,
                  filmId,
                  filmTitle,
                  section: "audio",
                  overviewTab: "about",
                });
                setView({
                  kind: "movies",
                  franchiseId,
                  filmId,
                  section: "audio",
                  overviewTab: "about",
                });
                return;
              }
              // Empty franchiseId → Movies home/catalog (music-linked card from Home/Catalog).
              if (!franchiseId) {
                if (restore?.tab === "home") {
                  pushMoviesRootRoute();
                  setView({
                    kind: "movies",
                    franchiseId: undefined,
                    filmId: undefined,
                    section: "overview",
                    overviewTab: "about",
                  });
                  return;
                }
                setPendingCatalogBrowse({
                  module: "movies",
                  mode: "name",
                  letter: restore?.letter || "A",
                });
                pushMoviesCatalogRoute();
                setView({
                  kind: "movies",
                  franchiseId: undefined,
                  filmId: undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              // Real Movies franchise hub (opened Artist from hub MUSIC / related).
              pushMoviesRoute({
                franchiseId,
                section: "audio",
                overviewTab: "about",
              });
              setView({
                kind: "movies",
                franchiseId,
                section: "audio",
                overviewTab: "about",
              });
            }}
            onBackToBooks={(franchiseId, restore, bookId) => {
              if (franchiseId && bookId) {
                pushBooksRoute({
                  franchiseId,
                  bookId,
                  section: "audio",
                  overviewTab: "about",
                });
                setView({
                  kind: "books",
                  franchiseId,
                  bookId,
                  section: "audio",
                  overviewTab: "about",
                });
                return;
              }
              if (!franchiseId) {
                if (restore?.tab === "home") {
                  pushBooksRootRoute();
                  setView({
                    kind: "books",
                    franchiseId: undefined,
                    bookId: undefined,
                    section: "overview",
                    overviewTab: "about",
                  });
                  return;
                }
                setPendingCatalogBrowse({
                  module: "books",
                  mode: "name",
                  letter: restore?.letter || "A",
                });
                pushBooksCatalogRoute();
                setView({
                  kind: "books",
                  franchiseId: undefined,
                  bookId: undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              pushBooksRoute({
                franchiseId,
                section: "audio",
                overviewTab: "about",
              });
              setView({
                kind: "books",
                franchiseId,
                section: "audio",
                overviewTab: "about",
              });
            }}
            onBackToGames={(franchiseId, restore, gameId) => {
              if (!franchiseId) {
                if (restore?.tab === "home") {
                  pushGamesRootRoute();
                  setView({
                    kind: "games",
                    franchiseId: undefined,
                    gameId: undefined,
                    section: "overview",
                    overviewTab: "about",
                  });
                  return;
                }
                setPendingCatalogBrowse({
                  module: "games",
                  mode: "name",
                  letter: restore?.letter || "A",
                });
                pushGamesCatalogRoute();
                setView({
                  kind: "games",
                  franchiseId: undefined,
                  gameId: undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              pushGamesRoute({
                franchiseId,
                gameId,
                section: gameId ? "audio" : "overview",
                overviewTab: "about",
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: gameId ? "audio" : "overview",
                overviewTab: "about",
              });
            }}
            onBackToPhotos={() => {
              pushPhotosRootRoute();
              setView({ kind: "photos" });
            }}
            onBackToHobbies={(collectionId) => {
              clearMediaTheme(profile?.user_id);
              if (collectionId != null && Number.isFinite(collectionId)) {
                pushHobbiesCollectionRoute(collectionId);
                setView({ kind: "hobbies", collectionId });
                return;
              }
              pushHobbiesRootRoute();
              setView({ kind: "hobbies", tab: "home" });
            }}

          />

        )}



        {showApp && view.kind === "universe" && (
          <UniversePage
            key={`universe-${profile.user_id}-${view.universeId}`}
            universeId={view.universeId}
            section={view.section}
            overviewTab={view.overviewTab}
            busy={busy}
            isAdmin={isAdmin}
            userId={profile?.user_id}
            onImport={handleImport}
            onSync={handleSync}
            {...adminSetupMenuProps}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            onBack={backFromUniverse}
            backLabel={
              (getMediaEntrySource() || getUniverseReturnTarget().source) ===
              "home"
                ? "HOME"
                : "CATALOG"
            }
            onNavigate={(patch) =>
              setView({
                kind: "universe",
                universeId: view.universeId,
                section: patch.section ?? view.section,
                overviewTab: patch.overviewTab ?? view.overviewTab,
              })
            }
            onOpenSeriesLeaf={(franchiseId, subseriesId) => {
              pushSeriesRoute({
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenMoviesLeaf={(franchiseId, filmId) => {
              pushMoviesRoute({
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "movies",
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenBooksLeaf={(franchiseId, bookId) => {
              pushBooksRoute({
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "books",
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenGamesLeaf={(franchiseId, gameId) => {
              pushGamesRoute({
                franchiseId,
                gameId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenSeriesFranchise={(franchiseId) => {
              pushSeriesRoute({
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "series",
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenMoviesFranchise={(franchiseId) => {
              pushMoviesRoute({
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "movies",
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenBooksFranchise={(franchiseId) => {
              pushBooksRoute({
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "books",
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onOpenGamesFranchise={(franchiseId) => {
              pushGamesRoute({
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
              setView({
                kind: "games",
                franchiseId,
                section: "overview",
                overviewTab: "about",
                universeId: view.universeId,
              });
            }}
            onBrowseCatalog={(target) => {
              const module =
                getUniverseReturnTarget().module === "movies"
                  ? "movies"
                  : "series";
              clearMediaTheme(profile?.user_id);
              setMediaEntrySource("catalog");
              setPendingCatalogBrowse({ module, ...target });
              if (module === "movies") {
                pushMoviesCatalogRoute();
                setView({ kind: "movies" });
              } else {
                pushSeriesCatalogRoute();
                setView({ kind: "series" });
              }
            }}
          />
        )}

        {showApp && view.kind === "series" && (
          <SeriesModule
            key={`series-${profile.user_id}`}
            mediaOptions={MEDIA_OPTIONS}
            busy={busy}
            syncTick={syncTick}
            onImport={handleImport}
            onSync={handleSync}
            onSelectMedia={selectMedia}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            userId={profile?.user_id}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            franchiseId={view.franchiseId}
            subseriesId={view.subseriesId}
            seasonId={view.seasonId}
            section={view.section}
            overviewTab={view.overviewTab}
            universeId={view.universeId}
            cardOrientation={cardOrientation}
            onSetOrientation={setOrientation}
            onNavigate={(patch) => {
              const franchiseId =
                "franchiseId" in patch ? patch.franchiseId : view.franchiseId;
              const subseriesId =
                "subseriesId" in patch ? patch.subseriesId : view.subseriesId;
              const seasonId =
                "seasonId" in patch ? patch.seasonId : view.seasonId;
              const section = patch.section ?? view.section ?? "overview";
              const overviewTab =
                "overviewTab" in patch
                  ? patch.overviewTab
                  : view.overviewTab;
              const universeId =
                "universeId" in patch ? patch.universeId : view.universeId;
              if (franchiseId) {
                pushSeriesRoute({
                  franchiseId,
                  franchiseName: patch.franchiseName,
                  subseriesId,
                  subseriesTitle: patch.subseriesTitle,
                  seasonId,
                  seasonTitle: patch.seasonTitle,
                  section: section as import("./types").SeriesSection,
                  overviewTab:
                    overviewTab as import("./types").SeriesOverviewTab,
                  universeId,
                });
              }
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                seasonId,
                section,
                overviewTab,
                universeId,
              });
            }}
            onOpenMusicRelease={(bandId, releaseId, seriesCtx) => {
              saveReleaseReferrer({
                bandId,
                section: "audio",
                source: "series",
                franchiseId: seriesCtx?.franchiseId,
                subseriesId: seriesCtx?.subseriesId,
                franchiseName: seriesCtx?.franchiseName,
                franchiseIconUrl: seriesCtx?.franchiseIconUrl,
                fromTab: seriesCtx?.fromTab,
                catalogLetter: seriesCtx?.catalogLetter,
              });
              pushArtistRoute({
                bandId,
                section: "audio",
                overviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "audio",
                artistOverviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
            }}
            onOpenArtist={(bandId, artistSection = "overview") => {
              pushArtistRoute({
                bandId,
                section: artistSection,
                overviewTab: "about",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection,
                artistOverviewTab: "about",
              });
            }}
            onOpenMoviesFranchise={(franchiseId, filmId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushMoviesRoute({
                franchiseId,
                filmId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "movies",
                franchiseId,
                filmId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenBooksFranchise={(franchiseId, bookId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushBooksRoute({
                franchiseId,
                bookId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "books",
                franchiseId,
                bookId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenGamesFranchise={(franchiseId, gameId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushGamesRoute({
                franchiseId,
                gameId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenGamesHome={(restore) => {
              clearMediaTheme(profile?.user_id);
              if (restore?.fromTab === "catalog") {
                pushGamesCatalogRoute();
              } else {
                pushGamesRootRoute();
              }
              setView({
                kind: "games",
                franchiseId: undefined,
                gameId: undefined,
                section: undefined,
                overviewTab: undefined,
              });
            }}
            onOpenMoviesHome={(restore) => {
              clearMediaTheme(profile?.user_id);
              if (restore?.fromTab === "catalog") {
                pushMoviesCatalogRoute();
              } else {
                pushMoviesRootRoute();
              }
              setView({
                kind: "movies",
                franchiseId: undefined,
                filmId: undefined,
                section: undefined,
                overviewTab: undefined,
              });
            }}
            onOpenBooksHome={(restore) => {
              clearMediaTheme(profile?.user_id);
              if (restore?.fromTab === "catalog") {
                pushBooksCatalogRoute();
              } else {
                pushBooksRootRoute();
              }
              setView({
                kind: "books",
                franchiseId: undefined,
                bookId: undefined,
                section: undefined,
                overviewTab: undefined,
              });
            }}
            onOpenUniversePage={(id, from, name) =>
              openUniversePage(id, "series", from, name)
            }
            onBackToPhotos={() => {
              pushPhotosRootRoute();
              setView({ kind: "photos" });
            }}
          />
        )}

        {showApp && view.kind === "movies" && (
          <MoviesModule
            key={`movies-${profile.user_id}`}
            mediaOptions={MEDIA_OPTIONS}
            busy={busy}
            syncTick={syncTick}
            onImport={handleImport}
            onSync={handleSync}
            onSelectMedia={selectMedia}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            userId={profile?.user_id}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            franchiseId={view.franchiseId}
            filmId={view.filmId}
            section={view.section}
            overviewTab={view.overviewTab}
            universeId={view.universeId}
            cardOrientation={cardOrientation}
            onSetOrientation={setOrientation}
            onNavigate={(patch) =>
              setView({
                kind: "movies",
                franchiseId:
                  "franchiseId" in patch ? patch.franchiseId : view.franchiseId,
                filmId: "filmId" in patch ? patch.filmId : view.filmId,
                section: patch.section ?? view.section,
                overviewTab:
                  "overviewTab" in patch
                    ? patch.overviewTab
                    : view.overviewTab,
                universeId:
                  "universeId" in patch ? patch.universeId : view.universeId,
              })
            }
            onOpenSeriesFranchise={(franchiseId, subseriesId, universeId) => {
              const isLanding = universeId != null;
              pushSeriesRoute({
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenBooksFranchise={(franchiseId, bookId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushBooksRoute({
                franchiseId,
                bookId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "books",
                franchiseId,
                bookId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenGamesFranchise={(franchiseId, gameId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushGamesRoute({
                franchiseId,
                gameId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenMusicRelease={(bandId, releaseId, ctx) => {
              saveReleaseReferrer({
                bandId,
                section: "audio",
                source: "movies",
                franchiseId: ctx?.franchiseId ?? view.franchiseId,
                fromTab: ctx?.fromTab,
                catalogLetter: ctx?.catalogLetter,
                franchiseName: ctx?.franchiseName,
                franchiseIconUrl: ctx?.franchiseIconUrl,
              });
              pushArtistRoute({
                bandId,
                section: "audio",
                overviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "audio",
                artistOverviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
            }}
            onOpenUniversePage={(id, from, name) =>
              openUniversePage(id, "movies", from, name)
            }
            onBackToPhotos={() => {
              pushPhotosRootRoute();
              setView({ kind: "photos" });
            }}
            onOpenArtist={(bandId, artistSection = "overview") => {
              pushArtistRoute({
                bandId,
                section: artistSection,
                overviewTab: "about",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection,
                artistOverviewTab: "about",
              });
            }}
          />
        )}

        {showApp && view.kind === "books" && (
          <BooksModule
            key={`books-${profile.user_id}`}
            mediaOptions={MEDIA_OPTIONS}
            busy={busy}
            syncTick={syncTick}
            onImport={handleImport}
            onSync={handleSync}
            onSelectMedia={selectMedia}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            userId={profile?.user_id}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            franchiseId={view.franchiseId}
            bookId={view.bookId}
            section={view.section}
            overviewTab={view.overviewTab}
            universeId={view.universeId}
            cardOrientation={cardOrientation}
            onSetOrientation={setOrientation}
            onNavigate={(patch) =>
              setView({
                kind: "books",
                franchiseId:
                  "franchiseId" in patch ? patch.franchiseId : view.franchiseId,
                bookId: "bookId" in patch ? patch.bookId : view.bookId,
                section: patch.section ?? view.section,
                overviewTab:
                  "overviewTab" in patch
                    ? patch.overviewTab
                    : view.overviewTab,
                universeId:
                  "universeId" in patch ? patch.universeId : view.universeId,
              })
            }
            onOpenSeriesFranchise={(franchiseId, subseriesId, universeId) => {
              const isLanding = universeId != null;
              pushSeriesRoute({
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenMoviesFranchise={(franchiseId, filmId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushMoviesRoute({
                franchiseId,
                filmId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "movies",
                franchiseId,
                filmId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenGamesFranchise={(franchiseId, gameId, section, universeId) => {
              const isLanding = universeId != null;
              const nextSection = (section as
                | "overview"
                | "movies"
                | "series"
                | "audio"
                | "music"
                | "library"
                | "games"
                | "gallery") || "overview";
              pushGamesRoute({
                franchiseId,
                gameId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: nextSection,
                overviewTab: isLanding ? "related" : "about",
                universeId,
              });
            }}
            onOpenUniversePage={(id, from, name) =>
              openUniversePage(id, "books", from, name)
            }
            onBackToPhotos={() => {
              pushPhotosRootRoute();
              setView({ kind: "photos" });
            }}
            onOpenArtist={(bandId, artistSection = "overview") => {
              pushArtistRoute({
                bandId,
                section: artistSection,
                overviewTab: "about",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection,
                artistOverviewTab: "about",
              });
            }}
            onOpenMusicRelease={(bandId, releaseId, ctx) => {
              saveReleaseReferrer({
                bandId,
                section: "audio",
                source: "books",
                franchiseId: ctx?.franchiseId ?? view.franchiseId,
                subseriesId: ctx?.subseriesId ?? view.bookId,
                fromTab: ctx?.fromTab,
                catalogLetter: ctx?.catalogLetter,
                franchiseName: ctx?.franchiseName,
                franchiseIconUrl: ctx?.franchiseIconUrl,
              });
              pushArtistRoute({
                bandId,
                section: "audio",
                overviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "audio",
                artistOverviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
            }}
          />
        )}

        {showApp && view.kind === "games" && (
          <GamesModule
            key={`games-${profile.user_id}`}
            mediaOptions={MEDIA_OPTIONS}
            busy={busy}
            syncTick={syncTick}
            onImport={handleImport}
            onSync={handleSync}
            onSelectMedia={selectMedia}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            userId={profile?.user_id}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            franchiseId={view.franchiseId}
            gameId={view.gameId}
            section={view.section}
            overviewTab={view.overviewTab}
            universeId={view.universeId}
            cardOrientation={cardOrientation}
            onSetOrientation={setOrientation}
            onNavigate={(patch) =>
              setView({
                kind: "games",
                franchiseId:
                  "franchiseId" in patch ? patch.franchiseId : view.franchiseId,
                gameId: "gameId" in patch ? patch.gameId : view.gameId,
                section: patch.section ?? view.section,
                overviewTab:
                  "overviewTab" in patch
                    ? patch.overviewTab
                    : view.overviewTab,
                universeId:
                  "universeId" in patch ? patch.universeId : view.universeId,
              })
            }
            onOpenSeriesFranchise={(franchiseId, subseriesId) => {
              pushSeriesRoute({
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: "about",
              });
            }}
            onOpenMoviesFranchise={(franchiseId, filmId) => {
              pushMoviesRoute({
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "movies",
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
              });
            }}
            onOpenBooksFranchise={(franchiseId, bookId) => {
              pushBooksRoute({
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "books",
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
              });
            }}
            onOpenMusicRelease={(bandId, releaseId, ctx) => {
              saveReleaseReferrer({
                bandId,
                section: "audio",
                source: "games",
                franchiseId: ctx?.franchiseId ?? view.franchiseId,
                subseriesId: ctx?.subseriesId ?? view.gameId,
                fromTab: ctx?.fromTab,
                catalogLetter: ctx?.catalogLetter,
                franchiseName: ctx?.franchiseName,
                franchiseIconUrl: ctx?.franchiseIconUrl,
              });
              pushArtistRoute({
                bandId,
                section: "audio",
                overviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "audio",
                artistOverviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
            }}
            onOpenArtist={(bandId, artistSection = "overview") => {
              pushArtistRoute({
                bandId,
                section: artistSection,
                overviewTab: "about",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection,
                artistOverviewTab: "about",
              });
            }}
            onOpenUniverse={(id, from, name) =>
              openUniversePage(id, "games", from || "home", name)
            }
            onBackToPhotos={() => {
              pushPhotosRootRoute();
              setView({ kind: "photos" });
            }}
          />
        )}

        {showApp && view.kind === "photos" && (
          <PhotosModule
            key={`photos-${profile.user_id}-${view.tab || "home"}`}
            mediaOptions={MEDIA_OPTIONS}
            busy={busy}
            syncTick={syncTick}
            initialTab={view.tab || "home"}
            onImport={handleImport}
            onSync={handleSync}
            onSelectMedia={selectMedia}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
            onOpenArtist={(bandId) => {
              pushArtistRoute({
                bandId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "overview",
                artistOverviewTab: "about",
              });
            }}
            onOpenMovies={(franchiseId, filmId) => {
              pushMoviesRoute({
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "movies",
                franchiseId,
                filmId,
                section: "overview",
                overviewTab: "about",
              });
            }}
            onOpenSeries={(franchiseId, subseriesId) => {
              pushSeriesRoute({
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "series",
                franchiseId,
                subseriesId,
                section: "overview",
                overviewTab: "about",
              });
            }}
            onOpenBooks={(franchiseId, bookId) => {
              pushBooksRoute({
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "books",
                franchiseId,
                bookId,
                section: "overview",
                overviewTab: "about",
              });
            }}
            onOpenGames={(franchiseId, gameId) => {
              pushGamesRoute({
                franchiseId,
                gameId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "games",
                franchiseId,
                gameId,
                section: "overview",
                overviewTab: "about",
              });
            }}
          />
        )}

        {showApp && view.kind === "files" && (
          <FilesModule
            key={`files-${profile.user_id}`}
            mediaOptions={MEDIA_OPTIONS}
            tabId={view.tabId}
            busy={busy}
            onSelectMedia={selectMedia}
            onImport={handleImport}
            onSync={handleSync}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
          />
        )}

        {showApp && view.kind === "hobbies" && (
          <HobbiesModule
            key={`hobbies-${profile.user_id}`}
            mediaOptions={MEDIA_OPTIONS}
            collectionId={view.collectionId}
            hubTab={view.collectionId != null ? undefined : view.tab || "home"}
            busy={busy}
            cardOrientation={cardOrientation}
            onSetOrientation={setOrientation}
            onSelectMedia={selectMedia}
            onOpenMusicCollection={() => {
              clearMediaTheme(profile?.user_id);
              pushMusicCollectionRoute();
              setView({ kind: "music", tab: "collection" });
            }}
            onOpenArtist={(bandId) => {
              pushArtistRoute({
                bandId,
                section: "overview",
                overviewTab: "about",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "overview",
                artistOverviewTab: "about",
              });
            }}
            onOpenMusicRelease={(bandId, releaseId) => {
              pushArtistRoute({
                bandId,
                section: "audio",
                overviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
              setView({
                kind: "music",
                tab: "artists",
                bandId,
                artistSection: "audio",
                artistOverviewTab: "about",
                releaseId,
                releaseTab: "overview",
              });
            }}
            onOpenSourceLeaf={(src) => {
              clearMediaTheme(profile?.user_id);
              const mod = (src.module || "").toLowerCase();
              if (mod === "series") {
                pushSeriesRoute({
                  franchiseId: src.franchiseId,
                  subseriesId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                setView({
                  kind: "series",
                  franchiseId: src.franchiseId,
                  subseriesId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              if (mod === "movies") {
                pushMoviesRoute({
                  franchiseId: src.franchiseId,
                  filmId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                setView({
                  kind: "movies",
                  franchiseId: src.franchiseId,
                  filmId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              if (mod === "books") {
                pushBooksRoute({
                  franchiseId: src.franchiseId,
                  bookId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                setView({
                  kind: "books",
                  franchiseId: src.franchiseId,
                  bookId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                return;
              }
              if (mod === "games") {
                pushGamesRoute({
                  franchiseId: src.franchiseId,
                  gameId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
                setView({
                  kind: "games",
                  franchiseId: src.franchiseId,
                  gameId: src.leafId || undefined,
                  section: "overview",
                  overviewTab: "about",
                });
              }
            }}
            onOpenLinkedTarget={(module, tab) => {
              clearMediaTheme(profile?.user_id);
              const mod = (module || "").toLowerCase();
              const tabId = (tab || "").trim();
              if (mod === "music") {
                if (tabId === "collection" || tabId === "merch") {
                  pushMusicCollectionRoute();
                } else if (tabId === "playlists") {
                  pushPlaylistsGridRoute();
                } else {
                  pushMusicRootRoute();
                }
                setView({
                  kind: "music",
                  tab:
                    tabId === "merch"
                      ? "merch"
                      : tabId === "collection"
                        ? "collection"
                        : tabId === "playlists"
                          ? "playlists"
                          : ((tabId as import("./types").MusicTab) || "home"),
                });
                return;
              }
              if (mod === "series") {
                if (tabId === "physical" || tabId === "collections") {
                  setPendingCollectionsTab("series");
                }
                pushSeriesCatalogRoute();
                setView({ kind: "series" });
                return;
              }
              if (mod === "movies") {
                if (tabId === "physical" || tabId === "collections") {
                  setPendingCollectionsTab("movies");
                }
                pushMoviesCatalogRoute();
                setView({ kind: "movies" });
                return;
              }
              if (mod === "books") {
                if (tabId === "physical" || tabId === "collections") {
                  setPendingCollectionsTab("books");
                }
                pushBooksCatalogRoute();
                setView({ kind: "books" });
                return;
              }
              if (mod === "games") {
                if (tabId === "physical" || tabId === "collections") {
                  setPendingCollectionsTab("games");
                }
                pushGamesCatalogRoute();
                setView({ kind: "games" });
                return;
              }
              if (mod === "photos") {
                pushPhotosRootRoute();
                setView({
                  kind: "photos",
                  tab:
                    tabId === "exclusive"
                      ? "exclusive"
                      : tabId === "gallery"
                        ? "gallery"
                        : "home",
                });
                return;
              }
              if (mod === "files") {
                if (tabId) {
                  pushFilesTabRoute(tabId);
                  setView({ kind: "files", tabId });
                } else {
                  pushFilesRootRoute();
                  setView({ kind: "files" });
                }
              }
            }}
            onImport={handleImport}
            onSync={handleSync}
            {...adminSetupMenuProps}
            isAdmin={isAdmin}
            onSwitchProfile={handleSwitchProfile}
            onEditProfile={
              profile && !isPrimaryAdmin ? () => setEditProfileOpen(true) : undefined
            }
          />
        )}

      </main>

      {appReady ? (
        <>
        <VisualizerOverlay />
        <ScreensaverOverlay
          open={screensaverOpen}
          context={screensaverCtx}
          onDismiss={dismissScreensaver}
        />
        <GlobalMusicBar
          onOpenArtist={(bandId, name) => {
            pushArtistRoute({
              bandId,
              artistName: name || undefined,
              section: "overview",
              overviewTab: "about",
            });
            setView({
              kind: "music",
              tab: "artists",
              bandId,
              artistSection: "overview",
              artistOverviewTab: "about",
            });
          }}
          onOpenRelease={(bandId, releaseId, meta) => {
            const releaseTab = meta?.tab === "tracklist" ? "tracklist" : "overview";
            const alreadyOnRelease =
              view.kind === "music" &&
              view.bandId === bandId &&
              view.releaseId === releaseId;
            // Don't overwrite a real entry referrer when jumping tabs on the
            // same release (lyrics/versions from the global bar).
            if (!alreadyOnRelease) {
              const moduleSource =
                view.kind === "series" ||
                view.kind === "movies" ||
                view.kind === "books" ||
                view.kind === "games" ||
                view.kind === "hobbies"
                  ? view.kind
                  : "home";
              saveReleaseReferrer({
                bandId,
                section: "audio",
                source: moduleSource,
                fromTab: "home",
                artistName: meta?.artistName ?? undefined,
                hobbyCollectionId:
                  view.kind === "hobbies" &&
                  typeof (view as { collectionId?: number }).collectionId ===
                    "number"
                    ? (view as { collectionId?: number }).collectionId
                    : undefined,
              });
            }
            pushArtistRoute({
              bandId,
              artistName: meta?.artistName || undefined,
              section: "audio",
              overviewTab: "about",
              releaseId,
              releaseTitle: meta?.title || undefined,
              releaseTab,
            });
            setView({
              kind: "music",
              tab: "artists",
              bandId,
              artistSection: "audio",
              artistOverviewTab: "about",
              releaseId,
              releaseTab,
            });
          }}
        />
        </>
      ) : null}

      <LocalVideoPlayerHost />

    </div>
    </PlayVideosProvider>
    </AdminSetupProvider>
    </MediaSwitchProvider>

  );

}

