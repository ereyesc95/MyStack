import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useAdminSetup } from "../adminSetupContext";
import {
  setAppMenuOpen,
  subscribeCloseAppMenu,
} from "../appMenuChrome";
import { getStoredProfile } from "../auth";
import { usePlayVideosPreference } from "../playVideosPreference";
import { usePhoneLayout } from "../usePhoneLayout";
import { useMenuPresence } from "../useMenuPresence";
import {
  getGlobalMusicSnapshot,
  globalMusicTogglePinned,
  subscribeGlobalMusic,
} from "../globalMusicPlayer";
import {
  applySavedArtistTheme,
  beginArtistPageSession,
  pinArtistPageTheme,
  notifyUserThemePickDuringPlayback,
  notifyUserThemePickWhilePaused,
  isPlaybackSessionActive,
  isPlaybackPlaying,
  getMenuActiveTheme,
  isMediaPageThemeSessionActive,
} from "../mediaTheme";
import ThemeColorPicker from "./ThemeColorPicker";
import {
  THEMES,
  applyTheme,
  getCustomColors,
  persistThemeChoice,
  saveCustomColors,
  setHomeAdaptivePref,
  type CustomThemeColors,
  type ThemeId,
} from "../themes";
import {
  IconAbout,
  IconAddArtist,
  IconAddLink,
  IconManageArtists,
  IconCamera,
  IconCards,
  IconCardIcons,
  IconCheck,
  IconSquare,
  IconEditProfile,
  IconEditRelease,
  IconFileTags,
  IconFolder,
  IconLineup,
  IconLinks,
  IconLyrics,
  IconMetadata,
  IconDownload,
  IconPencil,
  IconPlus,
  IconSettings,
  IconExit,
  IconSync,
  IconTheme,
  IconTrackData,
  IconTrash,
  IconUniverse,
  IconVideo,
  IconCollection,
  IconCollectionAdded,
  IconImport,
  IconMediaFiles,
  IconMediaGames,
  IconMediaMusic,
  IconUpload,
} from "./MenuIcons";

type Props = {
  onImport?: () => void;
  onSync: () => void;
  onChooseSource?: () => void;
  /** Hub admin: rewrite Media/{Music…Photos} desktop.ini + folder.ico. */
  onRegenerateModuleIcons?: () => void;
  /** Games admin: write missing desktop.ini + folder.ico on Games/{Platform}. */
  onLocalPlatformIcons?: () => void;
  onManageArtists?: () => void;
  showManageArtists?: boolean;
  onManageCatalog?: () => void;
  manageCatalogLabel?: string;
  /** Files module: Upload / Select files / Manage files under My files. */
  showManageFiles?: boolean;
  manageFilesLabel?: string;
  onFilesUpload?: () => void;
  onFilesSelectToggle?: () => void;
  filesSelectActive?: boolean;
  onFilesSelectAll?: () => void;
  filesSelectAllLabel?: string;
  onManageFiles?: () => void;
  /** Games admin: organize loose ROMs at a platform root. */
  onOrganizeLooseRoms?: () => void;
  onAddPlaylist?: () => void;
  showAddPlaylist?: boolean;
  showManageCollection?: boolean;
  /** Override submenu title (default: My collection). */
  manageCollectionLabel?: string;
  collectionClearMode?: boolean;
  onCollectionAddManual?: () => void;
  collectionAddLabel?: string;
  /** HobbyStack home: create a named custom collection. */
  onNewHobbyCollection?: () => void;
  newHobbyCollectionLabel?: string;
  /** HobbyStack: edit columns / name for the open collection. */
  onEditHobbyCollection?: () => void;
  editHobbyCollectionLabel?: string;
  onCollectionImport?: () => void;
  onCollectionExport?: () => void;
  onCollectionTemplate?: () => void;
  /** Hobbies: toggle multi-select / bulk delete column. */
  onCollectionDeleteItems?: () => void;
  collectionDeleteItemsActive?: boolean;
  onCollectionDelete?: () => void;
  /** When set, show a Private toggle in My collection (admin + NSFW unlock). */
  collectionPrivate?: boolean | null;
  collectionPrivateBusy?: boolean;
  onCollectionPrivateChange?: (next: boolean) => void;
  onCollectionClear?: () => void;
  onCollectionCancelClear?: () => void;
  showEditPlaylist?: boolean;
  editPlaylistActive?: boolean;
  onEditPlaylistToggle?: () => void;
  /** Override label (e.g. Wrapped playlists → "Edit cover"). */
  editPlaylistLabel?: string;
  showDeletePlaylist?: boolean;
  onDeletePlaylist?: () => void;
  showReimportCsv?: boolean;
  onReimportCsv?: () => void;
  isAdmin?: boolean;
  userId?: number;
  /** Admin NSFW session — themes are stored separately from the locked Admin login. */
  nsfwUnlocked?: boolean;
  /** Active profile display name for the close-profile menu item. */
  profileName?: string | null;
  onSwitchProfile?: () => void;
  onEditProfile?: () => void;
  /** Admin Setup: create ``Media`` + module roots under a parent folder. */
  onCreateLibrary?: () => void;
  /** Admin Setup: manage third-party API keys. */
  onApiCredentials?: () => void;
  /** Admin Setup: profiles, passwords, and app URLs. */
  onAdminAppSettings?: () => void;
  onRefreshMetadata?: () => void;
  /** Label for onRefreshMetadata (default: Metadata). Artist page uses "Artist". */
  refreshMetadataLabel?: string;
  /**
   * Additive provider folder pull (Series seasons from TMDb, artist releases
   * from MusicBrainz). Distinct from Sync folders (local structure/rescan).
   * Menu label defaults to "Pull missing" with a download icon. Admin only.
   */
  onUpdateProviderFolders?: () => void;
  updateProviderFoldersLabel?: string;
  onFetchLyrics?: () => void;
  onSetLyrics?: () => void;
  onFetchVideos?: () => void;
  onSetVideo?: () => void;
  onWriteFileTags?: () => void;
  onRefreshTracklist?: () => void;
  menuVariant?: "artist" | "release" | "media-item";
  /** Override label for Update movie/series under Edit Data (leaf pages). */
  editDataLabel?: string;
  /**
   * Leaf movie/subseries menu: Refresh data + Edit Data parents
   * (instead of flat edit / cast / refresh-local buttons).
   */
  editDataFlat?: boolean;
  /** @deprecated Duplicate of Local files under Refresh data — ignored. */
  refreshLocalFlat?: boolean;
  onAddToUniverse?: () => void;
  /** Label for onAddToUniverse (default: Add to Universe). */
  addToUniverseLabel?: string;
  /** Admin: delete an empty universe (Edit data). */
  onDeleteUniverse?: () => void;
  onRescanLibrary?: () => void;
  /** Admin: generate Explorer folder.ico from covers/assets. */
  onGenerateFolderIcons?: () => void;
  /** Admin: write/sync desktop.ini under this artist/franchise. */
  onEnsureDesktopIni?: () => void;
  onRefreshLineup?: () => void;
  onRefreshPhotos?: () => void;
  onRefreshLinks?: () => void;
  onEditAbout?: () => void;
  onRemoveArtist?: () => void;
  onAddMember?: () => void;
  addMemberLabel?: string;
  onAddLink?: () => void;
  onAddSimilar?: () => void;
  addSimilarLabel?: string;
  /** Leaf admin: Set episodes / Set links / Set volumes (remote URL media). */
  onSetRemoteMedia?: () => void;
  setRemoteMediaLabel?: string;
  /** Leaf admin: pick Music release folder(s) and create Audio/.lnk shortcuts. */
  onAddAudio?: () => void;
  /** Artist Audio admin: pick external release folder(s) → .lnk in current category. */
  onAddExternalRelease?: () => void;
  /** Per-profile physical ownership (Books/Movies/Series/Games leaves). */
  onToggleOwned?: () => void;
  ownedActive?: boolean;
  onToggleSigned?: () => void;
  signedActive?: boolean;
  /**
   * Leaf Audio embed: Track data + Edit Release (between Edit data and Theme).
   * Handlers come from the embedded ReleasePage.
   */
  embeddedReleaseMenu?: {
    onEditAbout: () => void;
    onAddMember?: () => void;
    onRefreshMetadata?: () => void;
    onFetchLyrics?: () => void;
    onSetLyrics?: () => void;
    onFetchVideos?: () => void;
    onSetVideo?: () => void;
    onWriteFileTags?: () => void;
    onRefreshTracklist?: () => void;
    refreshIncludeBio?: boolean;
    onRefreshIncludeBioChange?: (v: boolean) => void;
  } | null;
  onRefreshRelatedSimilar?: () => void;
  onRefreshRelatedParticipations?: () => void;
  refreshIncludeBio?: boolean;
  onRefreshIncludeBioChange?: (v: boolean) => void;
  refreshIncludeLabel?: string;
  /**
   * Show "Adaptive" in the theme menu (image-sampled colors).
   * Defaults on for module homes and hub; leaf pages also pass true.
   * Pass false only to hide it.
   */
  adaptiveThemeActive?: boolean;
  /** @deprecated Use adaptiveThemeActive */
  artistThemeActive?: boolean;
  /** Extra controls rendered at the top of the dropdown (e.g. mobile chrome). */
  menuChrome?: ReactNode;
  /** Tour show page: resync folder / bill artists. */
  showManageEvent?: boolean;
  onSyncTourShow?: () => void;
  onSyncTourShowArtists?: () => void;
  onRefreshTourSetlist?: () => void;
};

const CUSTOM_FIELDS: { key: keyof CustomThemeColors; label: string }[] = [
  { key: "bg", label: "Background" },
  { key: "bgElevated", label: "Panels" },
  { key: "bgHover", label: "Hover" },
  { key: "border", label: "Border" },
  { key: "text", label: "Text" },
  { key: "textMuted", label: "Muted text" },
  { key: "accent", label: "Accent" },
];

export default function AppMenu({
  onSync,
  onChooseSource,
  onRegenerateModuleIcons,
  onLocalPlatformIcons,
  onManageArtists,
  showManageArtists,
  onManageCatalog,
  manageCatalogLabel = "Manage Catalog",
  showManageFiles = false,
  manageFilesLabel = "My files",
  onFilesUpload,
  onFilesSelectToggle,
  filesSelectActive = false,
  onFilesSelectAll,
  filesSelectAllLabel = "Select all",
  onManageFiles,
  onOrganizeLooseRoms,
  onAddPlaylist,
  showAddPlaylist,
  showManageCollection,
  manageCollectionLabel = "My collection",
  collectionClearMode = false,
  onCollectionAddManual,
  collectionAddLabel = "Add manually",
  onNewHobbyCollection,
  newHobbyCollectionLabel = "New collection",
  onEditHobbyCollection,
  editHobbyCollectionLabel = "Edit",
  onCollectionImport,
  onCollectionExport,
  onCollectionTemplate,
  onCollectionDeleteItems,
  collectionDeleteItemsActive = false,
  onCollectionDelete,
  collectionPrivate = null,
  collectionPrivateBusy = false,
  onCollectionPrivateChange,
  onCollectionClear,
  onCollectionCancelClear,
  showEditPlaylist,
  editPlaylistActive,
  onEditPlaylistToggle,
  editPlaylistLabel = "Edit playlist",
  showDeletePlaylist,
  onDeletePlaylist,
  showReimportCsv,
  onReimportCsv,
  isAdmin = false,
  userId,
  nsfwUnlocked = false,
  profileName = null,
  onSwitchProfile,
  onEditProfile,
  onCreateLibrary: onCreateLibraryProp,
  onApiCredentials: onApiCredentialsProp,
  onAdminAppSettings: onAdminAppSettingsProp,
  onRefreshMetadata,
  refreshMetadataLabel = "Metadata",
  onUpdateProviderFolders,
  updateProviderFoldersLabel = "Pull missing",
  onFetchLyrics,
  onSetLyrics,
  onFetchVideos,
  onSetVideo,
  onWriteFileTags,
  onRefreshTracklist,
  menuVariant = "artist",
  editDataLabel,
  editDataFlat = false,
  refreshLocalFlat: _refreshLocalFlat = false,
  onAddToUniverse,
  addToUniverseLabel = "Add to Universe",
  onDeleteUniverse,
  onRescanLibrary,
  onGenerateFolderIcons,
  onEnsureDesktopIni,
  onRefreshLineup,
  onRefreshPhotos,
  onRefreshLinks,
  onEditAbout,
  onRemoveArtist,
  onAddMember,
  addMemberLabel = "Update cast",
  onAddLink,
  onAddSimilar,
  addSimilarLabel = "Add similar artist",
  onSetRemoteMedia,
  setRemoteMediaLabel = "Set links",
  onAddAudio,
  onAddExternalRelease,
  onToggleOwned,
  ownedActive = false,
  onToggleSigned,
  signedActive = false,
  embeddedReleaseMenu = null,
  onRefreshRelatedSimilar,
  onRefreshRelatedParticipations,
  refreshIncludeBio = false,
  onRefreshIncludeBioChange,
  refreshIncludeLabel = "+ bio",
  adaptiveThemeActive,
  artistThemeActive,
  menuChrome,
  showManageEvent,
  onSyncTourShow,
  onSyncTourShowArtists,
  onRefreshTourSetlist,
}: Props) {
  void _refreshLocalFlat;
  const adminSetup = useAdminSetup();
  const onCreateLibrary =
    onCreateLibraryProp ?? adminSetup.onCreateLibrary;
  const onApiCredentials =
    onApiCredentialsProp ?? adminSetup.onApiCredentials;
  const onAdminAppSettings =
    onAdminAppSettingsProp ?? adminSetup.onAdminAppSettings;
  const playVideos = usePlayVideosPreference();
  const isPhone = usePhoneLayout();
  const musicSnap = useSyncExternalStore(
    subscribeGlobalMusic,
    getGlobalMusicSnapshot,
    getGlobalMusicSnapshot
  );
  const showPlayerToggle = isPhone && musicSnap.hasTrack;
  // Floating icon removed on phone — toggle lives inside the hamburger menu.
  // Default on (homes + hub). Only hide when a caller explicitly passes false.
  // Do not default artistThemeActive to false — that made `?? true` unreachable.
  const showAdaptiveTheme =
    adaptiveThemeActive != null
      ? adaptiveThemeActive
      : artistThemeActive != null
        ? artistThemeActive
        : true;
  const switchProfileLabel = (() => {
    const name =
      (profileName ?? getStoredProfile()?.username ?? "").trim() || null;
    return name ? `Close ${name}` : "Close";
  })();
  const [open, setOpen] = useState(false);
  const { present: menuPresent, visible: menuVisible } = useMenuPresence(open);
  useEffect(() => {
    setAppMenuOpen(open);
    return () => {
      if (open) setAppMenuOpen(false);
    };
  }, [open]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [artistDataOpen, setArtistDataOpen] = useState(false);
  const [editDataOpen, setEditDataOpen] = useState(false);
  const [trackDataOpen, setTrackDataOpen] = useState(false);
  const [embeddedEditReleaseOpen, setEmbeddedEditReleaseOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [manageCollectionOpen, setManageCollectionOpen] = useState(false);
  const [manageFilesOpen, setManageFilesOpen] = useState(false);
  const [manageEventOpen, setManageEventOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);

  function collapseAllSubmenus() {
    setSettingsOpen(false);
    setArtistDataOpen(false);
    setEditDataOpen(false);
    setTrackDataOpen(false);
    setEmbeddedEditReleaseOpen(false);
    setThemeOpen(false);
    setCustomOpen(false);
    setManageCollectionOpen(false);
    setManageFilesOpen(false);
    setManageEventOpen(false);
  }

  function closeMenu() {
    setOpen(false);
    collapseAllSubmenus();
  }

  useEffect(() => subscribeCloseAppMenu(closeMenu), []);
  useEffect(() => {
    if (collectionClearMode) setManageCollectionOpen(true);
  }, [collectionClearMode]);
  useEffect(() => {
    if (filesSelectActive) setManageFilesOpen(true);
  }, [filesSelectActive]);
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() =>
    getMenuActiveTheme(userId)
  );
  const [custom, setCustom] = useState<CustomThemeColors>(() =>
    getCustomColors(userId)
  );
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCustom(getCustomColors(userId));
    setActiveTheme(getMenuActiveTheme(userId));
  }, [userId, nsfwUnlocked]);

  useEffect(() => {
    const sync = () => setActiveTheme(getMenuActiveTheme(userId));
    window.addEventListener("theme-changed", sync);
    window.addEventListener("artist-theme-updated", sync);
    window.addEventListener("playback-cover-applied", sync);
    return () => {
      window.removeEventListener("theme-changed", sync);
      window.removeEventListener("artist-theme-updated", sync);
      window.removeEventListener("playback-cover-applied", sync);
    };
  }, [userId, nsfwUnlocked]);

  useEffect(() => {
    function close(e: MouseEvent) {
      const t = e.target as Node | null;
      if (!t) return;
      // Portaled theme color popover lives on document.body.
      if (
        t instanceof Element &&
        t.closest(".theme-color-picker__pop")
      ) {
        return;
      }
      if (ref.current && !ref.current.contains(t)) {
        closeMenu();
      }
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function pickTheme(id: ThemeId) {
    // Only pin Adaptive off when the user picks a fixed theme on a media page.
    if (isMediaPageThemeSessionActive()) {
      pinArtistPageTheme(id);
    }
    if (isPlaybackSessionActive() && isPlaybackPlaying()) {
      if (notifyUserThemePickDuringPlayback(id, userId)) {
        setActiveTheme(id);
        if (id === "custom") setCustomOpen((open) => !open);
        return;
      }
    }
    if (isPlaybackSessionActive() && !isPlaybackPlaying()) {
      notifyUserThemePickWhilePaused(id, userId);
    }
    if (id === "custom") {
      // Second click on Custom collapses the color pickers; first selects + expands.
      if (activeTheme === "custom" && customOpen) {
        setCustomOpen(false);
        return;
      }
      setCustomOpen(true);
      setHomeAdaptivePref(false, userId);
      persistThemeChoice("custom", userId);
      applyTheme("custom", userId);
      setActiveTheme("custom");
      return;
    }
    if (id === "artist") {
      setCustomOpen(false);
      setHomeAdaptivePref(true, userId);
      // Module homes / hub: start the same Adaptive session leaf pages use so
      // sampling + menu checkmark stay consistent. Leaf pages already active.
      if (isMediaPageThemeSessionActive()) {
        pinArtistPageTheme("artist");
      } else {
        beginArtistPageSession(userId);
      }
      persistThemeChoice("artist", userId);
      applySavedArtistTheme(userId);
      document.documentElement.setAttribute("data-theme", "artist");
      setActiveTheme("artist");
      window.dispatchEvent(new CustomEvent("theme-changed"));
      window.dispatchEvent(new CustomEvent("adaptive-theme-requested"));
      return;
    }
    setCustomOpen(false);
    setHomeAdaptivePref(false, userId);
    persistThemeChoice(id, userId);
    applyTheme(id, userId);
    setActiveTheme(id);
  }

  function updateCustom(key: keyof CustomThemeColors, value: string) {
    const next = { ...custom, [key]: value };
    setCustom(next);
    saveCustomColors(next, userId);
    setHomeAdaptivePref(false, userId);
    if (isPlaybackSessionActive() && isPlaybackPlaying()) {
      notifyUserThemePickDuringPlayback("custom", userId);
      setActiveTheme("custom");
      return;
    }
    applyTheme("custom", userId);
    persistThemeChoice("custom", userId);
    setActiveTheme("custom");
  }

  function toggleTrackData() {
    setTrackDataOpen((o) => {
      const next = !o;
      if (next) {
        setArtistDataOpen(false);
        setEditDataOpen(false);
        setEmbeddedEditReleaseOpen(false);
        setThemeOpen(false);
        setCustomOpen(false);
        setSettingsOpen(false);
      }
      return next;
    });
  }

  function toggleArtistData() {
    setArtistDataOpen((o) => {
      const next = !o;
      if (next) {
        setEditDataOpen(false);
        setTrackDataOpen(false);
        setEmbeddedEditReleaseOpen(false);
        setThemeOpen(false);
        setCustomOpen(false);
        setSettingsOpen(false);
      }
      return next;
    });
  }

  function toggleEditData() {
    setEditDataOpen((o) => {
      const next = !o;
      if (next) {
        setArtistDataOpen(false);
        setTrackDataOpen(false);
        setEmbeddedEditReleaseOpen(false);
        setThemeOpen(false);
        setCustomOpen(false);
        setSettingsOpen(false);
      }
      return next;
    });
  }

  function toggleTheme() {
    setThemeOpen((o) => {
      const next = !o;
      if (next) {
        setArtistDataOpen(false);
        setEditDataOpen(false);
        setTrackDataOpen(false);
        setEmbeddedEditReleaseOpen(false);
        setSettingsOpen(false);
      } else {
        setCustomOpen(false);
      }
      return next;
    });
  }

  function toggleSettings() {
    setSettingsOpen((o) => {
      const next = !o;
      if (next) {
        setArtistDataOpen(false);
        setEditDataOpen(false);
        setTrackDataOpen(false);
        setEmbeddedEditReleaseOpen(false);
        setThemeOpen(false);
        setCustomOpen(false);
      }
      return next;
    });
  }

  const showTrackDataMenu =
    menuVariant === "release" &&
    (onRefreshTracklist ||
      (isAdmin &&
        (onFetchLyrics ||
          onSetLyrics ||
          onFetchVideos ||
          onSetVideo ||
          onWriteFileTags)));

  const showRefreshData =
    menuVariant !== "media-item" &&
    ((!editDataFlat && onEditAbout) ||
      (menuVariant === "release" && !editDataFlat && onAddMember) ||
      onRefreshMetadata ||
      onUpdateProviderFolders ||
      onRescanLibrary ||
      onRefreshLineup ||
      onRefreshPhotos ||
      onRefreshLinks ||
      onRefreshRelatedSimilar ||
      onRefreshRelatedParticipations ||
      onRefreshIncludeBioChange);
  /* editDataFlat + onEditAbout lives under Edit Data, not Refresh data. */
  const MetadataActionIcon =
    refreshMetadataLabel.trim().toLowerCase() === "artist"
      ? IconMetadata
      : IconDownload;

  const showEditDataGroup =
    editDataFlat &&
    isAdmin &&
    (onAddToUniverse ||
      onDeleteUniverse ||
      onEditAbout ||
      onAddAudio ||
      onAddExternalRelease ||
      onRemoveArtist ||
      onAddMember ||
      onAddLink ||
      onAddSimilar ||
      onSetRemoteMedia);

  const refreshMenuLabel = editDataFlat
    ? "Refresh data"
    : menuVariant === "release"
      ? editDataLabel || "Edit Release"
      : "Refresh data";
  const RefreshMenuIcon =
    editDataFlat || menuVariant !== "release" ? IconMetadata : IconEditRelease;
  const aboutLabel = menuVariant === "release" ? "About" : "Edit about";
  const AboutIcon = menuVariant === "release" ? IconAbout : IconEditProfile;
  const updateLeafLabel = editDataLabel || "Update series";

  const refreshDataBlock =
    isAdmin && showRefreshData ? (
      <>
        <button
          type="button"
          className="menu-item-with-sub"
          onClick={toggleArtistData}
        >
          <RefreshMenuIcon className="menu-item-icon" />
          {refreshMenuLabel}
          <span className="menu-chevron">
            {artistDataOpen ? "▴" : "▾"}
          </span>
        </button>
        {artistDataOpen && (
          <div className="app-menu-submenu">
            {onEditAbout && !editDataFlat && (
              <button
                type="button"
                onClick={() => {
                  onEditAbout();
                  setOpen(false);
                }}
              >
                <AboutIcon className="menu-item-icon" />
                {aboutLabel}
              </button>
            )}
            {menuVariant === "release" &&
              isAdmin &&
              onAddMember &&
              !editDataFlat && (
                <button
                  type="button"
                  onClick={() => {
                    onAddMember();
                    setOpen(false);
                  }}
                >
                  <IconLineup className="menu-item-icon" />
                  Staff
                </button>
              )}
            {onRefreshMetadata ? (
              <div className="app-menu-meta-row">
                <button
                  type="button"
                  onClick={() => {
                    onRefreshMetadata();
                    setOpen(false);
                  }}
                >
                  <MetadataActionIcon className="menu-item-icon" />
                  {refreshMetadataLabel}
                </button>
                {onRefreshIncludeBioChange ? (
                  <label className="app-menu-checkbox app-menu-checkbox--inline">
                    <input
                      type="checkbox"
                      checked={refreshIncludeBio}
                      onChange={(e) =>
                        onRefreshIncludeBioChange(e.target.checked)
                      }
                    />
                    {refreshIncludeLabel}
                  </label>
                ) : null}
              </div>
            ) : onRefreshIncludeBioChange ? (
              <label className="app-menu-checkbox app-menu-checkbox--sub">
                <input
                  type="checkbox"
                  checked={refreshIncludeBio}
                  onChange={(e) =>
                    onRefreshIncludeBioChange(e.target.checked)
                  }
                />
                {refreshIncludeLabel}
              </label>
            ) : null}
            {isAdmin && onUpdateProviderFolders && (
              <button
                type="button"
                onClick={() => {
                  onUpdateProviderFolders();
                  setOpen(false);
                }}
              >
                <IconDownload className="menu-item-icon" />
                {updateProviderFoldersLabel}
              </button>
            )}
            {onRescanLibrary && (
              <button
                type="button"
                onClick={() => {
                  onRescanLibrary();
                  setOpen(false);
                }}
              >
                <IconSync className="menu-item-icon" />
                Sync folders
              </button>
            )}
            {onRefreshLineup && (
              <button
                type="button"
                onClick={() => {
                  onRefreshLineup();
                  setOpen(false);
                }}
              >
                <IconLineup className="menu-item-icon" />
                Lineup
              </button>
            )}
            {onRefreshPhotos && (
              <button
                type="button"
                onClick={() => {
                  onRefreshPhotos();
                  setOpen(false);
                }}
              >
                <IconCamera className="menu-item-icon" />
                Photos
              </button>
            )}
            {onRefreshLinks && (
              <button
                type="button"
                onClick={() => {
                  onRefreshLinks();
                  setOpen(false);
                }}
              >
                <IconLinks className="menu-item-icon" />
                Links
              </button>
            )}
            {onRefreshRelatedSimilar && (
              <button
                type="button"
                onClick={() => {
                  onRefreshRelatedSimilar();
                  setOpen(false);
                }}
              >
                <IconCards className="menu-item-icon" />
                Similar
              </button>
            )}
            {onRefreshRelatedParticipations && (
              <button
                type="button"
                onClick={() => {
                  onRefreshRelatedParticipations();
                  setOpen(false);
                }}
              >
                <IconLineup className="menu-item-icon" />
                Participations
              </button>
            )}
          </div>
        )}
      </>
    ) : null;

  const editDataBlock = showEditDataGroup ? (
    <>
      <button
        type="button"
        className="menu-item-with-sub"
        onClick={toggleEditData}
      >
        <IconEditRelease className="menu-item-icon" />
        Edit data
        <span className="menu-chevron">{editDataOpen ? "▴" : "▾"}</span>
      </button>
      {editDataOpen && (
        <div className="app-menu-submenu">
          {onAddToUniverse && (
            <button
              type="button"
              onClick={() => {
                onAddToUniverse();
                setOpen(false);
              }}
            >
              <IconUniverse className="menu-item-icon" />
              {addToUniverseLabel}
            </button>
          )}
          {onDeleteUniverse && (
            <button
              type="button"
              onClick={() => {
                onDeleteUniverse();
                setOpen(false);
              }}
            >
              <IconTrash className="menu-item-icon" />
              Delete universe
            </button>
          )}
          {onEditAbout && (
            <button
              type="button"
              onClick={() => {
                onEditAbout();
                setOpen(false);
              }}
            >
              <IconEditProfile className="menu-item-icon" />
              {updateLeafLabel}
            </button>
          )}
          {onAddAudio && (
            <button
              type="button"
              onClick={() => {
                onAddAudio();
                setOpen(false);
              }}
            >
              <IconMediaMusic className="menu-item-icon" />
              Add audio
            </button>
          )}
          {onAddExternalRelease && (
            <button
              type="button"
              onClick={() => {
                onAddExternalRelease();
                setOpen(false);
              }}
            >
              <IconMediaMusic className="menu-item-icon" />
              Add external release
            </button>
          )}
          {onRemoveArtist && (
            <button
              type="button"
              onClick={() => {
                onRemoveArtist();
                setOpen(false);
              }}
            >
              <IconTrash className="menu-item-icon" />
              Remove artist
            </button>
          )}
          {onAddMember && (
            <button
              type="button"
              onClick={() => {
                onAddMember();
                setOpen(false);
              }}
            >
              <IconAddArtist className="menu-item-icon" />
              {addMemberLabel}
            </button>
          )}
          {onAddLink && (
            <button
              type="button"
              onClick={() => {
                onAddLink();
                setOpen(false);
              }}
            >
              <IconAddLink className="menu-item-icon" />
              Add link
            </button>
          )}
          {onAddSimilar && (
            <button
              type="button"
              onClick={() => {
                onAddSimilar();
                setOpen(false);
              }}
            >
              <IconAddArtist className="menu-item-icon" />
              {addSimilarLabel}
            </button>
          )}
          {onSetRemoteMedia && (
            <button
              type="button"
              onClick={() => {
                onSetRemoteMedia();
                setOpen(false);
              }}
            >
              <IconVideo className="menu-item-icon" />
              {setRemoteMediaLabel}
            </button>
          )}
        </div>
      )}
    </>
  ) : null;

  return (
    <div className="app-menu" ref={ref}>
      <button
        type="button"
        className="app-menu-trigger"
        aria-label="Menu"
        onClick={() => {
          setOpen((o) => {
            if (o) collapseAllSubmenus();
            return !o;
          });
        }}
      >
        <span />
        <span />
        <span />
      </button>
      {menuPresent ? (
        <div
          className={`app-menu-dropdown ms-menu-pop${menuVisible ? " is-open" : ""}`}
          aria-hidden={!menuVisible}
          inert={menuVisible ? undefined : true}
        >
          {showPlayerToggle ? (
            <button
              type="button"
              className={
                musicSnap.barHidden ? undefined : "app-menu-chrome__live"
              }
              aria-pressed={!musicSnap.barHidden}
              onClick={() => {
                globalMusicTogglePinned();
                setOpen(false);
              }}
            >
              <IconMediaMusic className="menu-item-icon" />
              {musicSnap.barHidden ? "Show player" : "Hide player"}
            </button>
          ) : null}
          {menuChrome ? (
            <div
              className="app-menu-chrome"
              onClick={() => setOpen(false)}
            >
              {menuChrome}
            </div>
          ) : null}
          {editDataFlat ? (
            <>
              {refreshDataBlock}
              {editDataBlock}
            </>
          ) : null}
          {onToggleOwned && (
            <button
              type="button"
              onClick={() => {
                onToggleOwned();
                setOpen(false);
              }}
            >
              {ownedActive ? (
                <IconCollectionAdded className="menu-item-icon" />
              ) : (
                <IconCollection className="menu-item-icon" />
              )}
              {ownedActive ? "Remove owned" : "Mark owned"}
            </button>
          )}
          {onToggleSigned && (
            <button
              type="button"
              onClick={() => {
                onToggleSigned();
                setOpen(false);
              }}
            >
              {signedActive ? (
                <IconCollectionAdded className="menu-item-icon" />
              ) : (
                <IconCollection className="menu-item-icon" />
              )}
              {signedActive ? "Remove signed" : "Mark signed"}
            </button>
          )}
          {editDataFlat && embeddedReleaseMenu ? (
            <>
              {(embeddedReleaseMenu.onFetchLyrics ||
                embeddedReleaseMenu.onSetLyrics ||
                embeddedReleaseMenu.onFetchVideos ||
                embeddedReleaseMenu.onSetVideo ||
                embeddedReleaseMenu.onRefreshTracklist ||
                embeddedReleaseMenu.onWriteFileTags) && (
                <>
                  <button
                    type="button"
                    className="menu-item-with-sub"
                    onClick={toggleTrackData}
                  >
                    <IconTrackData className="menu-item-icon" />
                    Track data
                    <span className="menu-chevron">
                      {trackDataOpen ? "▴" : "▾"}
                    </span>
                  </button>
                  {trackDataOpen && (
                    <div className="app-menu-submenu">
                      {embeddedReleaseMenu.onFetchLyrics && (
                        <button
                          type="button"
                          onClick={() => {
                            embeddedReleaseMenu.onFetchLyrics?.();
                            setOpen(false);
                          }}
                        >
                          <IconLyrics className="menu-item-icon" />
                          Fetch lyrics
                        </button>
                      )}
                      {embeddedReleaseMenu.onSetLyrics && (
                        <button
                          type="button"
                          onClick={() => {
                            embeddedReleaseMenu.onSetLyrics?.();
                            setOpen(false);
                          }}
                        >
                          <IconLyrics className="menu-item-icon" />
                          Set lyrics
                        </button>
                      )}
                      {embeddedReleaseMenu.onFetchVideos && (
                        <button
                          type="button"
                          onClick={() => {
                            embeddedReleaseMenu.onFetchVideos?.();
                            setOpen(false);
                          }}
                        >
                          <IconVideo className="menu-item-icon" />
                          Fetch videos
                        </button>
                      )}
                      {embeddedReleaseMenu.onSetVideo && (
                        <button
                          type="button"
                          onClick={() => {
                            embeddedReleaseMenu.onSetVideo?.();
                            setOpen(false);
                          }}
                        >
                          <IconVideo className="menu-item-icon" />
                          Set videos
                        </button>
                      )}
                      {embeddedReleaseMenu.onRefreshTracklist && (
                        <button
                          type="button"
                          onClick={() => {
                            embeddedReleaseMenu.onRefreshTracklist?.();
                            setOpen(false);
                          }}
                        >
                          <IconSync className="menu-item-icon" />
                          Refresh tracklist
                        </button>
                      )}
                      {embeddedReleaseMenu.onWriteFileTags && (
                        <button
                          type="button"
                          onClick={() => {
                            embeddedReleaseMenu.onWriteFileTags?.();
                            setOpen(false);
                          }}
                        >
                          <IconFileTags className="menu-item-icon" />
                          Write file tags
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
              <button
                type="button"
                className="menu-item-with-sub"
                onClick={() => {
                  setEmbeddedEditReleaseOpen((o) => {
                    const next = !o;
                    if (next) {
                      setArtistDataOpen(false);
                      setEditDataOpen(false);
                      setTrackDataOpen(false);
                      setThemeOpen(false);
                    }
                    return next;
                  });
                }}
              >
                <IconEditRelease className="menu-item-icon" />
                Edit Release
                <span className="menu-chevron">
                  {embeddedEditReleaseOpen ? "▴" : "▾"}
                </span>
              </button>
              {embeddedEditReleaseOpen && (
                <div className="app-menu-submenu">
                  <button
                    type="button"
                    onClick={() => {
                      embeddedReleaseMenu.onEditAbout();
                      setOpen(false);
                    }}
                  >
                    <IconAbout className="menu-item-icon" />
                    About
                  </button>
                  {embeddedReleaseMenu.onAddMember && (
                    <button
                      type="button"
                      onClick={() => {
                        embeddedReleaseMenu.onAddMember?.();
                        setOpen(false);
                      }}
                    >
                      <IconLineup className="menu-item-icon" />
                      Staff
                    </button>
                  )}
                  {embeddedReleaseMenu.onRefreshMetadata && (
                    <button
                      type="button"
                      onClick={() => {
                        embeddedReleaseMenu.onRefreshMetadata?.();
                        setOpen(false);
                      }}
                    >
                      <IconDownload className="menu-item-icon" />
                      Metadata
                    </button>
                  )}
                  {embeddedReleaseMenu.onRefreshIncludeBioChange && (
                    <label className="app-menu-checkbox app-menu-checkbox--sub">
                      <input
                        type="checkbox"
                        checked={Boolean(embeddedReleaseMenu.refreshIncludeBio)}
                        onChange={(e) =>
                          embeddedReleaseMenu.onRefreshIncludeBioChange?.(
                            e.target.checked
                          )
                        }
                      />
                      Include description
                    </label>
                  )}
                </div>
              )}
            </>
          ) : null}
          {!editDataFlat && isAdmin && onAddMember && menuVariant !== "release" && (
            <button
              type="button"
              onClick={() => {
                onAddMember();
                setOpen(false);
              }}
            >
              <IconAddArtist className="menu-item-icon" />
              Edit cast
            </button>
          )}
          {!editDataFlat && isAdmin && onAddLink && (
            <button
              type="button"
              onClick={() => {
                onAddLink();
                setOpen(false);
              }}
            >
              <IconAddLink className="menu-item-icon" />
              Add link
            </button>
          )}
          {!editDataFlat && isAdmin && onAddSimilar && (
            <button
              type="button"
              onClick={() => {
                onAddSimilar();
                setOpen(false);
              }}
            >
              <IconAddArtist className="menu-item-icon" />
              {addSimilarLabel}
            </button>
          )}
          {menuVariant === "media-item" && onRefreshTracklist && (
            <button
              type="button"
              onClick={() => {
                onRefreshTracklist();
                setOpen(false);
              }}
            >
              <IconSync className="menu-item-icon" />
              Refresh list
            </button>
          )}
          {menuVariant === "media-item" && isAdmin && onEditAbout && (
            <button
              type="button"
              onClick={() => {
                onEditAbout();
                setOpen(false);
              }}
            >
              <IconEditRelease className="menu-item-icon" />
              {editDataLabel || "Edit Release"}
            </button>
          )}
          {showTrackDataMenu && (
            <>
              <button
                type="button"
                className="menu-item-with-sub"
                onClick={toggleTrackData}
              >
                <IconTrackData className="menu-item-icon" />
                Track data
                <span className="menu-chevron">{trackDataOpen ? "▴" : "▾"}</span>
              </button>
              {trackDataOpen && (
                <div className="app-menu-submenu">
                  {onFetchLyrics && (
                    <button
                      type="button"
                      onClick={() => {
                        onFetchLyrics();
                        setOpen(false);
                      }}
                    >
                      <IconLyrics className="menu-item-icon" />
                      Fetch lyrics
                    </button>
                  )}
                  {onSetLyrics && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetLyrics();
                        setOpen(false);
                      }}
                    >
                      <IconLyrics className="menu-item-icon" />
                      Set lyrics
                    </button>
                  )}
                  {onFetchVideos && (
                    <button
                      type="button"
                      onClick={() => {
                        onFetchVideos();
                        setOpen(false);
                      }}
                    >
                      <IconVideo className="menu-item-icon" />
                      Fetch videos
                    </button>
                  )}
                  {onSetVideo && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetVideo();
                        setOpen(false);
                      }}
                    >
                      <IconVideo className="menu-item-icon" />
                      Set videos
                    </button>
                  )}
                  {onRefreshTracklist && (
                    <button
                      type="button"
                      onClick={() => {
                        onRefreshTracklist();
                        setOpen(false);
                      }}
                    >
                      <IconSync className="menu-item-icon" />
                      Refresh tracklist
                    </button>
                  )}
                  {onWriteFileTags && (
                    <button
                      type="button"
                      onClick={() => {
                        onWriteFileTags();
                        setOpen(false);
                      }}
                    >
                      <IconFileTags className="menu-item-icon" />
                      Write file tags
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          {menuVariant === "artist" && isAdmin && onFetchLyrics && (
            <button
              type="button"
              onClick={() => {
                onFetchLyrics();
                setOpen(false);
              }}
            >
              <IconLyrics className="menu-item-icon" />
              Fetch lyrics
            </button>
          )}
          {!editDataFlat ? refreshDataBlock : null}
          {isAdmin && showManageArtists && onManageArtists && (
            <button
              type="button"
              onClick={() => {
                onManageArtists();
                setOpen(false);
              }}
            >
              <IconManageArtists className="menu-item-icon" />
              My artists
            </button>
          )}
          {isAdmin && onManageCatalog && !showManageFiles && (
            <button
              type="button"
              onClick={() => {
                onManageCatalog();
                setOpen(false);
              }}
            >
              <IconManageArtists className="menu-item-icon" />
              {manageCatalogLabel}
            </button>
          )}
          {isAdmin && showManageFiles && (
            <>
              <button
                type="button"
                className="menu-item-with-sub"
                onClick={() => setManageFilesOpen((o) => !o)}
              >
                <IconMediaFiles className="menu-item-icon" />
                {manageFilesLabel}
                <span className="menu-chevron">
                  {manageFilesOpen ? "▴" : "▾"}
                </span>
              </button>
              {manageFilesOpen && (
                <div className="app-menu-submenu">
                  {onFilesUpload ? (
                    <button
                      type="button"
                      onClick={() => {
                        onFilesUpload();
                        setOpen(false);
                      }}
                    >
                      <IconUpload className="menu-item-icon" />
                      Upload
                    </button>
                  ) : null}
                  {onFilesSelectToggle ? (
                    <button
                      type="button"
                      onClick={() => {
                        onFilesSelectToggle();
                        setOpen(false);
                      }}
                    >
                      {filesSelectActive ? (
                        <IconCheck className="menu-item-icon" />
                      ) : (
                        <IconSquare className="menu-item-icon" />
                      )}
                      Select files
                    </button>
                  ) : null}
                  {filesSelectActive && onFilesSelectAll ? (
                    <button
                      type="button"
                      onClick={() => {
                        onFilesSelectAll();
                        setOpen(false);
                      }}
                    >
                      <IconCheck className="menu-item-icon" />
                      {filesSelectAllLabel}
                    </button>
                  ) : null}
                  {onManageFiles ? (
                    <button
                      type="button"
                      onClick={() => {
                        onManageFiles();
                        setOpen(false);
                      }}
                    >
                      <IconManageArtists className="menu-item-icon" />
                      Manage files
                    </button>
                  ) : null}
                </div>
              )}
            </>
          )}
          {isAdmin && onOrganizeLooseRoms && (
            <button
              type="button"
              onClick={() => {
                onOrganizeLooseRoms();
                setOpen(false);
              }}
            >
              <IconFolder className="menu-item-icon" />
              Organize ROMs
            </button>
          )}
          {isAdmin &&
            showManageEvent &&
            (onSyncTourShow || onSyncTourShowArtists || onRefreshTourSetlist) && (
            <>
              <button
                type="button"
                className="menu-item-with-sub"
                onClick={() => setManageEventOpen((o) => !o)}
              >
                <IconSync className="menu-item-icon" />
                Manage event
                <span className="menu-chevron">{manageEventOpen ? "▴" : "▾"}</span>
              </button>
              {manageEventOpen && (
                <div className="app-menu-submenu">
                  {onSyncTourShow ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSyncTourShow();
                        setOpen(false);
                      }}
                    >
                      <IconSync className="menu-item-icon" />
                      Sync show
                    </button>
                  ) : null}
                  {onSyncTourShowArtists ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSyncTourShowArtists();
                        setOpen(false);
                      }}
                    >
                      <IconSync className="menu-item-icon" />
                      Sync artists
                    </button>
                  ) : null}
                  {onRefreshTourSetlist ? (
                    <button
                      type="button"
                      onClick={() => {
                        onRefreshTourSetlist();
                        setOpen(false);
                      }}
                    >
                      <IconSync className="menu-item-icon" />
                      Refresh setlist
                    </button>
                  ) : null}
                </div>
              )}
            </>
          )}
          {showAddPlaylist && onAddPlaylist && (
            <button
              type="button"
              onClick={() => {
                onAddPlaylist();
                setOpen(false);
              }}
            >
              <IconPlus className="menu-item-icon" />
              Add playlist
            </button>
          )}
          {onNewHobbyCollection ? (
            <button
              type="button"
              onClick={() => {
                onNewHobbyCollection();
                setOpen(false);
              }}
            >
              <IconPlus className="menu-item-icon" />
              {newHobbyCollectionLabel}
            </button>
          ) : null}
          {showManageCollection && (
            <>
              <button
                type="button"
                className="menu-item-with-sub"
                onClick={() => setManageCollectionOpen((o) => !o)}
              >
                <IconCollection className="menu-item-icon" />
                {manageCollectionLabel}
                <span className="menu-chevron">
                  {manageCollectionOpen ? "▴" : "▾"}
                </span>
              </button>
              {manageCollectionOpen && (
                <div className="app-menu-submenu">
                  {collectionClearMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        onCollectionCancelClear?.();
                        setOpen(false);
                      }}
                    >
                      <IconCheck className="menu-item-icon" />
                      Cancel clearing
                    </button>
                  ) : (
                    <>
                      {onCollectionAddManual ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionAddManual();
                            setOpen(false);
                          }}
                        >
                          <IconPlus className="menu-item-icon" />
                          {collectionAddLabel}
                        </button>
                      ) : null}
                      {onEditHobbyCollection ? (
                        <button
                          type="button"
                          onClick={() => {
                            onEditHobbyCollection();
                            setOpen(false);
                          }}
                        >
                          <IconPencil className="menu-item-icon" />
                          {editHobbyCollectionLabel}
                        </button>
                      ) : null}
                      {onCollectionImport ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionImport();
                            setOpen(false);
                          }}
                        >
                          <IconImport className="menu-item-icon" />
                          Import Excel
                        </button>
                      ) : null}
                      {onCollectionExport ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionExport();
                            setOpen(false);
                          }}
                        >
                          <IconDownload className="menu-item-icon" />
                          Export Excel
                        </button>
                      ) : null}
                      {onCollectionTemplate ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionTemplate();
                            setOpen(false);
                          }}
                        >
                          <IconFileTags className="menu-item-icon" />
                          Template
                        </button>
                      ) : null}
                      {collectionPrivate != null && onCollectionPrivateChange ? (
                        <button
                          type="button"
                          disabled={collectionPrivateBusy}
                          onClick={() => {
                            onCollectionPrivateChange(!collectionPrivate);
                          }}
                        >
                          {collectionPrivate ? (
                            <IconCheck className="menu-item-icon" />
                          ) : (
                            <IconSquare className="menu-item-icon" />
                          )}
                          Private
                        </button>
                      ) : null}
                      {onCollectionDeleteItems ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionDeleteItems();
                            setOpen(false);
                          }}
                        >
                          {collectionDeleteItemsActive ? (
                            <IconCheck className="menu-item-icon" />
                          ) : (
                            <IconTrash className="menu-item-icon" />
                          )}
                          {collectionDeleteItemsActive
                            ? "Done deleting"
                            : "Delete items"}
                        </button>
                      ) : null}
                      {onCollectionDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionDelete();
                            setOpen(false);
                          }}
                        >
                          <IconTrash className="menu-item-icon" />
                          Delete collection
                        </button>
                      ) : null}
                      {isAdmin && onCollectionClear ? (
                        <button
                          type="button"
                          onClick={() => {
                            onCollectionClear();
                            setOpen(false);
                          }}
                        >
                          <IconTrash className="menu-item-icon" />
                          Clear collection
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {showEditPlaylist && onEditPlaylistToggle && (
            <button
              type="button"
              className={editPlaylistActive ? "active" : ""}
              onClick={() => {
                onEditPlaylistToggle();
              }}
            >
              {editPlaylistActive ? (
                <IconCheck className="menu-item-icon" />
              ) : (
                <IconSquare className="menu-item-icon" />
              )}
              <span>{editPlaylistLabel}</span>
            </button>
          )}
          {showReimportCsv && onReimportCsv && (
            <button
              type="button"
              onClick={() => {
                onReimportCsv();
                setOpen(false);
              }}
            >
              <IconSync className="menu-item-icon" />
              <span>Refresh Playlist</span>
            </button>
          )}
          {showDeletePlaylist && onDeletePlaylist && (
            <button
              type="button"
              onClick={() => {
                onDeletePlaylist();
                setOpen(false);
              }}
            >
              <IconTrash className="menu-item-icon" />
              <span>Delete playlist</span>
            </button>
          )}
          <button
            type="button"
            className="menu-item-with-sub"
            onClick={toggleTheme}
          >
            <IconTheme className="menu-item-icon" />
            Theme
            <span className="menu-chevron">{themeOpen ? "▴" : "▾"}</span>
          </button>
          {themeOpen && (
            <div className="app-menu-submenu">
              {THEMES.filter((t) => t.id !== "custom").map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={activeTheme === t.id ? "active" : ""}
                  onClick={() => pickTheme(t.id)}
                >
                  {activeTheme === t.id && <IconCheck className="menu-item-icon" />}
                  <span className={activeTheme === t.id ? "" : "menu-submenu-pad"}>
                    {t.label}
                  </span>
                </button>
              ))}
              {showAdaptiveTheme && (
                <button
                  type="button"
                  className={activeTheme === "artist" ? "active" : ""}
                  onClick={() => pickTheme("artist")}
                >
                  {activeTheme === "artist" && (
                    <IconCheck className="menu-item-icon" />
                  )}
                  <span
                    className={activeTheme === "artist" ? "" : "menu-submenu-pad"}
                  >
                    Adaptive
                  </span>
                </button>
              )}
              {THEMES.filter((t) => t.id === "custom").map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={activeTheme === t.id ? "active" : ""}
                  onClick={() => pickTheme(t.id)}
                >
                  {activeTheme === t.id && <IconCheck className="menu-item-icon" />}
                  <span className={activeTheme === t.id ? "" : "menu-submenu-pad"}>
                    {t.label}
                  </span>
                </button>
              ))}
              {customOpen && (
                <div className="custom-theme-panel">
                  {CUSTOM_FIELDS.map((f) => (
                    <div key={f.key} className="custom-theme-row">
                      <span className="custom-theme-row__label">{f.label}</span>
                      <ThemeColorPicker
                        label={f.label}
                        value={custom[f.key]}
                        onChange={(hex) => updateCustom(f.key, hex)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {isAdmin && !isPhone && (
            <>
              <button
                type="button"
                className="menu-item-with-sub"
                onClick={toggleSettings}
              >
                <IconSettings className="menu-item-icon" />
                Setup
                <span className="menu-chevron">{settingsOpen ? "▴" : "▾"}</span>
              </button>
              {settingsOpen && (
                <div className="app-menu-submenu">
                  {playVideos.showMenuToggle ? (
                    <label className="app-menu-checkbox app-menu-checkbox--sub">
                      <input
                        type="checkbox"
                        checked={playVideos.playLocallyPreferred}
                        disabled={playVideos.busy}
                        onChange={(e) => {
                          void playVideos.setPlayLocally(e.target.checked);
                        }}
                      />
                      {playVideos.playLocallyPreferred
                        ? "Play videos locally"
                        : "Play videos in app"}
                    </label>
                  ) : null}
                  {(onChooseSource || onCreateLibrary) && (
                    <button
                      type="button"
                      onClick={() => {
                        (onChooseSource ?? onCreateLibrary)?.();
                        setOpen(false);
                      }}
                    >
                      <IconFolder className="menu-item-icon" />
                      Media folder
                    </button>
                  )}
                  {onApiCredentials && (
                    <button
                      type="button"
                      onClick={() => {
                        onApiCredentials();
                        setOpen(false);
                      }}
                    >
                      <IconSettings className="menu-item-icon" />
                      API credentials
                    </button>
                  )}
                  {onAdminAppSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onAdminAppSettings();
                        setOpen(false);
                      }}
                    >
                      <IconEditProfile className="menu-item-icon" />
                      Profiles and URLs
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSync();
                      setOpen(false);
                    }}
                  >
                    <IconSync className="menu-item-icon" />
                    Sync folders
                  </button>
                  {onGenerateFolderIcons && (
                    <button
                      type="button"
                      onClick={() => {
                        onGenerateFolderIcons();
                        setOpen(false);
                      }}
                    >
                      <IconCards className="menu-item-icon" />
                      Generate icons
                    </button>
                  )}
                  {onEnsureDesktopIni && (
                    <button
                      type="button"
                      onClick={() => {
                        onEnsureDesktopIni();
                        setOpen(false);
                      }}
                    >
                      <IconFolder className="menu-item-icon" />
                      Sync desktop.ini
                    </button>
                  )}
                  {onRegenerateModuleIcons && (
                    <button
                      type="button"
                      onClick={() => {
                        onRegenerateModuleIcons();
                        setOpen(false);
                      }}
                    >
                      <IconCardIcons className="menu-item-icon" />
                      Refresh icons
                    </button>
                  )}
                  {onLocalPlatformIcons && (
                    <button
                      type="button"
                      onClick={() => {
                        onLocalPlatformIcons();
                        setOpen(false);
                      }}
                    >
                      <IconMediaGames className="menu-item-icon" />
                      Local platform icons
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          {onEditProfile && (
            <button
              type="button"
              onClick={() => {
                onEditProfile();
                setOpen(false);
              }}
            >
              <IconEditProfile className="menu-item-icon" />
              Edit profile
            </button>
          )}
          {onSwitchProfile && (
            <button
              type="button"
              className="menu-item-switch-profile"
              aria-label={switchProfileLabel}
              onClick={() => {
                onSwitchProfile();
                setOpen(false);
              }}
            >
              <IconExit className="menu-item-icon" />
              {switchProfileLabel}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
