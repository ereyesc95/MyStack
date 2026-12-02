import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  adjustHobbyItemQuantity,
  addHobbyFieldOption,
  commitHobbyImport,
  createHobbyCustomCollection,
  createHobbyItem,
  deleteHobbyCollection,
  deleteHobbyItem,
  deleteHobbyItemsBatch,
  downloadHobbyTemplateXlsx,
  ensureHobbyCollection,
  exportHobbyXlsx,
  fetchHobbyCollections,
  fetchHobbyFieldCatalog,
  fetchHobbyFieldOptions,
  fetchHobbyFranchiseOptions,
  fetchHobbyItems,
  fetchHobbyLinkTargets,
  fetchHobbyPresets,
  fetchHobbyThemeItems,
  fetchHobbyThemes,
  fetchMediaFranchiseItems,
  fetchMediaFranchiseSubjects,
  previewHobbyImport,
  updateHobbyCollection,
  updateHobbyItem,
  uploadHobbyCollectionArt,
  uploadHobbyItemImage,
  type HobbyArtKind,
  type HobbyCollection,
  type HobbyCustomFieldDef,
  type HobbyFieldCatalogEntry,
  type HobbyItem,
  type HobbyLinkTargetModule,
  type HobbyPreset,
  type LeafOwnershipModule,
  type MerchItem,
  type PhysicalOwnershipItem,
} from "../../api";
import { saveArtistEntryReferrer } from "../../artistEntry";
import { getStoredProfile } from "../../auth";
import {
  pushHobbiesCollectionRoute,
  pushHobbiesRootRoute,
  pushHobbiesFranchisesRoute,
  type HobbiesHubTab,
} from "../../hobbiesRoute";
import { withMediaAccess } from "../../mediaFileUrl";
import { trackModuleActivity } from "../../moduleActivity";
import { wrappedSeasonYear } from "../../moduleWrappedCache";
import { saveReleaseReferrer } from "../../musicRoute";
import type { CardOrientation, ModuleWrappedItem } from "../../types";
import {
  getGlobalMusicSnapshot,
  subscribeGlobalMusic,
} from "../../globalMusicPlayer";
import {
  moduleHomePlaybackClassNames,
  PlaybackCoverAtmosphere,
  useModuleHomeBeatPulse,
} from "../../usePlaybackCoverBg";
import { useModuleHomeAdaptiveTheme } from "../../useModuleHomeAdaptiveTheme";
import { usePortraitMenuChrome } from "../../usePhoneLayout";
import { useCoarsePointer } from "../DashHoverTitle";
import ModuleWrappedButton from "../ModuleWrappedButton";
import type { MediaOption } from "../ModuleTopBar";
import ModuleTopBar from "../ModuleTopBar";
import AppMenu from "../AppMenu";
import CardOrientationPicker from "../CardOrientationPicker";
import { CardOrientationMenu } from "../ViewModeMenu";
import FilterBarDropdown from "../FilterBarDropdown";
import FilterCombobox from "../music/FilterCombobox";
import ModalPortal from "../ModalPortal";
import ConfirmDialog from "../ConfirmDialog";
import ModuleHomeAudioPlayer, {
  type ModuleHomeAudioSource,
} from "../ModuleHomeAudioPlayer";
import ModuleWrapped, {
  type ModuleWrappedBrowseTarget,
} from "../ModuleWrapped";
import GalleryViewerModal, {
  type GalleryViewerItem,
} from "../music/artist/GalleryViewerModal";
import CollectionBrowse, {
  type CollectionBrowseApi,
} from "../music/CollectionBrowse";
import { FixedImagePreview } from "../music/collectionHover";
import MerchBrowse, { type MerchBrowseApi } from "../music/MerchBrowse";
import PhysicalCollectionBrowse, {
  type PhysicalCollectionBrowseApi,
} from "../PhysicalCollectionBrowse";
import {
  IconExternalLink,
  IconPencil,
  IconStar,
  IconTrash,
} from "../MenuIcons";

function trackHobbyItemActivity(
  collection: { id: number; name?: string | null },
  item: { id: number; title?: string | null; image_url?: string | null; theme?: string | null }
) {
  trackModuleActivity({
    module: "hobbies",
    entity_kind: "hobby_item",
    entity_id: String(item.id),
    title: item.title || `Item ${item.id}`,
    cover_url: item.image_url || undefined,
    group_id: String(collection.id),
    group_title: collection.name || undefined,
    vibe_key: item.theme || undefined,
    vibe_label: item.theme || undefined,
  });
}

/** Module default art — treat as “no artwork” for empty placeholders. */
function isHobbyPlaceholderArt(url: string | null | undefined): boolean {
  if (!url) return true;
  const bare = url.split("?")[0] || "";
  return (
    bare.endsWith("/api/assets/media/hobbies") ||
    bare.endsWith("/api/assets/media/music")
  );
}

function hobbyRealArtUrl(url: string | null | undefined): string | null {
  return !isHobbyPlaceholderArt(url) ? url || null : null;
}

/** Icon mark + wordmark for title / hub hover (cover stays separate). */
function hobbyBrandArt(opts: {
  mark_icon_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
}): { mark: string | null; logo: string | null } {
  return {
    mark: hobbyRealArtUrl(opts.mark_icon_url || opts.icon_url),
    logo: hobbyRealArtUrl(opts.logo_url),
  };
}

type HobbyArtUrls = {
  cover_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  portrait_url?: string | null;
  visualizer_url?: string | null;
  canvas_url?: string | null;
};

/** Card face URL by orientation; Cover is the universal fallback. */
function pickHobbyHubCover(
  arts: HobbyArtUrls,
  orientation: CardOrientation
): string | null {
  const cover = hobbyRealArtUrl(arts.cover_url);
  const landscape = hobbyRealArtUrl(arts.landscape_url) || cover;
  const banner = hobbyRealArtUrl(arts.banner_url) || cover;
  const portrait = hobbyRealArtUrl(arts.portrait_url) || cover;
  switch (orientation) {
    case "landscape":
      return landscape || banner || portrait || cover;
    case "portrait":
      return portrait || cover || landscape;
    case "banner":
      return banner || landscape || cover;
    case "round":
      return cover;
    case "icons":
      return null;
    case "list":
      return cover || landscape || portrait;
    default:
      return cover;
  }
}

async function uploadHobbyArts(
  collectionId: number,
  files: Partial<Record<HobbyArtKind, File | null>>
): Promise<HobbyCollection | null> {
  let last: HobbyCollection | null = null;
  const order: HobbyArtKind[] = [
    "cover",
    "icon",
    "logo",
    "landscape",
    "banner",
    "portrait",
    "visualizer",
    "canvas",
  ];
  for (const kind of order) {
    const file = files[kind];
    if (!file) continue;
    last = await uploadHobbyCollectionArt(collectionId, file, kind);
  }
  return last;
}

type HobbyCollectionMenu = {
  onAdd?: () => void;
  onImport?: () => void;
  onExport?: () => void;
  onTemplate?: () => void;
  onDeleteItems?: () => void;
  deleteItemsActive: boolean;
  onDelete: () => void;
  privateChecked: boolean | null;
  privateBusy: boolean;
  onPrivateChange: (next: boolean) => void;
};

type SortState = { col: string; dir: "asc" | "desc" };

function normalizeExternalUrl(raw: string): string {
  const url = raw.trim();
  if (!url) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  return `https://${url}`;
}

function cellSortValue(it: HobbyItem, col: string): string | number {
  if (col === "image") return it.image ? 1 : 0;
  if (col === "pdf_url") return it.pdf_url ? 1 : 0;
  if (
    col === "quantity" ||
    col === "total_slots" ||
    col === "items_collected" ||
    col === "year"
  ) {
    const n = Number((it as Record<string, unknown>)[col]);
    return Number.isFinite(n) ? n : -Infinity;
  }
  if (col === "completion_pct") return it.completion_pct ?? -Infinity;
  if (col === "missing" || col === "duplicates") {
    return ((it[col as "missing" | "duplicates"] || []) as string[]).join(", ");
  }
  if (col.startsWith("custom_")) {
    const extra = (it as { extra?: Record<string, string> }).extra;
    return extra?.[col] ?? (it as Record<string, unknown>)[col] ?? "";
  }
  const val = (it as Record<string, unknown>)[col];
  return val == null ? "" : String(val);
}

type Props = {
  mediaOptions: MediaOption[];
  onSelectMedia: (opt: MediaOption) => void;
  /** Open MusicStack Collection when the Music hub card is clicked. */
  onOpenMusicCollection?: () => void;
  /** Open a Linked collection target (module + tab). */
  onOpenLinkedTarget?: (module: string, tab: string) => void;
  onOpenArtist?: (bandId: number) => void;
  onOpenMusicRelease?: (bandId: number, releaseId: string) => void;
  onOpenSourceLeaf?: (source: ModuleHomeAudioSource) => void;
  collectionId?: number;
  /** Hub tab when not inside a collection (`/hobbies` vs `/hobbies/franchises`). */
  hubTab?: HobbiesHubTab;
  busy?: string;
  isAdmin?: boolean;
  onSwitchProfile?: () => void;
  onEditProfile?: () => void;
  onImport?: () => void;
  onSync?: () => void;
  onChooseSource?: () => void;
  /** Shared subject-card orientation (same pref as media catalogs). */
  cardOrientation?: CardOrientation;
  onSetOrientation?: (next: CardOrientation) => void;
};

type HubIdentityTarget =
  | { kind: "collection"; collection: HobbyCollection }
  | {
      kind: "preset";
      preset: HobbyPreset;
      collection?: HobbyCollection;
    };

const THEMES_TABLE_COLS = [
  "title",
  "collection",
  "brand",
  "type_category",
  "year",
  "shop_url",
] as const;

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  year: "Year",
  brand: "Brand",
  theme: "Franchise",
  type: "Type",
  category: "Category",
  size: "Size",
  style: "Style",
  quantity: "Number",
  total_slots: "Total",
  items_collected: "Collected",
  completion_pct: "Complete %",
  box_size: "Box size",
  missing: "Missing",
  duplicates: "Duplicates",
  image: "Image",
  shop_url: "Shop",
  tutorial_url: "Tutorial",
  pdf_url: "PDF",
  collection: "Collection",
  type_category: "Type",
  notes: "Notes",
};

/** Leave Columns when Limited is on; become collection-level info instead. */
const LIMITED_META_KEYS = new Set([
  "year",
  "brand",
  "theme",
  "total_slots",
  "missing",
  "duplicates",
  "shop_url",
  "tutorial_url",
  "pdf_url",
]);

const MEDIA_MODULE_OPTIONS = [
  "Music",
  "Series",
  "Movies",
  "Books",
  "Games",
] as const;

const MEDIA_MODULE_BY_LABEL: Record<string, string> = {
  Music: "music",
  Series: "series",
  Movies: "movies",
  Books: "books",
  Games: "games",
};

const MEDIA_MODULE_LABEL: Record<string, string> = {
  music: "Music",
  series: "Series",
  movies: "Movies",
  books: "Books",
  games: "Games",
};

/** Catalog columns for Music media collections (Records table). */
const MEDIA_CATALOG_COLUMNS_MUSIC: { key: string; label: string }[] = [
  { key: "title", label: "Title" },
  { key: "type", label: "Type" },
  { key: "artist", label: "Artist" },
  { key: "genre", label: "Genre" },
  { key: "edition", label: "Edition" },
  { key: "year", label: "Year" },
  { key: "media", label: "Media" },
  { key: "animation", label: "Animation" },
  { key: "canvas", label: "Canvas" },
  { key: "visualizer", label: "Visualizer" },
  { key: "autographs", label: "Autographs" },
  { key: "pending", label: "Pending" },
];

/** Catalog columns for Movies/Series/Books/Games Physical-style inventories. */
const MEDIA_CATALOG_COLUMNS_OWNERSHIP: { key: string; label: string }[] = [
  { key: "title", label: "Title" },
  { key: "franchise", label: "Franchise" },
  { key: "genres", label: "Genres" },
  { key: "year", label: "Year" },
  { key: "autographs", label: "Autographs" },
];

function mediaCatalogColumnsForModule(module: string) {
  const mod = module.trim().toLowerCase();
  if (
    mod === "movies" ||
    mod === "series" ||
    mod === "books" ||
    mod === "games"
  ) {
    return MEDIA_CATALOG_COLUMNS_OWNERSHIP;
  }
  return MEDIA_CATALOG_COLUMNS_MUSIC;
}

function defaultMediaCatalogSelection(module: string): Set<string> {
  return new Set(mediaCatalogColumnsForModule(module).map((c) => c.key));
}

function splitTags(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of raw.replace(/\r/g, "").split("\n")) {
    for (const piece of line.split(/[,|;]+/)) {
      const p = piece.trim();
      if (!p) continue;
      const key = p.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

/** Columns picker order (row-major 3-col grid): Image → Number → Title first. */
const COLUMN_PICKER_ORDER = [
  "image",
  "quantity",
  "title",
  "year",
  "brand",
  "theme",
  "type",
  "category",
  "size",
  "style",
  "box_size",
  "total_slots",
  "missing",
  "duplicates",
  "items_collected",
  "completion_pct",
  "shop_url",
  "tutorial_url",
  "pdf_url",
  "notes",
] as const;

/** Table column order after the fixed Image column. */
const TABLE_COL_ORDER = [
  "quantity",
  "title",
  "year",
  "brand",
  "theme",
  "type",
  "total_slots",
  "missing",
  "items_collected",
  "completion_pct",
  "shop_url",
  "pdf_url",
  "notes",
] as const;

function fieldLabel(
  col: string,
  preset?: string,
  labels?: Record<string, string> | null
): string {
  if (col === "size" && preset === "puzzle") return "Pieces";
  if (FIELD_LABELS[col]) return FIELD_LABELS[col];
  if (labels?.[col]) return labels[col];
  if (col.startsWith("custom_")) return col.replace(/^custom_/, "").replace(/_/g, " ");
  return col;
}

function mergeUniqueOptions(...lists: string[][]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const raw of list) {
      const val = String(raw || "").trim();
      if (!val) continue;
      const key = val.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

export default function HobbiesModule({
  mediaOptions,
  onSelectMedia,
  onOpenMusicCollection,
  onOpenLinkedTarget,
  onOpenArtist,
  onOpenMusicRelease,
  onOpenSourceLeaf,
  collectionId,
  hubTab = "home",
  busy,
  isAdmin = false,
  onSwitchProfile,
  onEditProfile,
  onImport,
  cardOrientation = "round",
  onSetOrientation,
  onSync,
  onChooseSource,
}: Props) {
  const [collections, setCollections] = useState<HobbyCollection[]>([]);
  const [hiddenPrivatePresets, setHiddenPrivatePresets] = useState<string[]>(
    []
  );
  const [presets, setPresets] = useState<HobbyPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingPreset, setOpeningPreset] = useState<string | null>(null);
  const [hubError, setHubError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<number | undefined>(collectionId);
  /** Stays after leaving a collection for Home/Franchises; replaced only by another open. */
  const [pinnedId, setPinnedId] = useState<number | undefined>(collectionId);
  const [activeHubTab, setActiveHubTab] = useState<HobbiesHubTab>(hubTab);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const wrappedYear = wrappedSeasonYear();
  const portraitMenuChrome = usePortraitMenuChrome();
  const coarsePointer = useCoarsePointer();
  const [revealedHubKey, setRevealedHubKey] = useState<string | null>(null);
  const showHomeWrapped =
    wrappedYear != null && activeId == null && activeHubTab === "home";

  useEffect(() => {
    setRevealedHubKey(null);
  }, [activeId, activeHubTab, cardOrientation, coarsePointer]);

  useEffect(() => {
    if (!coarsePointer || revealedHubKey == null) return;
    function dismiss(e: PointerEvent) {
      const target = e.target as Element | null;
      if (!target?.closest("[data-hobby-hub-card]")) {
        setRevealedHubKey(null);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [coarsePointer, revealedHubKey]);
  const [collectionMenu, setCollectionMenu] =
    useState<HobbyCollectionMenu | null>(null);
  const [editorOpen, setEditorOpen] = useState<
    null | "new" | HobbyCollection
  >(null);
  const [editorFocusField, setEditorFocusField] = useState<string | null>(
    null
  );
  const [identityTarget, setIdentityTarget] =
    useState<HubIdentityTarget | null>(null);
  const profile = getStoredProfile();
  const userId = profile?.user_id;
  const nsfwUnlocked = Boolean(profile?.nsfw_unlocked);
  const [homeAudioPlaying, setHomeAudioPlaying] = useState(false);
  const [homeAudioHasSrc, setHomeAudioHasSrc] = useState(false);
  const [homeAudioCover, setHomeAudioCover] = useState<string | null>(null);
  const globalMusic = useSyncExternalStore(
    subscribeGlobalMusic,
    getGlobalMusicSnapshot,
    getGlobalMusicSnapshot
  );
  useModuleHomeAdaptiveTheme(
    homeAudioCover || globalMusic.current?.coverUrl || null,
    userId
  );
  const beatPlaying =
    homeAudioPlaying || (globalMusic.playing && globalMusic.hasTrack);
  const beatHasSrc = homeAudioHasSrc || globalMusic.hasTrack;
  useModuleHomeBeatPulse({
    enabled: beatHasSrc || activeId == null,
    playing: beatPlaying,
  });

  function openCollectionEditor(
    target: "new" | HobbyCollection,
    focusField: string | null = null
  ) {
    setEditorFocusField(focusField);
    setEditorOpen(target);
  }

  useEffect(() => {
    setActiveId(collectionId);
    if (collectionId != null) setPinnedId(collectionId);
  }, [collectionId]);

  useEffect(() => {
    if (collectionId == null) setActiveHubTab(hubTab);
  }, [hubTab, collectionId]);

  const active = useMemo(
    () => collections.find((c) => c.id === activeId) ?? null,
    [collections, activeId]
  );

  const pinned = useMemo(
    () =>
      pinnedId != null
        ? collections.find((c) => c.id === pinnedId) ?? null
        : null,
    [collections, pinnedId]
  );

  const byPreset = useMemo(() => {
    const map = new Map<string, HobbyCollection>();
    for (const c of collections) map.set(c.preset, c);
    return map;
  }, [collections]);

  type HubTile =
    | { kind: "preset"; key: string; label: string; preset: HobbyPreset; collection?: HobbyCollection }
    | { kind: "collection"; key: string; label: string; collection: HobbyCollection };

  const hubTiles = useMemo(() => {
    const hidden = new Set(hiddenPrivatePresets);
    const tiles: HubTile[] = [];
    for (const p of presets) {
      if (hidden.has(p.id)) continue;
      if (
        p.id === "generic" ||
        p.id === "custom" ||
        p.id === "linked" ||
        p.id === "media"
      ) {
        continue;
      }
      tiles.push({
        kind: "preset",
        key: `preset:${p.id}`,
        label: p.label,
        preset: p,
        collection: byPreset.get(p.id),
      });
    }
    for (const c of collections) {
      // Legacy linked Music → Records/Merch media cards replace the old
      // "Music" portal tile; skip duplicate linked music inventories.
      const isLegacyMusicPortal =
        Boolean(c.linked) &&
        !c.media &&
        (c.link_module || "").toLowerCase() === "music" &&
        ((c.link_tab || "").toLowerCase() === "collection" ||
          (c.link_tab || "").toLowerCase() === "merch" ||
          (c.name || "").trim().toLowerCase() === "music");
      if (isLegacyMusicPortal) {
        // Records/Merch media cards replace the old Music portal — drop it.
        continue;
      }
      if (
        c.preset === "custom" ||
        c.preset === "generic" ||
        c.preset === "linked" ||
        c.preset === "media" ||
        c.is_custom ||
        c.linked ||
        c.media
      ) {
        tiles.push({
          kind: "collection",
          key: `col:${c.id}`,
          label: c.name,
          collection: c,
        });
      }
    }
    tiles.sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" })
    );
    return tiles;
  }, [presets, hiddenPrivatePresets, collections, byPreset]);

  function openLinkedCollection(col: HobbyCollection) {
    const mod = (col.media_module || col.link_module || "").trim();
    const tab = (
      col.link_tab ||
      (col.media_backend === "records"
        ? "collection"
        : col.media_backend === "merch"
          ? "merch"
          : col.media_backend === "ownership"
            ? "physical"
            : "")
    ).trim();
    if (!mod) return;
    if (mod === "music" && (tab === "collection" || col.media_backend === "records")) {
      onOpenMusicCollection?.();
      return;
    }
    if (mod === "music" && (tab === "merch" || col.media_backend === "merch")) {
      onOpenLinkedTarget?.("music", "merch");
      return;
    }
    if (tab) onOpenLinkedTarget?.(mod, tab);
  }

  function goHome() {
    pushHobbiesRootRoute();
    setActiveId(undefined);
    setActiveHubTab("home");
    setCollectionMenu(null);
  }

  function goFranchises() {
    pushHobbiesFranchisesRoute();
    setActiveId(undefined);
    setActiveHubTab("franchises");
    setCollectionMenu(null);
  }

  function openCollection(id: number) {
    pushHobbiesCollectionRoute(id);
    setActiveId(id);
    setPinnedId(id);
  }

  const reloadCollections = useCallback(async () => {
    const data = await fetchHobbyCollections();
    setCollections(data.collections || []);
    setHiddenPrivatePresets(data.hidden_private_presets || []);
  }, []);

  async function openPreset(presetId: string) {
    const existing = byPreset.get(presetId);
    if (existing) {
      openCollection(existing.id);
      return;
    }
    setOpeningPreset(presetId);
    setHubError(null);
    try {
      const created = await ensureHobbyCollection(presetId);
      await reloadCollections();
      openCollection(created.id);
    } catch (e) {
      setHubError(e instanceof Error ? e.message : String(e));
    } finally {
      setOpeningPreset(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([fetchHobbyCollections(), fetchHobbyPresets()])
      .then(([cols, pr]) => {
        if (cancelled) return;
        setCollections(cols.collections || []);
        setHiddenPrivatePresets(cols.hidden_private_presets || []);
        setPresets(pr.presets || []);
      })
      .catch((e) => {
        if (!cancelled) {
          setHubError(e instanceof Error ? e.message : String(e));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nsfwUnlocked]);

  const activeBgUrl =
    active != null
      ? hobbyRealArtUrl(active.landscape_url) ||
        hobbyRealArtUrl(active.cover_url)
      : null;
  const franchiseTheme = (active?.theme || "").trim();
  const showFranchiseAudio = Boolean(
    active &&
      !active.linked &&
      active.limited &&
      franchiseTheme &&
      activeId != null
  );
  const showHomePlaybackBg = Boolean(
    (homeAudioPlaying || beatPlaying) &&
      (homeAudioCover || globalMusic.current?.coverUrl)
  );
  const atmosphereCover =
    homeAudioCover || globalMusic.current?.coverUrl || null;

  return (
    <div
      className={`hobbies-module${
        activeBgUrl || showHomePlaybackBg || beatHasSrc
          ? " hobbies-module--has-bg"
          : ""
      }${moduleHomePlaybackClassNames({
        showPlaybackBg: showHomePlaybackBg,
        hasSrc: beatHasSrc,
        playing: beatPlaying,
      })}`}
    >
      {showHomePlaybackBg ? (
        <PlaybackCoverAtmosphere
          playing={beatPlaying}
          hasSrc={beatHasSrc}
          coverUrl={atmosphereCover}
        />
      ) : (
        <>
          {activeBgUrl ? (
            <div className="hobbies-module__bg-stack" aria-hidden>
              <div
                className="hobbies-module__bg"
                style={{
                  backgroundImage: `url("${withMediaAccess(activeBgUrl)}")`,
                }}
              />
            </div>
          ) : null}
          <PlaybackCoverAtmosphere
            playing={beatPlaying}
            hasSrc={beatHasSrc}
            coverUrl={null}
          />
        </>
      )}
      <div className="hobbies-module__chrome">
      <ModuleTopBar
        media={
          mediaOptions.find((m) => m.kind === "hobbies") ?? {
            id: 750,
            kind: "hobbies",
            label: "Hobbies",
          }
        }
        mediaOptions={mediaOptions}
        onSelectMedia={onSelectMedia}
        tabs={[
          {
            id: "home",
            label: "HOME",
            active: activeId == null && activeHubTab === "home",
            onClick: () => goHome(),
          },
          {
            id: "franchises",
            label: "FRANCHISES",
            active: activeId == null && activeHubTab === "franchises",
            onClick: () => goFranchises(),
          },
          ...(pinned
            ? [
                {
                  id: "collection",
                  label: pinned.name.toUpperCase(),
                  active: activeId === pinned.id,
                  onClick: () => openCollection(pinned.id),
                },
              ]
            : []),
        ]}
        menu={
          <>
            {busy ? <span className="status-bar module-top-bar__status">{busy}</span> : null}
            {activeId == null &&
            activeHubTab === "home" &&
            !portraitMenuChrome &&
            onSetOrientation ? (
              <CardOrientationPicker
                value={cardOrientation}
                onChange={onSetOrientation}
              />
            ) : null}
            {showHomeWrapped && !portraitMenuChrome ? (
              <ModuleWrappedButton
                year={wrappedYear!}
                onClick={() => setWrappedOpen(true)}
              />
            ) : null}
            {showFranchiseAudio ? (
              <ModuleHomeAudioPlayer
                module="series"
                franchiseName={franchiseTheme}
                enabled={showFranchiseAudio}
                userId={userId}
                onPlayingChange={setHomeAudioPlaying}
                onCoverChange={setHomeAudioCover}
                onHasSrcChange={setHomeAudioHasSrc}
                onOpenMusicRelease={
                  onOpenMusicRelease
                    ? (bandId, releaseId) => {
                        saveReleaseReferrer({
                          bandId,
                          section: "audio",
                          source: "hobbies",
                          hobbyCollectionId: active?.id,
                          franchiseName: franchiseTheme || undefined,
                        });
                        onOpenMusicRelease(bandId, releaseId);
                      }
                    : undefined
                }
                onOpenMusicArtist={
                  onOpenArtist
                    ? (bandId) => {
                        saveArtistEntryReferrer({
                          source: "hobbies",
                          section: "audio",
                          hobbyCollectionId: active?.id,
                          franchiseName: franchiseTheme || undefined,
                          backLabel: (active?.name || "HOBBIES").toUpperCase(),
                        });
                        onOpenArtist(bandId);
                      }
                    : undefined
                }
                onOpenSourceLeaf={onOpenSourceLeaf}
              />
            ) : null}
            <AppMenu
              isAdmin={isAdmin}
              onSwitchProfile={onSwitchProfile}
              onEditProfile={onEditProfile}
              onImport={onImport}
              onSync={onSync ?? (() => {})}
              onChooseSource={onChooseSource}
              menuChrome={
                portraitMenuChrome &&
                (showHomeWrapped ||
                  (activeId == null &&
                    activeHubTab === "home" &&
                    Boolean(onSetOrientation))) ? (
                  <>
                    {showHomeWrapped ? (
                      <ModuleWrappedButton
                        year={wrappedYear!}
                        variant="menu"
                        onClick={() => setWrappedOpen(true)}
                      />
                    ) : null}
                    {activeId == null &&
                    activeHubTab === "home" &&
                    onSetOrientation ? (
                      <CardOrientationMenu
                        value={cardOrientation}
                        onChange={onSetOrientation}
                      />
                    ) : null}
                  </>
                ) : null
              }
              onNewHobbyCollection={
                activeId == null && activeHubTab === "home"
                  ? () => openCollectionEditor("new")
                  : undefined
              }
              onEditHobbyCollection={
                active
                  ? () =>
                      setIdentityTarget({
                        kind: "collection",
                        collection: active,
                      })
                  : undefined
              }
              showManageCollection={Boolean(collectionMenu)}
              manageCollectionLabel="My collections"
              collectionAddLabel="Add item"
              editHobbyCollectionLabel="Edit"
              onCollectionAddManual={collectionMenu?.onAdd}
              onCollectionImport={collectionMenu?.onImport}
              onCollectionExport={collectionMenu?.onExport}
              onCollectionTemplate={collectionMenu?.onTemplate}
              onCollectionDeleteItems={collectionMenu?.onDeleteItems}
              collectionDeleteItemsActive={
                collectionMenu?.deleteItemsActive ?? false
              }
              onCollectionDelete={collectionMenu?.onDelete}
              collectionPrivate={collectionMenu?.privateChecked ?? null}
              collectionPrivateBusy={collectionMenu?.privateBusy}
              onCollectionPrivateChange={collectionMenu?.onPrivateChange}
            />
          </>
        }
      />

      <div className="hobbies-module__body">
        {activeId == null && activeHubTab === "franchises" ? (
          <HobbyFranchisesView onOpenCollection={openCollection} />
        ) : activeId == null ? (
          <div className="hobbies-hub">
            {loading ? <p className="muted hobbies-hub__status">Loading…</p> : null}
            {hubError ? <p className="error hobbies-hub__status">{hubError}</p> : null}
            {!loading ? (
            <div
              className={`hobbies-hub__grid hobbies-hub__grid--${cardOrientation}${
                cardOrientation === "list" ? " hobbies-hub__grid--list" : ""
              }`}
            >
              {hubTiles.map((tile) => {
                if (tile.kind === "collection") {
                  const col = tile.collection;
                  const isMediaPortal = Boolean(col.media || col.linked);
                  const status = isMediaPortal
                    ? col.media
                      ? col.item_count > 0
                        ? `${col.item_count} item${
                            col.item_count === 1 ? "" : "s"
                          }`
                        : "Media"
                      : "Linked"
                    : col.item_count === 0
                      ? "Empty"
                      : `${col.item_count} item${
                          col.item_count === 1 ? "" : "s"
                        }`;
                  return (
                    <HobbyHubCard
                      key={tile.key}
                      cardKey={tile.key}
                      label={tile.label}
                      status={status}
                      orientation={cardOrientation}
                      arts={col}
                      brand={hobbyBrandArt({
                        mark_icon_url: col.mark_icon_url,
                        logo_url: col.logo_url,
                      })}
                      complete={Boolean(col.is_complete)}
                      coarsePointer={coarsePointer}
                      revealed={coarsePointer && revealedHubKey === tile.key}
                      onReveal={() => setRevealedHubKey(tile.key)}
                      onOpen={() => {
                        setRevealedHubKey(null);
                        openCollection(col.id);
                      }}
                      onEdit={() =>
                        setIdentityTarget({
                          kind: "collection",
                          collection: col,
                        })
                      }
                    />
                  );
                }
                const p = tile.preset;
                const col = tile.collection;
                const busyTile = openingPreset === p.id;
                const status = busyTile
                  ? "Opening…"
                  : !col
                    ? "Not started"
                    : col.item_count === 0
                      ? "Empty"
                      : `${col.item_count} item${
                          col.item_count === 1 ? "" : "s"
                        }`;
                return (
                  <HobbyHubCard
                    key={tile.key}
                    cardKey={tile.key}
                    label={tile.label}
                    status={status}
                    orientation={cardOrientation}
                    arts={{
                      cover_url: col?.cover_url || p.cover_url,
                      landscape_url: col?.landscape_url,
                      banner_url: col?.banner_url,
                      portrait_url: col?.portrait_url,
                    }}
                    brand={hobbyBrandArt({
                      mark_icon_url: col?.mark_icon_url || p.icon_url,
                      logo_url: col?.logo_url || p.logo_url,
                    })}
                    complete={Boolean(col?.is_complete)}
                    disabled={busyTile || openingPreset != null}
                    coarsePointer={coarsePointer}
                    revealed={coarsePointer && revealedHubKey === tile.key}
                    onReveal={() => setRevealedHubKey(tile.key)}
                    onOpen={() => {
                      setRevealedHubKey(null);
                      void openPreset(p.id);
                    }}
                    onEdit={() =>
                      setIdentityTarget({
                        kind: "preset",
                        preset: p,
                        collection: col,
                      })
                    }
                  />
                );
              })}
            </div>
            ) : null}
          </div>
        ) : active ? (
          active.media || active.linked ? (
            <HobbyMediaCollectionView
              collection={active}
              isAdmin={isAdmin}
              nsfwUnlocked={nsfwUnlocked}
              onRegisterMenu={setCollectionMenu}
              onOpenArtist={onOpenArtist}
              onOpenMusicRelease={onOpenMusicRelease}
              onOpenShow={(item) => {
                if (item.band_id) onOpenArtist?.(item.band_id);
              }}
              onOpenPhysicalItem={() => openLinkedCollection(active)}
              onEdit={() =>
                setIdentityTarget({ kind: "collection", collection: active })
              }
              onDeleted={() => {
                const deletedId = activeId;
                void reloadCollections().then(() => {
                  if (deletedId != null && pinnedId === deletedId) {
                    setPinnedId(undefined);
                  }
                  goHome();
                });
              }}
              onChanged={() => void reloadCollections()}
            />
          ) : (
          <HobbyCollectionView
            collection={active}
            isAdmin={isAdmin}
            nsfwUnlocked={nsfwUnlocked}
            onRegisterMenu={setCollectionMenu}
            onEditCollection={(focusField) => {
              if (focusField) {
                openCollectionEditor(active, focusField);
                return;
              }
              setIdentityTarget({ kind: "collection", collection: active });
            }}
            onChanged={() => void reloadCollections()}
            onDeleted={() => {
              const deletedId = activeId;
              void reloadCollections().then(() => {
                if (deletedId != null && pinnedId === deletedId) {
                  setPinnedId(undefined);
                }
                goHome();
              });
            }}
          />
          )
        ) : (
          <p className="muted">Collection not found.</p>
        )}
      </div>
      </div>
      {editorOpen != null ? (
        <HobbyCollectionEditorModal
          mode={editorOpen === "new" ? "create" : "edit"}
          collection={editorOpen === "new" ? null : editorOpen}
          focusField={editorFocusField}
          nsfwUnlocked={nsfwUnlocked}
          onClose={() => {
            setEditorOpen(null);
            setEditorFocusField(null);
          }}
          onSaved={async (col) => {
            const wasCreate = editorOpen === "new";
            setEditorOpen(null);
            setEditorFocusField(null);
            await reloadCollections();
            if (wasCreate && col?.linked) {
              openLinkedCollection(col);
              return;
            }
            if (wasCreate && col?.id) openCollection(col.id);
          }}
        />
      ) : null}
      {identityTarget != null ? (
        <HobbyIdentityModal
          target={identityTarget}
          onClose={() => setIdentityTarget(null)}
          onSaved={async () => {
            setIdentityTarget(null);
            await reloadCollections();
          }}
          onDeleted={async () => {
            const target = identityTarget;
            const deletedId =
              target.kind === "collection"
                ? target.collection.id
                : target.collection?.id;
            setIdentityTarget(null);
            await reloadCollections();
            if (deletedId != null && pinnedId === deletedId) {
              setPinnedId(undefined);
            }
            if (activeId != null && deletedId === activeId) {
              goHome();
            }
          }}
        />
      ) : null}

      {wrappedOpen && wrappedYear != null ? (
        <ModuleWrapped
          module="hobbies"
          year={wrappedYear}
          onClose={() => setWrappedOpen(false)}
          onOpenItem={(item: ModuleWrappedItem) => {
            const cid = Number(item.group_id);
            if (Number.isFinite(cid) && cid > 0) {
              setWrappedOpen(false);
              openCollection(cid);
            }
          }}
          onBrowseTop={(target: ModuleWrappedBrowseTarget) => {
            // Franchise theme browse — open first matching collection when possible.
            const cid = Number(target.groupId || target.id);
            if (Number.isFinite(cid) && cid > 0) {
              setWrappedOpen(false);
              openCollection(cid);
              return;
            }
            const theme = (target.title || target.id || "").trim().toLowerCase();
            if (!theme) {
              setWrappedOpen(false);
              return;
            }
            const hit = collections.find((c) => {
              const name = String(c.name || "").toLowerCase();
              const cTheme = String(
                (c as { theme?: string | null }).theme || ""
              ).toLowerCase();
              return name.includes(theme) || cTheme === theme;
            });
            if (hit?.id != null) {
              setWrappedOpen(false);
              openCollection(Number(hit.id));
            } else {
              setWrappedOpen(false);
            }
          }}
        />
      ) : null}
    </div>
  );
}

function applyComputedFieldDeps(
  selected: Set<string>,
  catalog: HobbyFieldCatalogEntry[]
): Set<string> {
  const next = new Set(selected);
  const byKey = new Map(catalog.map((f) => [f.key, f]));
  if (next.has("pdf_url")) {
    for (const dep of ["title", "year", "theme"]) next.add(dep);
  }
  if (next.has("items_collected") || next.has("completion_pct")) {
    for (const dep of ["total_slots", "missing"]) next.add(dep);
  }
  // Drop unknown keys except custom_*
  for (const key of [...next]) {
    if (!byKey.has(key) && !key.startsWith("custom_")) next.delete(key);
  }
  return next;
}

function HobbyHubCard({
  cardKey,
  label,
  status,
  orientation,
  arts,
  brand,
  complete = false,
  disabled = false,
  coarsePointer = false,
  revealed = false,
  onReveal,
  onOpen,
  onEdit,
}: {
  cardKey: string;
  label: string;
  status: string;
  orientation: CardOrientation;
  arts: HobbyArtUrls;
  brand: { mark: string | null; logo: string | null };
  complete?: boolean;
  disabled?: boolean;
  coarsePointer?: boolean;
  revealed?: boolean;
  onReveal?: () => void;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const coverUrl = pickHobbyHubCover(arts, orientation);
  const isList = orientation === "list";
  const isIcons = orientation === "icons";
  const showName = !brand.mark && !brand.logo;
  const handleCardClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (coarsePointer && !revealed) {
      e.preventDefault();
      e.stopPropagation();
      onReveal?.();
      return;
    }
    onOpen();
  };
  return (
    <div
      data-hobby-hub-card={cardKey}
      className={`hobbies-hub__card-wrap hobbies-hub__card-wrap--${orientation}${
        revealed ? " is-revealed" : ""
      }`}
    >
      <button
        type="button"
        className={`hobbies-hub__card hobbies-hub__card--${orientation}`}
        title={label}
        disabled={disabled}
        onClick={handleCardClick}
        aria-label={`${label}, ${status}`}
      >
        {!isIcons ? (
          <span
            className="hobbies-hub__card-bg card-bg-layer"
            style={
              coverUrl
                ? {
                    backgroundImage: `url("${withMediaAccess(coverUrl)}")`,
                  }
                : undefined
            }
          />
        ) : (
          <span className="hobbies-hub__card-bg hobbies-hub__card-bg--icons" />
        )}
        <span className="hobbies-hub__card-dim" />
        <span className="hobbies-hub__card-footer">
          {isList && coverUrl ? (
            <span
              className="hobbies-hub__card-list-thumb"
              style={{
                backgroundImage: `url("${withMediaAccess(coverUrl)}")`,
              }}
            />
          ) : null}
          <span className="hobbies-hub__card-brand">
            {brand.mark ? (
              <img
                src={withMediaAccess(brand.mark)}
                alt=""
                className="hobbies-hub__card-mark"
              />
            ) : null}
            {brand.logo ? (
              <img
                src={withMediaAccess(brand.logo)}
                alt=""
                className="hobbies-hub__card-logo"
              />
            ) : null}
            {showName || isList ? (
              <span className="hobbies-hub__card-name">{label}</span>
            ) : null}
          </span>
          <span className="hobbies-hub__card-meta">
            {status}
            {complete ? (
              <span
                className="hobbies-collection__complete-star"
                title="Collection complete"
                aria-label="Collection complete"
              >
                <IconStar />
              </span>
            ) : null}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="hobbies-hub__card-edit"
        title="Edit collection"
        aria-label={`Edit ${label}`}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
      >
        <IconPencil />
      </button>
    </div>
  );
}

function ArtPickButton({
  label,
  previewUrl,
  file,
  onPick,
  accept = "image/*",
}: {
  label: string;
  previewUrl: string | null;
  file: File | null;
  onPick: (file: File | null) => void;
  accept?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = objectUrl || previewUrl;
  const shownIsVideo =
    Boolean(file?.type.startsWith("video/")) ||
    /\.(mp4|webm|mov|m4v)(?:$|[?#])/i.test(shown || "");
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        className={`hobbies-collection-editor__icon${
          shown ? " hobbies-collection-editor__icon--filled" : ""
        }`}
        onClick={() => inputRef.current?.click()}
        aria-label={shown ? `Change ${label}` : `Add ${label}`}
      >
        {shown ? (
          <>
            {shownIsVideo ? (
              <video src={shown} muted playsInline preload="metadata" />
            ) : (
              <img src={shown} alt="" />
            )}
            <span className="hobbies-collection-editor__icon-overlay" aria-hidden>
              Change
            </span>
          </>
        ) : (
          <>
            <span className="hobbies-collection-editor__icon-plus" aria-hidden>
              +
            </span>
            <span className="hobbies-collection-editor__icon-caption">
              Add {label}
            </span>
          </>
        )}
      </button>
    </>
  );
}

function HobbyIdentityModal({
  target,
  onClose,
  onSaved,
  onDeleted,
}: {
  target: HubIdentityTarget;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  onDeleted?: () => void | Promise<void>;
}) {
  const existingCollection =
    target.kind === "collection"
      ? target.collection
      : target.collection ?? null;
  const [deletableId] = useState<number | null>(
    existingCollection?.id ?? null
  );
  const initialName =
    target.kind === "collection"
      ? target.collection.name
      : target.collection?.name || target.preset.label;
  const seedArts = ((): HobbyArtUrls & {
    mark?: string | null;
    logo?: string | null;
  } => {
    if (target.kind === "collection") {
      return {
        cover_url: target.collection.cover_url,
        landscape_url: target.collection.landscape_url,
        banner_url: target.collection.banner_url,
        portrait_url: target.collection.portrait_url,
        visualizer_url: target.collection.visualizer_url,
        canvas_url: target.collection.canvas_url,
        mark: target.collection.mark_icon_url,
        logo: target.collection.logo_url,
      };
    }
    if (target.kind === "preset") {
      return {
        cover_url: target.collection?.cover_url || target.preset.cover_url,
        landscape_url: target.collection?.landscape_url,
        banner_url: target.collection?.banner_url,
        portrait_url: target.collection?.portrait_url,
        visualizer_url: target.collection?.visualizer_url,
        canvas_url: target.collection?.canvas_url,
        mark: target.collection?.mark_icon_url || target.preset.icon_url,
        logo: target.collection?.logo_url || target.preset.logo_url,
      };
    }
    return {};
  })();

  const [name, setName] = useState(initialName);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [landscapeFile, setLandscapeFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [portraitFile, setPortraitFile] = useState<File | null>(null);
  const [visualizerFile, setVisualizerFile] = useState<File | null>(null);
  const [canvasFile, setCanvasFile] = useState<File | null>(null);
  const [previews, setPreviews] = useState({
    cover: hobbyRealArtUrl(seedArts.cover_url),
    icon: hobbyRealArtUrl(seedArts.mark),
    logo: hobbyRealArtUrl(seedArts.logo),
    landscape: hobbyRealArtUrl(seedArts.landscape_url),
    banner: hobbyRealArtUrl(seedArts.banner_url),
    portrait: hobbyRealArtUrl(seedArts.portrait_url),
    visualizer: hobbyRealArtUrl(seedArts.visualizer_url),
    canvas: hobbyRealArtUrl(seedArts.canvas_url),
  });
  const [busy, setBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolveCollectionId(): Promise<number> {
    if (target.kind === "collection") return target.collection.id;
    if (target.collection) return target.collection.id;
    const created = await ensureHobbyCollection(target.preset.id);
    return created.id;
  }

  async function save() {
    const title = name.trim();
    if (!title) {
      setError("Name is required");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await resolveCollectionId();
      const current =
        target.kind === "collection" ? target.collection : target.collection;
      if (!current || title !== current.name) {
        await updateHobbyCollection(id, { name: title });
      }
      await uploadHobbyArts(id, {
        cover: coverFile,
        icon: iconFile,
        logo: logoFile,
        landscape: landscapeFile,
        banner: bannerFile,
        portrait: portraitFile,
        visualizer: visualizerFile,
        canvas: canvasFile,
      });
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setDeleteBusy(true);
    setError(null);
    try {
      if (deletableId == null) {
        setError("Nothing to delete yet");
        return;
      }
      await deleteHobbyCollection(deletableId);
      await onDeleted?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleteBusy(false);
      setDeleteOpen(false);
    }
  }

  const isLinkedIdentity = Boolean(
    existingCollection?.linked || existingCollection?.media
  );
  const deleteBlurb =
    existingCollection?.media_backend === "records"
      ? "Delete this Records media collection, all music collection items, and the HobbyStack art folder."
      : existingCollection?.media || existingCollection?.linked
        ? "Remove this media collection card and its HobbyStack art folder. Module inventory may remain."
        : "Delete this collection, its items, and the HobbyStack art folder.";
  const canDelete = deletableId != null;

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-panel artist-admin-modal hobbies-collection-editor"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-panel-header">
          <h3>Edit collection</h3>
          <button type="button" className="modal-close-x" onClick={onClose}>
            ×
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <div className="artist-admin-form">
          <div className="hobbies-collection-editor__art-row">
            <ArtPickButton
              label="cover"
              previewUrl={
                previews.cover ? withMediaAccess(previews.cover) : null
              }
              file={coverFile}
              onPick={setCoverFile}
            />
            <ArtPickButton
              label="icon"
              previewUrl={
                previews.icon ? withMediaAccess(previews.icon) : null
              }
              file={iconFile}
              onPick={setIconFile}
            />
            <ArtPickButton
              label="logo"
              previewUrl={
                previews.logo ? withMediaAccess(previews.logo) : null
              }
              file={logoFile}
              onPick={setLogoFile}
            />
            <ArtPickButton
              label="background"
              previewUrl={
                previews.landscape
                  ? withMediaAccess(previews.landscape)
                  : null
              }
              file={landscapeFile}
              onPick={setLandscapeFile}
            />
            <ArtPickButton
              label="banner"
              previewUrl={
                previews.banner ? withMediaAccess(previews.banner) : null
              }
              file={bannerFile}
              onPick={setBannerFile}
            />
            <ArtPickButton
              label="portrait"
              previewUrl={
                previews.portrait ? withMediaAccess(previews.portrait) : null
              }
              file={portraitFile}
              onPick={setPortraitFile}
            />
            <ArtPickButton
              label="visualizer"
              previewUrl={
                previews.visualizer
                  ? withMediaAccess(previews.visualizer)
                  : null
              }
              file={visualizerFile}
              onPick={setVisualizerFile}
              accept="image/*,video/*"
            />
            <ArtPickButton
              label="canvas"
              previewUrl={
                previews.canvas ? withMediaAccess(previews.canvas) : null
              }
              file={canvasFile}
              onPick={setCanvasFile}
              accept="image/*,video/*"
            />
          </div>
          <div className="hobbies-collection-editor__name-row">
            <input
              className="hobbies-collection-editor__name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name of collection"
              aria-label="Name of collection"
              autoFocus
            />
          </div>
        </div>
        <div className="modal-actions-row">
          {canDelete ? (
            <button
              type="button"
              className="btn btn--danger"
              disabled={busy || deleteBusy}
              onClick={() => setDeleteOpen(true)}
            >
              Delete
            </button>
          ) : (
            <span className="modal-actions__spacer" />
          )}
          <span className="modal-actions__spacer" />
          <button
            type="button"
            className="btn"
            disabled={busy || deleteBusy}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
      {deleteOpen ? (
        <ConfirmDialog
          title="Delete collection?"
          message={deleteBlurb}
          confirmLabel={deleteBusy ? "Deleting…" : "Delete"}
          destructive
          busy={deleteBusy}
          onClose={() => {
            if (!deleteBusy) setDeleteOpen(false);
          }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </ModalPortal>
  );
}

function HobbyCollectionEditorModal({
  mode,
  collection,
  focusField = null,
  nsfwUnlocked = false,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  collection: HobbyCollection | null;
  focusField?: string | null;
  nsfwUnlocked?: boolean;
  onClose: () => void;
  onSaved: (col: HobbyCollection | null) => void | Promise<void>;
}) {
  const [catalog, setCatalog] = useState<HobbyFieldCatalogEntry[]>([]);
  const [name, setName] = useState(collection?.name || "");
  const [modeKind, setModeKind] = useState<"local" | "media">(() =>
    collection?.media || collection?.linked ? "media" : "local"
  );
  const [mediaModule, setMediaModule] = useState(
    () =>
      collection?.media_module ||
      collection?.link_module ||
      "music"
  );
  const [viewKind, setViewKind] = useState<"catalog" | "gallery">(() =>
    (collection?.view_kind === "gallery" ||
    collection?.link_tab === "merch"
      ? "gallery"
      : "catalog")
  );
  const [mediaFields, setMediaFields] = useState<Set<string>>(() => {
    const mod =
      collection?.media_module || collection?.link_module || "music";
    const existing = collection?.fields || [];
    if (existing.length) return new Set(existing);
    return defaultMediaCatalogSelection(mod);
  });
  const [sourceFolder, setSourceFolder] = useState(() => {
    const existing = (collection?.source_folder || "").trim();
    if (existing) return existing;
    const mod = (
      collection?.media_module ||
      collection?.link_module ||
      "music"
    ).toLowerCase();
    return mod === "music" ? "Souvenirs" : "";
  });
  const [collectionPrivate, setCollectionPrivate] = useState(() =>
    Boolean(collection?.private)
  );
  // Legacy linked targets kept for one release of edit-compat (maps into media).
  const [linkModules, setLinkModules] = useState<HobbyLinkTargetModule[]>([]);
  const [linkTargetsError, setLinkTargetsError] = useState<string | null>(null);
  const [linkTargetsLoading, setLinkTargetsLoading] = useState(false);
  const [linkModule, setLinkModule] = useState(
    () => collection?.link_module || ""
  );
  const [linkTab, setLinkTab] = useState(() => collection?.link_tab || "");
  const [limited, setLimited] = useState(() => Boolean(collection?.limited));
  const [metaYear, setMetaYear] = useState(() =>
    collection?.year != null ? String(collection.year) : ""
  );
  const [metaBrand, setMetaBrand] = useState(() => collection?.brand || "");
  const [metaTheme, setMetaTheme] = useState(() => collection?.theme || "");
  const [metaTotal, setMetaTotal] = useState(() =>
    collection?.collection_total != null && collection.collection_total > 0
      ? String(collection.collection_total)
      : ""
  );
  const [metaItemsList, setMetaItemsList] = useState(() =>
    (collection?.items_list?.length
      ? collection.items_list
      : collection?.missing || []
    ).join(", ")
  );
  const [metaMissing, setMetaMissing] = useState(() =>
    (collection?.missing || []).join(", ")
  );
  const [metaDuplicates, setMetaDuplicates] = useState(() =>
    (collection?.duplicates || []).join(", ")
  );
  const metaMissingRef = useRef<HTMLTextAreaElement>(null);
  const [metaShop, setMetaShop] = useState(() => collection?.shop_url || "");
  const [metaTutorial, setMetaTutorial] = useState(
    () => collection?.tutorial_url || ""
  );
  const [pdfEnabled, setPdfEnabled] = useState(() =>
    Boolean(collection?.pdf_enabled)
  );
  const [collectedEnabled, setCollectedEnabled] = useState(() =>
    Boolean(
      !collection ||
        collection.fields?.includes("items_collected") ||
        collection.limited
    )
  );
  const [completionEnabled, setCompletionEnabled] = useState(() =>
    Boolean(
      !collection ||
        collection.fields?.includes("completion_pct") ||
        collection.limited
    )
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [customFields, setCustomFields] = useState<HobbyCustomFieldDef[]>(
    () => collection?.custom_fields || []
  );
  const [newCustomLabel, setNewCustomLabel] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [landscapeFile, setLandscapeFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [portraitFile, setPortraitFile] = useState<File | null>(null);
  const [visualizerFile, setVisualizerFile] = useState<File | null>(null);
  const [canvasFile, setCanvasFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [franchiseOptions, setFranchiseOptions] = useState<string[]>([]);
  const [franchiseOpen, setFranchiseOpen] = useState(false);
  const preLimitedSelectedRef = useRef<Set<string> | null>(null);
  const mediaMode = modeKind === "media";
  /** @deprecated alias — mediaMode replaced linked inventories. */
  const linkedMode = mediaMode;
  const mediaCatalogColumns = useMemo(
    () => mediaCatalogColumnsForModule(mediaModule),
    [mediaModule]
  );

  useEffect(() => {
    let cancelled = false;
    void fetchHobbyFieldCatalog().then((data) => {
      if (cancelled) return;
      const fields = data.fields || [];
      setCatalog(fields);
      if (mode === "create") {
        setSelected(
          new Set(data.default_fields || fields.filter((f) => f.default_on).map((f) => f.key))
        );
      } else if (collection) {
        setSelected(new Set(collection.fields || []));
        setCustomFields(collection.custom_fields || []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mode, collection]);

  useEffect(() => {
    if (!mediaMode) return;
    setLinkTargetsLoading(false);
    setLinkTargetsError(null);
    setLinkModules([]);
  }, [mediaMode]);

  useEffect(() => {
    if (!mediaMode || viewKind !== "catalog") return;
    const allowed = new Set(mediaCatalogColumns.map((c) => c.key));
    setMediaFields((prev) => {
      const next = new Set([...prev].filter((k) => allowed.has(k)));
      if (!next.size) {
        for (const c of mediaCatalogColumns) next.add(c.key);
      } else if (!next.has("title") && allowed.has("title")) {
        next.add("title");
      }
      return next;
    });
  }, [mediaMode, viewKind, mediaCatalogColumns]);

  function toggleMediaField(key: string) {
    setMediaFields((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (key === "title") return prev;
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  useEffect(() => {
    if (!limited) {
      setFranchiseOpen(false);
      return;
    }
    let cancelled = false;
    void fetchHobbyFranchiseOptions()
      .then((res) => {
        if (!cancelled) setFranchiseOptions(res.options || []);
      })
      .catch(() => {
        if (!cancelled) setFranchiseOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [limited]);

  useEffect(() => {
    if (focusField !== "missing" || !limited) return;
    const t = window.setTimeout(() => {
      metaMissingRef.current?.focus();
      metaMissingRef.current?.select();
    }, 50);
    return () => window.clearTimeout(t);
  }, [focusField, limited]);

  const franchiseSuggestions = useMemo(() => {
    const q = metaTheme.trim().toLowerCase();
    if (!q) return [];
    return franchiseOptions
      .filter((opt) => opt.toLowerCase().includes(q))
      .slice(0, 12);
  }, [franchiseOptions, metaTheme]);

  const sortedCatalog = useMemo(() => {
    const rank = new Map(
      COLUMN_PICKER_ORDER.map((key, i) => [key, i] as const)
    );
    return [...catalog].sort((a, b) => {
      const ra = rank.get(a.key as (typeof COLUMN_PICKER_ORDER)[number]);
      const rb = rank.get(b.key as (typeof COLUMN_PICKER_ORDER)[number]);
      if (ra != null && rb != null) return ra - rb;
      if (ra != null) return -1;
      if (rb != null) return 1;
      return a.key.localeCompare(b.key);
    });
  }, [catalog]);

  function setLimitedOn(on: boolean) {
    if (!on && limited) {
      setMetaYear("");
      setMetaBrand("");
      setMetaTheme("");
      setMetaTotal("");
      setMetaItemsList("");
      setMetaMissing("");
      setMetaDuplicates("");
      setMetaShop("");
      setMetaTutorial("");
      setPdfEnabled(false);
      setCollectedEnabled(false);
      setCompletionEnabled(false);
      const restored = preLimitedSelectedRef.current;
      if (restored) {
        setSelected(new Set(restored));
        preLimitedSelectedRef.current = null;
      }
    }
    setLimited(on);
    if (on) {
      preLimitedSelectedRef.current = new Set(selected);
      setSelected(new Set(["image", "quantity", "title"]));
      setCollectedEnabled(true);
      setCompletionEnabled(true);
      setPdfEnabled(false);
    }
  }

  function toggleField(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return applyComputedFieldDeps(next, catalog);
    });
  }

  function addCustomColumn() {
    const label = newCustomLabel.trim();
    if (!label) return;
    const key = `custom_${label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 32) || "field"}`;
    let unique = key;
    let n = 2;
    const used = new Set([
      ...catalog.map((f) => f.key),
      ...customFields.map((f) => f.key),
    ]);
    while (used.has(unique)) {
      unique = `${key}_${n}`.slice(0, 48);
      n += 1;
    }
    setCustomFields((prev) => [...prev, { key: unique, label }]);
    setSelected((prev) => new Set(prev).add(unique));
    setNewCustomLabel("");
  }

  async function save(allowMissingConflicts = false) {
    const title = name.trim();
    if (!title) {
      setError("Name is required");
      return;
    }
    if (mediaMode) {
      if (!mediaModule) {
        setError("Select a media module");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        let saved: HobbyCollection;
        if (mode === "create") {
          saved = await createHobbyCustomCollection({
            name: title,
            is_media: true,
            media_module: mediaModule,
            view_kind: viewKind,
            fields:
              viewKind === "catalog" ? [...mediaFields] : undefined,
            source_folder:
              viewKind === "gallery" ? sourceFolder.trim() || null : null,
            private: nsfwUnlocked ? collectionPrivate : false,
            cover: coverFile,
            markIcon: iconFile,
            logo: logoFile,
            landscape: landscapeFile,
            banner: bannerFile,
            portrait: portraitFile,
            visualizer: visualizerFile,
            canvas: canvasFile,
          });
        } else if (collection) {
          saved = await updateHobbyCollection(collection.id, { name: title });
          saved =
            (await uploadHobbyArts(collection.id, {
              cover: coverFile,
              icon: iconFile,
              logo: logoFile,
              landscape: landscapeFile,
              banner: bannerFile,
              portrait: portraitFile,
              visualizer: visualizerFile,
              canvas: canvasFile,
            })) || saved;
        } else {
          throw new Error("Missing collection");
        }
        await onSaved(saved);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    let totalValue: number | null = null;
    const itemsListTags = limited ? splitTags(metaItemsList) : [];
    const missingTags =
      limited
        ? mode === "create"
          ? itemsListTags
          : splitTags(metaMissing)
        : [];
    if (limited) {
      const n = Number.parseInt(metaTotal.trim(), 10);
      if (!Number.isFinite(n) || n <= 0) {
        setError("Total must be a positive whole number");
        return;
      }
      if (missingTags.length > n) {
        setError(`Missing (${missingTags.length}) cannot exceed Total (${n})`);
        return;
      }
      totalValue = n;
    }
    setBusy(true);
    setError(null);
    try {
      const fields = [
        ...catalog.map((f) => f.key).filter((k) => {
          if (!selected.has(k)) return false;
          if (
            limited &&
            (LIMITED_META_KEYS.has(k) ||
              k === "items_collected" ||
              k === "completion_pct")
          ) {
            return false;
          }
          return true;
        }),
        ...customFields.map((f) => f.key).filter((k) => selected.has(k)),
      ];
      if (limited) {
        if (collectedEnabled && !fields.includes("items_collected")) {
          fields.push("items_collected");
        }
        if (completionEnabled && !fields.includes("completion_pct")) {
          fields.push("completion_pct");
        }
        if (pdfEnabled && !fields.includes("pdf_url")) fields.push("pdf_url");
      }
      const customPayload = customFields.filter((f) => selected.has(f.key));
      const meta = limited
        ? {
            year: metaYear.trim() ? Number.parseInt(metaYear.trim(), 10) : null,
            brand: metaBrand.trim() || null,
            theme: metaTheme.trim() || null,
            items_list: itemsListTags,
            missing: missingTags,
            duplicates: splitTags(metaDuplicates),
            shop_url: metaShop.trim() || null,
            tutorial_url: metaTutorial.trim() || null,
          }
        : null;
      let saved: HobbyCollection;
      if (mode === "create") {
        saved = await createHobbyCustomCollection({
          name: title,
          fields,
          custom_fields: customPayload,
          limited,
          collection_total: totalValue,
          meta,
          pdf_enabled: pdfEnabled,
          allow_missing_item_conflicts: allowMissingConflicts,
          cover: coverFile,
          markIcon: iconFile,
          logo: logoFile,
          landscape: landscapeFile,
          banner: bannerFile,
          portrait: portraitFile,
          visualizer: visualizerFile,
          canvas: canvasFile,
        });
      } else if (collection) {
        saved = await updateHobbyCollection(collection.id, {
          name: title,
          fields,
          custom_fields: customPayload,
          set_fields: true,
          limited,
          collection_total: totalValue,
          set_collection_total: true,
          meta,
          set_meta: true,
          pdf_enabled: pdfEnabled,
          allow_missing_item_conflicts: allowMissingConflicts,
        });
        saved =
          (await uploadHobbyArts(collection.id, {
            cover: coverFile,
            icon: iconFile,
            logo: logoFile,
            landscape: landscapeFile,
            banner: bannerFile,
            portrait: portraitFile,
            visualizer: visualizerFile,
            canvas: canvasFile,
          })) || saved;
      } else {
        throw new Error("Missing collection");
      }
      await onSaved(saved);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (
        !allowMissingConflicts &&
        /Missing tags match existing items/i.test(msg)
      ) {
        const ok = window.confirm(
          `${msg}\n\nRemove those tags from Missing and save?`
        );
        if (ok) {
          await save(true);
          return;
        }
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  const existingCover = hobbyRealArtUrl(collection?.cover_url);
  const existingMark = hobbyRealArtUrl(collection?.mark_icon_url);
  const existingLogo = hobbyRealArtUrl(collection?.logo_url);
  const existingLandscape = hobbyRealArtUrl(collection?.landscape_url);
  const existingBanner = hobbyRealArtUrl(collection?.banner_url);
  const existingPortrait = hobbyRealArtUrl(collection?.portrait_url);
  const existingVisualizer = hobbyRealArtUrl(collection?.visualizer_url);
  const existingCanvas = hobbyRealArtUrl(collection?.canvas_url);

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-panel artist-admin-modal hobbies-collection-editor"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-panel-header">
          <h3>{mode === "create" ? "New collection" : "Edit collection"}</h3>
          {mode === "create" ? (
            <div
              className="hobbies-collection-editor__kind-toggle"
              role="group"
              aria-label="Collection type"
            >
              <button
                type="button"
                className={modeKind === "local" ? "is-active" : undefined}
                onClick={() => setModeKind("local")}
              >
                Hobbies
              </button>
              <button
                type="button"
                className={modeKind === "media" ? "is-active" : undefined}
                onClick={() => {
                  setModeKind("media");
                  setLimitedOn(false);
                }}
              >
                Media
              </button>
            </div>
          ) : null}
          <button type="button" className="modal-close-x" onClick={onClose}>
            ×
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <div className="artist-admin-form">
          <div className="hobbies-collection-editor__identity">
            <div className="hobbies-collection-editor__art-row">
              <ArtPickButton
                label="cover"
                previewUrl={
                  existingCover ? withMediaAccess(existingCover) : null
                }
                file={coverFile}
                onPick={setCoverFile}
              />
              <ArtPickButton
                label="icon"
                previewUrl={
                  existingMark ? withMediaAccess(existingMark) : null
                }
                file={iconFile}
                onPick={setIconFile}
              />
              <ArtPickButton
                label="logo"
                previewUrl={
                  existingLogo ? withMediaAccess(existingLogo) : null
                }
                file={logoFile}
                onPick={setLogoFile}
              />
              <ArtPickButton
                label="background"
                previewUrl={
                  existingLandscape
                    ? withMediaAccess(existingLandscape)
                    : null
                }
                file={landscapeFile}
                onPick={setLandscapeFile}
              />
              <ArtPickButton
                label="banner"
                previewUrl={
                  existingBanner ? withMediaAccess(existingBanner) : null
                }
                file={bannerFile}
                onPick={setBannerFile}
              />
              <ArtPickButton
                label="portrait"
                previewUrl={
                  existingPortrait ? withMediaAccess(existingPortrait) : null
                }
                file={portraitFile}
                onPick={setPortraitFile}
              />
              <ArtPickButton
                label="visualizer"
                previewUrl={
                  existingVisualizer
                    ? withMediaAccess(existingVisualizer)
                    : null
                }
                file={visualizerFile}
                onPick={setVisualizerFile}
                accept="image/*,video/*"
              />
              <ArtPickButton
                label="canvas"
                previewUrl={
                  existingCanvas ? withMediaAccess(existingCanvas) : null
                }
                file={canvasFile}
                onPick={setCanvasFile}
                accept="image/*,video/*"
              />
            </div>
            <div className="hobbies-collection-editor__name-row">
              <input
                className="hobbies-collection-editor__name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name of collection"
                aria-label="Name of collection"
                autoFocus
              />
              {!linkedMode ? (
                <label className="ms-checkbox hobbies-collection-editor__limited-check">
                  <input
                    type="checkbox"
                    checked={limited}
                    onChange={(e) => setLimitedOn(e.target.checked)}
                  />
                  <span className="ms-checkbox__box" aria-hidden="true" />
                  <span className="ms-checkbox__label hobbies-collection-editor__limited-label">
                    <span>Limited</span>
                    <span>collection</span>
                  </span>
                </label>
              ) : null}
            </div>
          </div>
          {mediaMode ? (
            <fieldset className="hobbies-collection-editor__fields hobbies-collection-editor__link-targets">
              <div className="hobbies-collection-editor__media-field hobbies-collection-editor__media-field--inline">
                <FilterCombobox
                  label="Media module"
                  options={[...MEDIA_MODULE_OPTIONS]}
                  value={[
                    MEDIA_MODULE_LABEL[mediaModule] ||
                      MEDIA_MODULE_LABEL.music,
                  ]}
                  onChange={(next) => {
                    const label = next[0] || "Music";
                    const mod = MEDIA_MODULE_BY_LABEL[label] || "music";
                    setMediaModule(mod);
                    if (viewKind === "gallery" && mod === "music") {
                      setSourceFolder((prev) => prev.trim() || "Souvenirs");
                    }
                  }}
                  multiple={false}
                  inline
                  placeholder="Select…"
                />
              </div>
              <div className="hobbies-collection-editor__media-field hobbies-collection-editor__media-field--inline">
                <span className="hobbies-collection-editor__media-label">
                  View
                </span>
                <div
                  className="hobbies-collection-editor__kind-toggle"
                  role="group"
                  aria-label="Catalog or Gallery view"
                >
                  <button
                    type="button"
                    className={viewKind === "catalog" ? "is-active" : undefined}
                    onClick={() => setViewKind("catalog")}
                  >
                    Catalog
                  </button>
                  <button
                    type="button"
                    className={viewKind === "gallery" ? "is-active" : undefined}
                    onClick={() => {
                      setViewKind("gallery");
                      if (mediaModule === "music") {
                        setSourceFolder((prev) => prev.trim() || "Souvenirs");
                      }
                    }}
                  >
                    Gallery
                  </button>
                </div>
              </div>
              {viewKind === "catalog" ? (
                <fieldset className="hobbies-collection-editor__fields">
                  <legend>Columns</legend>
                  <div className="hobbies-collection-editor__grid">
                    {mediaCatalogColumns.map((f) => (
                      <label
                        key={f.key}
                        className="ms-checkbox hobbies-collection-editor__check"
                      >
                        <input
                          type="checkbox"
                          checked={mediaFields.has(f.key)}
                          disabled={f.key === "title"}
                          onChange={() => toggleMediaField(f.key)}
                        />
                        <span className="ms-checkbox__box" aria-hidden="true" />
                        <span className="ms-checkbox__label">{f.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <label className="hobbies-collection-editor__media-field hobbies-collection-editor__media-field--inline">
                  <span className="hobbies-collection-editor__media-label">
                    Source folder name
                  </span>
                  <input
                    className="hobbies-collection-editor__media-input"
                    value={sourceFolder}
                    onChange={(e) => setSourceFolder(e.target.value)}
                    placeholder="Souvenirs"
                    aria-label="Source folder name"
                  />
                </label>
              )}
              {nsfwUnlocked ? (
                <label className="ms-checkbox hobbies-collection-editor__private-check">
                  <input
                    type="checkbox"
                    checked={collectionPrivate}
                    onChange={(e) => setCollectionPrivate(e.target.checked)}
                  />
                  <span className="ms-checkbox__box" aria-hidden="true" />
                  <span className="ms-checkbox__label">Private</span>
                </label>
              ) : null}
            </fieldset>
          ) : null}
          {!linkedMode && limited ? (
            <div className="hobbies-collection-editor__meta">
              <div className="hobbies-item-modal__row">
                <label>
                  Year
                  <input
                    type="number"
                    value={metaYear}
                    onChange={(e) => setMetaYear(e.target.value)}
                    min={1000}
                    max={9999}
                  />
                </label>
                <label>
                  Brand
                  <input
                    value={metaBrand}
                    onChange={(e) => setMetaBrand(e.target.value)}
                  />
                </label>
              </div>
              <div className="hobbies-item-modal__row">
                <label className="hobbies-item-modal__franchise">
                  Franchise
                  <input
                    value={metaTheme}
                    onChange={(e) => {
                      setMetaTheme(e.target.value);
                      setFranchiseOpen(true);
                    }}
                    onFocus={() => setFranchiseOpen(true)}
                    onBlur={() => {
                      window.setTimeout(() => setFranchiseOpen(false), 150);
                    }}
                    autoComplete="off"
                  />
                  {franchiseOpen && franchiseSuggestions.length > 0 ? (
                    <ul
                      className="hobbies-item-modal__suggest"
                      role="listbox"
                    >
                      {franchiseSuggestions.map((opt) => (
                        <li key={opt}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setMetaTheme(opt);
                              setFranchiseOpen(false);
                            }}
                          >
                            {opt}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </label>
                <label>
                  Total
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={metaTotal}
                    onChange={(e) => setMetaTotal(e.target.value)}
                  />
                </label>
              </div>
              <label>
                Items list
                <textarea
                  value={metaItemsList}
                  onChange={(e) => setMetaItemsList(e.target.value)}
                  rows={2}
                  placeholder="Add comma-separated values"
                />
              </label>
              {mode === "edit" ? (
                <div className="hobbies-item-modal__row">
                  <label>
                    Missing
                    <textarea
                      ref={metaMissingRef}
                      value={metaMissing}
                      onChange={(e) => setMetaMissing(e.target.value)}
                      rows={2}
                      placeholder="Add comma-separated values"
                    />
                  </label>
                  <label>
                    Duplicates
                    <textarea
                      value={metaDuplicates}
                      onChange={(e) => setMetaDuplicates(e.target.value)}
                      rows={2}
                      placeholder="Add comma-separated values"
                    />
                  </label>
                </div>
              ) : (
                <label>
                  Duplicates
                  <textarea
                    value={metaDuplicates}
                    onChange={(e) => setMetaDuplicates(e.target.value)}
                    rows={2}
                    placeholder="Add comma-separated values"
                  />
                </label>
              )}
              <div className="hobbies-item-modal__row">
                <label>
                  Shop
                  <input
                    value={metaShop}
                    onChange={(e) => setMetaShop(e.target.value)}
                  />
                </label>
                <label>
                  Tutorial
                  <input
                    value={metaTutorial}
                    onChange={(e) => setMetaTutorial(e.target.value)}
                  />
                </label>
              </div>
              <div className="hobbies-collection-editor__auto-row">
                <span className="hobbies-collection-editor__auto-label">
                  Auto values:
                </span>
                <label className="ms-checkbox hobbies-collection-editor__check">
                  <input
                    type="checkbox"
                    checked={collectedEnabled}
                    onChange={(e) => setCollectedEnabled(e.target.checked)}
                  />
                  <span className="ms-checkbox__box" aria-hidden="true" />
                  <span className="ms-checkbox__label">Collected</span>
                </label>
                <label className="ms-checkbox hobbies-collection-editor__check">
                  <input
                    type="checkbox"
                    checked={completionEnabled}
                    onChange={(e) => setCompletionEnabled(e.target.checked)}
                  />
                  <span className="ms-checkbox__box" aria-hidden="true" />
                  <span className="ms-checkbox__label">Complete %</span>
                </label>
                <label className="ms-checkbox hobbies-collection-editor__check">
                  <input
                    type="checkbox"
                    checked={pdfEnabled}
                    onChange={(e) => setPdfEnabled(e.target.checked)}
                  />
                  <span className="ms-checkbox__box" aria-hidden="true" />
                  <span className="ms-checkbox__label">PDF</span>
                </label>
              </div>
            </div>
          ) : null}
          {!linkedMode ? (
            <fieldset className="hobbies-collection-editor__fields">
              <legend>Columns</legend>
              <div className="hobbies-collection-editor__grid">
                {sortedCatalog.map((f) => {
                  if (
                    limited &&
                    (LIMITED_META_KEYS.has(f.key) ||
                      f.key === "items_collected" ||
                      f.key === "completion_pct")
                  ) {
                    return null;
                  }
                  return (
                  <label
                    key={f.key}
                    className="ms-checkbox hobbies-collection-editor__check"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(f.key)}
                      onChange={() => toggleField(f.key)}
                    />
                    <span className="ms-checkbox__box" aria-hidden="true" />
                    <span className="ms-checkbox__label">
                      {FIELD_LABELS[f.key] || f.label}
                      {f.computed && !limited ? " (auto)" : ""}
                    </span>
                  </label>
                );
                })}
                {customFields.map((f) => (
                  <label
                    key={f.key}
                    className="ms-checkbox hobbies-collection-editor__check"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(f.key)}
                      onChange={() => toggleField(f.key)}
                    />
                    <span className="ms-checkbox__box" aria-hidden="true" />
                    <span className="ms-checkbox__label">{f.label}</span>
                  </label>
                ))}
                <div className="hobbies-collection-editor__add-custom">
                  <input
                    value={newCustomLabel}
                    onChange={(e) => setNewCustomLabel(e.target.value)}
                    placeholder="New column"
                    aria-label="New column name"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomColumn();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="hobbies-collection-editor__add-btn"
                    onClick={addCustomColumn}
                    disabled={!newCustomLabel.trim()}
                    title="Add column"
                    aria-label="Add column"
                  >
                    ✓
                  </button>
                </div>
              </div>
            </fieldset>
          ) : null}
        </div>
        <div className="modal-actions-row">
          <span className="modal-actions__spacer" />
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}

type FranchiseMediaType =
  | "hobbies"
  | "music"
  | "series"
  | "movies"
  | "books"
  | "games";

type FranchiseMediaItem = {
  id: string;
  title?: string | null;
  subtitle?: string | null;
  year?: string | null;
  collection_id?: number;
  collection_name?: string;
  cover_url?: string | null;
};

function mediaBackendOf(col: HobbyCollection): string {
  const back = (col.media_backend || "").toLowerCase();
  if (back) return back;
  const tab = (col.link_tab || "").toLowerCase();
  if (tab === "collection") return "records";
  if (tab === "merch") return "merch";
  if (tab === "physical" || tab === "collections") return "ownership";
  const mod = (col.media_module || col.link_module || "").toLowerCase();
  const kind = (col.view_kind || "").toLowerCase();
  if (mod === "music" && kind === "gallery") return "merch";
  if (mod === "music" && (kind === "catalog" || col.media)) return "records";
  if (
    ["movies", "series", "books", "games"].includes(mod) &&
    (kind === "catalog" || col.media)
  ) {
    return "ownership";
  }
  return "";
}

function HobbyMediaCollectionView({
  collection,
  isAdmin,
  nsfwUnlocked,
  onRegisterMenu,
  onOpenArtist,
  onOpenMusicRelease,
  onOpenShow,
  onOpenPhysicalItem,
  onEdit,
  onDeleted,
  onChanged,
}: {
  collection: HobbyCollection;
  isAdmin: boolean;
  nsfwUnlocked: boolean;
  onRegisterMenu: (menu: HobbyCollectionMenu | null) => void;
  onOpenArtist?: (bandId: number) => void;
  onOpenMusicRelease?: (bandId: number, releaseId: string) => void;
  onOpenShow?: (item: MerchItem) => void;
  onOpenPhysicalItem?: (item: PhysicalOwnershipItem) => void;
  onEdit: () => void;
  onDeleted: () => void;
  onChanged: () => void;
}) {
  const backend = mediaBackendOf(collection);
  const mod = (
    collection.media_module ||
    collection.link_module ||
    ""
  ).toLowerCase();
  const ownershipMod = (
    ["movies", "series", "books", "games"].includes(mod) ? mod : null
  ) as LeafOwnershipModule | null;
  const coverSrc = hobbyRealArtUrl(collection.cover_url);
  const titleBrand = hobbyBrandArt({
    mark_icon_url: collection.mark_icon_url,
    logo_url: collection.logo_url,
  });
  const coverRef = useRef<HTMLInputElement>(null);
  const recordsApiRef = useRef<CollectionBrowseApi | null>(null);
  const merchApiRef = useRef<MerchBrowseApi | null>(null);
  const physicalApiRef = useRef<PhysicalCollectionBrowseApi | null>(null);
  const [itemCount, setItemCount] = useState(collection.item_count ?? 0);
  const [clearMode, setClearMode] = useState(false);
  const [privateBusy, setPrivateBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const showPrivateToggle = isAdmin && nsfwUnlocked;

  useEffect(() => {
    setItemCount(collection.item_count ?? 0);
  }, [collection.id, collection.item_count]);

  const runDeleteCollection = useCallback(() => {
    setDeleteConfirmOpen(true);
  }, []);

  const confirmDeleteCollection = useCallback(() => {
    setDeleteBusy(true);
    void deleteHobbyCollection(collection.id)
      .then(() => {
        onChanged();
        onDeleted();
      })
      .catch((err) => {
        window.alert(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        setDeleteBusy(false);
        setDeleteConfirmOpen(false);
      });
  }, [collection.id, onChanged, onDeleted]);

  const runPrivateChange = useCallback(
    (next: boolean) => {
      setPrivateBusy(true);
      void updateHobbyCollection(collection.id, { private: next })
        .then(() => onChanged())
        .catch((err) => {
          window.alert(err instanceof Error ? err.message : String(err));
        })
        .finally(() => setPrivateBusy(false));
    },
    [collection.id, onChanged]
  );

  useEffect(() => {
    onRegisterMenu({
      onAdd:
        backend === "records"
          ? () => recordsApiRef.current?.openManual()
          : undefined,
      onImport:
        backend === "records"
          ? () => recordsApiRef.current?.importExcel()
          : backend === "ownership"
            ? () => physicalApiRef.current?.importExcel()
            : undefined,
      onExport: () => {
        if (backend === "records") recordsApiRef.current?.exportExcel();
        else if (backend === "merch") merchApiRef.current?.exportExcel();
        else if (backend === "ownership") physicalApiRef.current?.exportExcel();
      },
      onDeleteItems:
        backend === "records"
          ? () => {
              if (clearMode) recordsApiRef.current?.cancelClearMode();
              else recordsApiRef.current?.startClearMode();
            }
          : undefined,
      deleteItemsActive: clearMode,
      onDelete: runDeleteCollection,
      privateChecked: showPrivateToggle ? Boolean(collection.private) : null,
      privateBusy,
      onPrivateChange: runPrivateChange,
    });
    return () => onRegisterMenu(null);
  }, [
    onRegisterMenu,
    backend,
    clearMode,
    runDeleteCollection,
    runPrivateChange,
    showPrivateToggle,
    collection.private,
    privateBusy,
  ]);

  const mediaIdentity = (
    <div className="hobbies-collection__toolbar hobbies-collection__toolbar--under-filters">
      <div className="hobbies-collection__identity">
        <button
          type="button"
          className="hobbies-collection__icon-btn"
          title="Change cover"
          onClick={() => coverRef.current?.click()}
        >
          {coverSrc ? (
            <img
              src={withMediaAccess(coverSrc)}
              alt=""
              className="hobbies-collection__icon"
            />
          ) : (
            <span
              className="hobbies-collection__icon hobbies-collection__icon--empty"
              aria-hidden
            />
          )}
          <span className="hobbies-collection__icon-edit" aria-hidden>
            <IconPencil />
          </span>
        </button>
        <input
          ref={coverRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            void uploadHobbyCollectionArt(collection.id, file, "cover").then(
              () => onChanged()
            );
            e.target.value = "";
          }}
        />
        <div className="hobbies-collection__title-block">
          <div className="hobbies-collection__title-row">
            <h2 className="hobbies-collection__title">
              {titleBrand.mark ? (
                <img
                  src={withMediaAccess(titleBrand.mark)}
                  alt=""
                  className="hobbies-collection__title-mark"
                />
              ) : null}
              {titleBrand.logo ? (
                <img
                  src={withMediaAccess(titleBrand.logo)}
                  alt={collection.name}
                  className="hobbies-collection__title-logo"
                />
              ) : (
                <span className="hobbies-collection__title-text">
                  {collection.name}
                </span>
              )}
              {collection.private ? (
                <span className="hobbies-collection__private-badge">
                  Private
                </span>
              ) : null}
            </h2>
            <div
              className="hobbies-collection__title-art"
              aria-label="Edit collection"
            >
              <button
                type="button"
                className="hobbies-collection__title-art-btn"
                title="Edit collection"
                aria-label="Edit collection"
                onClick={(e) => {
                  onEdit();
                  (e.currentTarget as HTMLButtonElement).blur();
                }}
              >
                <IconPencil />
              </button>
            </div>
          </div>
          <div className="hobbies-collection__info-strip">
            <span>
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="hobbies-collection hobbies-media-collection">
      {backend === "records" ? (
        <CollectionBrowse
          key={`records-${collection.id}`}
          isAdmin={isAdmin}
          manageApiRef={recordsApiRef}
          belowFilters={mediaIdentity}
          onOpenArtist={(id) => onOpenArtist?.(id)}
          onOpenRelease={(bandId, releaseId) =>
            onOpenMusicRelease?.(bandId, releaseId)
          }
          onInventoryChange={(hasItems, total) => {
            if (typeof total === "number") setItemCount(total);
            else if (!hasItems) setItemCount(0);
          }}
          onClearModeChange={setClearMode}
        />
      ) : null}

      {backend === "merch" ? (
        <MerchBrowse
          key={`merch-${collection.id}`}
          isAdmin={isAdmin}
          manageApiRef={merchApiRef}
          belowFilters={mediaIdentity}
          onOpenArtist={(id) => onOpenArtist?.(id)}
          onOpenShow={onOpenShow}
          onInventoryChange={setItemCount}
        />
      ) : null}

      {backend === "ownership" && ownershipMod ? (
        <PhysicalCollectionBrowse
          key={`physical-${collection.id}-${ownershipMod}`}
          module={ownershipMod}
          isAdmin={isAdmin}
          manageApiRef={physicalApiRef}
          belowFilters={mediaIdentity}
          unitNoun={
            ownershipMod === "movies"
              ? "film"
              : ownershipMod === "series"
                ? "show"
                : ownershipMod === "books"
                  ? "book"
                  : "game"
          }
          onOpenItem={(item) => onOpenPhysicalItem?.(item)}
          onInventoryChange={setItemCount}
        />
      ) : null}

      {!backend ||
      (backend === "ownership" && !ownershipMod) ||
      (backend !== "records" &&
        backend !== "merch" &&
        backend !== "ownership") ? (
        <p className="muted">This media collection has no browseable inventory yet.</p>
      ) : null}

      {deleteConfirmOpen ? (
        <ConfirmDialog
          title="Delete collection?"
          message={
            backend === "records"
              ? "Delete this Records media collection, all music collection items, and the HobbyStack art folder."
              : "Remove this media collection card and its HobbyStack art folder. Module inventory may remain."
          }
          confirmLabel={deleteBusy ? "Deleting…" : "Delete"}
          destructive
          busy={deleteBusy}
          onClose={() => {
            if (!deleteBusy) setDeleteConfirmOpen(false);
          }}
          onConfirm={() => void confirmDeleteCollection()}
        />
      ) : null}
    </div>
  );
}

const FRANCHISE_MEDIA_MODULES: Exclude<FranchiseMediaType, "hobbies">[] = [
  "music",
  "series",
  "movies",
  "books",
  "games",
];

function HobbyFranchisesView({
  onOpenCollection,
}: {
  onOpenCollection: (id: number) => void;
}) {
  const [mediaOptions, setMediaOptions] = useState<FranchiseMediaType[]>([
    "hobbies",
  ]);
  const [mediaType, setMediaType] = useState<FranchiseMediaType>("hobbies");
  const [themes, setThemes] = useState<{ theme: string; item_count: number }[]>(
    []
  );
  const [selectedTheme, setSelectedTheme] = useState<string>("");
  const [items, setItems] = useState<HobbyItem[]>([]);
  const [mediaItems, setMediaItems] = useState<FranchiseMediaItem[]>([]);
  const [loadingThemes, setLoadingThemes] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [sort, setSort] = useState<SortState>({ col: "title", dir: "asc" });
  const [error, setError] = useState<string | null>(null);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [openFilter, setOpenFilter] = useState<"media" | "subject" | null>(
    null
  );
  const [hoverPreview, setHoverPreview] = useState<{
    url: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!openFilter) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest(".collection-browse__filter-item")) return;
      setOpenFilter(null);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [openFilter]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      FRANCHISE_MEDIA_MODULES.map((mod) =>
        fetchMediaFranchiseSubjects(mod)
          .then((data) => ({
            mod,
            n: (data.subjects || []).length,
          }))
          .catch(() => ({ mod, n: 0 }))
      )
    ).then((rows) => {
      if (cancelled) return;
      const available: FranchiseMediaType[] = [
        "hobbies",
        ...rows.filter((r) => r.n > 0).map((r) => r.mod),
      ];
      setMediaOptions(available);
      setMediaType((prev) => (available.includes(prev) ? prev : "hobbies"));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingThemes(true);
    setError(null);
    setSelectedTheme("");
    setItems([]);
    setMediaItems([]);
    if (mediaType === "hobbies") {
      void fetchHobbyThemes()
        .then((data) => {
          if (cancelled) return;
          const list = data.themes || [];
          setThemes(list);
          setSelectedTheme(list[0]?.theme || "");
        })
        .catch((e) => {
          if (!cancelled) {
            setError(e instanceof Error ? e.message : String(e));
            setThemes([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingThemes(false);
        });
    } else {
      void fetchMediaFranchiseSubjects(mediaType)
        .then((data) => {
          if (cancelled) return;
          const list = (data.subjects || []).map((s) => ({
            theme: s.label,
            item_count: s.item_count,
          }));
          setThemes(list);
          setSelectedTheme(list[0]?.theme || "");
        })
        .catch((e) => {
          if (!cancelled) {
            setError(e instanceof Error ? e.message : String(e));
            setThemes([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingThemes(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [mediaType]);

  useEffect(() => {
    if (!selectedTheme) {
      setItems([]);
      setMediaItems([]);
      return;
    }
    let cancelled = false;
    setLoadingItems(true);
    if (mediaType === "hobbies") {
      void fetchHobbyThemeItems(selectedTheme)
        .then((data) => {
          if (!cancelled) {
            setItems(data.items || []);
            setMediaItems([]);
          }
        })
        .catch(() => {
          if (!cancelled) setItems([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingItems(false);
        });
    } else {
      void fetchMediaFranchiseItems(mediaType, selectedTheme)
        .then((data) => {
          if (!cancelled) {
            setItems([]);
            setMediaItems(data.items || []);
          }
        })
        .catch(() => {
          if (!cancelled) setMediaItems([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingItems(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [selectedTheme, mediaType]);

  const sortedItems = useMemo(() => {
    const list = [...items];
    const mul = sort.dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const va = themesCellSortValue(a, sort.col);
      const vb = themesCellSortValue(b, sort.col);
      if (typeof va === "number" && typeof vb === "number") {
        if (va === vb) return 0;
        return va < vb ? -mul : mul;
      }
      return (
        String(va).localeCompare(String(vb), undefined, {
          sensitivity: "base",
          numeric: true,
        }) * mul
      );
    });
    return list;
  }, [items, sort]);

  const sortedMediaItems = useMemo(() => {
    const list = [...mediaItems];
    const mul = sort.dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const col = sort.col;
      const va =
        col === "image"
          ? a.cover_url
            ? 1
            : 0
          : col === "year"
            ? Number(a.year) || -Infinity
            : col === "collection"
              ? a.collection_name || ""
              : col === "detail"
                ? a.subtitle || ""
                : a.title || "";
      const vb =
        col === "image"
          ? b.cover_url
            ? 1
            : 0
          : col === "year"
            ? Number(b.year) || -Infinity
            : col === "collection"
              ? b.collection_name || ""
              : col === "detail"
                ? b.subtitle || ""
                : b.title || "";
      if (typeof va === "number" && typeof vb === "number") {
        if (va === vb) return 0;
        return va < vb ? -mul : mul;
      }
      return (
        String(va).localeCompare(String(vb), undefined, {
          sensitivity: "base",
          numeric: true,
        }) * mul
      );
    });
    return list;
  }, [mediaItems, sort]);

  function toggleSort(col: string) {
    setSort((prev) =>
      prev.col === col
        ? { col, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { col, dir: "asc" }
    );
  }

  function sortMark(col: string) {
    if (sort.col !== col) return "";
    return sort.dir === "asc" ? " ▲" : " ▼";
  }

  function showThumbPreview(
    e: ReactMouseEvent<HTMLElement>,
    url: string
  ) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const previewW = 260;
    const x =
      rect.right + 12 + previewW > window.innerWidth
        ? Math.max(8, rect.left - previewW - 12)
        : rect.right + 12;
    setHoverPreview({
      url: withMediaAccess(url),
      x,
      y: Math.max(8, rect.top),
    });
  }

  const selectedCount =
    themes.find((t) => t.theme === selectedTheme)?.item_count ?? 0;
  const subjectLabel = mediaType === "music" ? "Artist" : "Franchise";
  const mediaLabel = (id: FranchiseMediaType) =>
    id === "hobbies"
      ? "Hobbies"
      : id.charAt(0).toUpperCase() + id.slice(1);
  const itemCount =
    mediaType === "hobbies" ? selectedCount : mediaItems.length;
  const subjectSub =
    loadingThemes && !selectedTheme
      ? "Loading…"
      : selectedTheme ||
        (themes.length === 0 ? `No ${subjectLabel.toLowerCase()}s` : "Select");

  return (
    <div className="hobbies-collection hobbies-themes">
      <div className="artist-browse-sticky">
        <div
          className="sub-nav sub-nav--spread sub-nav--compact collection-browse__filterbar hobbies-themes__filterbar"
          aria-label="Franchise filters"
        >
          <div className="sub-nav-item-wrap collection-browse__filter-item">
            <button
              type="button"
              className={openFilter === "media" ? "active" : undefined}
              aria-haspopup="listbox"
              aria-expanded={openFilter === "media"}
              onClick={() =>
                setOpenFilter((cur) => (cur === "media" ? null : "media"))
              }
            >
              <span>Media</span>
              <span className="collection-browse__filter-sub">
                {mediaLabel(mediaType)}
              </span>
            </button>
            <FilterBarDropdown open={openFilter === "media"}>
              {mediaOptions.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    className={mediaType === id ? "active" : undefined}
                    onClick={() => {
                      setMediaType(id);
                      setOpenFilter(null);
                    }}
                  >
                    {mediaLabel(id)}
                  </button>
                </li>
              ))}
            </FilterBarDropdown>
          </div>
          <div className="sub-nav-item-wrap collection-browse__filter-item">
            <button
              type="button"
              className={
                openFilter === "subject" || selectedTheme ? "active" : undefined
              }
              aria-haspopup="listbox"
              aria-expanded={openFilter === "subject"}
              disabled={loadingThemes || themes.length === 0}
              onClick={() =>
                setOpenFilter((cur) => (cur === "subject" ? null : "subject"))
              }
            >
              <span>{subjectLabel}</span>
              <span className="collection-browse__filter-sub">{subjectSub}</span>
            </button>
            <FilterBarDropdown open={openFilter === "subject"}>
              {themes.map((t) => (
                <li key={t.theme}>
                  <button
                    type="button"
                    className={
                      selectedTheme === t.theme ? "active" : undefined
                    }
                    onClick={() => {
                      setSelectedTheme(t.theme);
                      setOpenFilter(null);
                    }}
                  >
                    {t.theme}
                    {mediaType === "hobbies" ? (
                      <span className="hobbies-themes__option-count">
                        {t.item_count}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </FilterBarDropdown>
          </div>
          {selectedTheme ? (
            <span className="hobbies-themes__theme-count hobbies-themes__filter-count">
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </span>
          ) : null}
        </div>
      </div>

      {error ? <p className="error hobbies-hub__status">{error}</p> : null}

      {mediaType !== "hobbies" ? (
        <div className="hobbies-collection__table-wrap">
          <table className="hobbies-collection__table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort("image")}
                  >
                    Image{sortMark("image")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort("title")}
                  >
                    Title{sortMark("title")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort("year")}
                  >
                    Year{sortMark("year")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort("collection")}
                  >
                    Collection{sortMark("collection")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort("detail")}
                  >
                    Detail{sortMark("detail")}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {loadingThemes || loadingItems ? (
                <tr>
                  <td colSpan={5} className="muted">
                    Loading…
                  </td>
                </tr>
              ) : !selectedTheme ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No items yet.
                  </td>
                </tr>
              ) : sortedMediaItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No collection items for this subject.
                  </td>
                </tr>
              ) : (
                sortedMediaItems.map((it) => {
                  const img = it.cover_url || null;
                  return (
                    <tr key={it.id} className="hobbies-collection__row">
                      <td>
                        {img ? (
                          <button
                            type="button"
                            className="hobbies-collection__thumb-btn"
                            onMouseEnter={(e) => showThumbPreview(e, img)}
                            onMouseLeave={() => setHoverPreview(null)}
                            onClick={() => {
                              setHoverPreview(null);
                              setViewerUrl(withMediaAccess(img));
                            }}
                            aria-label={`View ${it.title || "image"}`}
                          >
                            <img
                              src={withMediaAccess(img)}
                              alt=""
                              className="hobbies-collection__thumb"
                            />
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{it.title || "—"}</td>
                      <td>{it.year || "—"}</td>
                      <td>
                        {it.collection_id != null ? (
                          <button
                            type="button"
                            className="hobbies-themes__collection-link"
                            onClick={() =>
                              onOpenCollection(Number(it.collection_id))
                            }
                          >
                            {it.collection_name || "Collection"}
                          </button>
                        ) : (
                          it.collection_name || "—"
                        )}
                      </td>
                      <td className="muted">{it.subtitle || "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="hobbies-collection__table-wrap">
          <table className="hobbies-collection__table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort("image")}
                  >
                    Image{sortMark("image")}
                  </button>
                </th>
                {THEMES_TABLE_COLS.map((col) => (
                  <th key={col}>
                    <button
                      type="button"
                      className="hobbies-collection__sort-btn"
                      onClick={() => toggleSort(col)}
                    >
                      {FIELD_LABELS[col] || col}
                      {sortMark(col)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loadingThemes || loadingItems ? (
                <tr>
                  <td colSpan={THEMES_TABLE_COLS.length + 1} className="muted">
                    Loading…
                  </td>
                </tr>
              ) : !selectedTheme ? (
                <tr>
                  <td colSpan={THEMES_TABLE_COLS.length + 1} className="muted">
                    No items yet.
                  </td>
                </tr>
              ) : sortedItems.length === 0 ? (
                <tr>
                  <td colSpan={THEMES_TABLE_COLS.length + 1} className="muted">
                    No items for this franchise.
                  </td>
                </tr>
              ) : (
                sortedItems.map((it) => (
                  <tr
                    key={`${it.collection_id}-${it.id}`}
                    className="hobbies-collection__row"
                  >
                    <td>
                      {it.image ? (
                        <button
                          type="button"
                          className="hobbies-collection__thumb-btn"
                          onMouseEnter={(e) =>
                            showThumbPreview(e, String(it.image))
                          }
                          onMouseLeave={() => setHoverPreview(null)}
                          onClick={() => {
                            setHoverPreview(null);
                            setViewerUrl(
                              withMediaAccess(String(it.image))
                            );
                          }}
                          aria-label={`View ${it.title || "image"}`}
                        >
                          <img
                            src={withMediaAccess(String(it.image))}
                            alt=""
                            className="hobbies-collection__thumb"
                          />
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                    {THEMES_TABLE_COLS.map((col) => (
                      <td key={col}>
                        {renderThemesCell(it, col, onOpenCollection)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <FixedImagePreview preview={hoverPreview} />

      {viewerUrl ? (
        <GalleryViewerModal
          items={[{ id: "preview", url: viewerUrl, caption: "" }]}
          index={0}
          onClose={() => setViewerUrl(null)}
          onIndexChange={() => undefined}
        />
      ) : null}
    </div>
  );
}

function themesCellSortValue(it: HobbyItem, col: string): string | number {
  if (col === "image") return it.image ? 1 : 0;
  if (col === "collection") return it.collection_name || "";
  if (col === "type_category") return it.type || it.category || "";
  if (col === "year") return it.year ?? -Infinity;
  if (col === "shop_url") return it.shop_url || "";
  const val = (it as Record<string, unknown>)[col];
  return val == null ? "" : String(val);
}

function renderThemesCell(
  it: HobbyItem,
  col: string,
  onOpenCollection: (id: number) => void
): ReactNode {
  if (col === "collection") {
    const name = it.collection_name || "Collection";
    const id = it.collection_id;
    if (!id) return name;
    return (
      <button
        type="button"
        className="hobbies-themes__collection-link"
        onClick={() => onOpenCollection(id)}
      >
        {name}
      </button>
    );
  }
  if (col === "type_category") {
    const val = (it.type || it.category || "").trim();
    return val || "—";
  }
  if (col === "year") {
    return it.year != null ? String(it.year) : "—";
  }
  if (col === "shop_url") {
    const url = normalizeExternalUrl(it.shop_url || "");
    if (!url) return "—";
    return (
      <a
        className="hobbies-collection__ext-link"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title={url}
        aria-label="Open shop"
        onClick={(e) => e.stopPropagation()}
      >
        <IconExternalLink />
      </a>
    );
  }
  const val = (it as Record<string, unknown>)[col];
  if (val == null || val === "") return "—";
  return String(val);
}

function HobbyCollectionView({
  collection,
  isAdmin,
  nsfwUnlocked,
  onRegisterMenu,
  onEditCollection,
  onChanged,
  onDeleted,
}: {
  collection: HobbyCollection;
  isAdmin: boolean;
  nsfwUnlocked: boolean;
  onRegisterMenu: (menu: HobbyCollectionMenu | null) => void;
  onEditCollection: (focusField?: string | null) => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [items, setItems] = useState<HobbyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editItem, setEditItem] = useState<HobbyItem | null | "new">(null);
  const [editFocusField, setEditFocusField] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [sort, setSort] = useState<SortState>({ col: "title", dir: "asc" });
  const [privateBusy, setPrivateBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [itemDeleteTarget, setItemDeleteTarget] = useState<HobbyItem | null>(
    null
  );
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [itemDeleteBusy, setItemDeleteBusy] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [hoverPreview, setHoverPreview] = useState<{
    url: string;
    x: number;
    y: number;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const showPrivateToggle = isAdmin && nsfwUnlocked;
  const coverSrc = hobbyRealArtUrl(collection.cover_url);
  const titleBrand = hobbyBrandArt({
    mark_icon_url: collection.mark_icon_url,
    logo_url: collection.logo_url,
  });

  const fields = collection.fields;
  const fieldLabels = collection.field_labels || null;

  const reload = useCallback(async () => {
    try {
      const data = await fetchHobbyItems(collection.id);
      setItems(data.items || []);
    } finally {
      setLoading(false);
    }
  }, [collection.id]);

  useEffect(() => {
    setLoading(true);
    setSelected(new Set());
    setSelectMode(false);
    void reload();
  }, [reload]);

  const runImport = useCallback(() => {
    fileRef.current?.click();
  }, []);

  const runExport = useCallback(() => {
    void exportHobbyXlsx(collection.id).then((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${collection.name}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }, [collection.id, collection.name]);

  const runTemplate = useCallback(() => {
    void downloadHobbyTemplateXlsx().then((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "hobby-template.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    });
  }, []);

  const runDeleteCollection = useCallback(() => {
    setDeleteConfirmOpen(true);
  }, []);

  const toggleSelectMode = useCallback(() => {
    setSelectMode((prev) => {
      if (prev) setSelected(new Set());
      return !prev;
    });
  }, []);

  const confirmDeleteCollection = useCallback(() => {
    setDeleteBusy(true);
    void deleteHobbyCollection(collection.id)
      .then(onDeleted)
      .catch((err) => {
        window.alert(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        setDeleteBusy(false);
        setDeleteConfirmOpen(false);
      });
  }, [collection.id, onDeleted]);

  const runPrivateChange = useCallback(
    (next: boolean) => {
      setPrivateBusy(true);
      void updateHobbyCollection(collection.id, { private: next })
        .then(() => onChanged())
        .catch((err) => {
          window.alert(err instanceof Error ? err.message : String(err));
        })
        .finally(() => setPrivateBusy(false));
    },
    [collection.id, onChanged]
  );

  useEffect(() => {
    onRegisterMenu({
      onAdd: () => {
        setEditFocusField(null);
        setEditItem("new");
      },
      onImport: runImport,
      onExport: runExport,
      onTemplate: runTemplate,
      onDeleteItems: toggleSelectMode,
      deleteItemsActive: selectMode,
      onDelete: runDeleteCollection,
      privateChecked: showPrivateToggle ? Boolean(collection.private) : null,
      privateBusy,
      onPrivateChange: runPrivateChange,
    });
    return () => onRegisterMenu(null);
  }, [
    onRegisterMenu,
    runImport,
    runExport,
    runTemplate,
    toggleSelectMode,
    selectMode,
    runDeleteCollection,
    runPrivateChange,
    showPrivateToggle,
    collection.private,
    privateBusy,
  ]);

  const tableCols = useMemo(() => {
    // Image is always the fixed leading column; every other enabled field is shown.
    let enabled = fields.filter((f) => f !== "image");
    // Limited set progress lives in the header, not per-row columns.
    if (collection.limited) {
      enabled = enabled.filter(
        (f) => f !== "items_collected" && f !== "completion_pct"
      );
    }
    const preferred = TABLE_COL_ORDER.filter((c) => enabled.includes(c));
    const rest = enabled.filter(
      (c) => !preferred.includes(c as (typeof TABLE_COL_ORDER)[number])
    );
    return [...preferred, ...rest];
  }, [fields, collection.limited]);

  const missingTotal = useMemo(() => {
    if (!fields.includes("missing")) return 0;
    return items.reduce((sum, it) => sum + (it.missing?.length || 0), 0);
  }, [fields, items]);

  const sortedItems = useMemo(() => {
    const list = [...items];
    const { col, dir } = sort;
    const mul = dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const va = cellSortValue(a, col);
      const vb = cellSortValue(b, col);
      if (typeof va === "number" && typeof vb === "number") {
        if (va === vb) return 0;
        return va < vb ? -mul : mul;
      }
      return (
        String(va).localeCompare(String(vb), undefined, {
          sensitivity: "base",
          numeric: true,
        }) * mul
      );
    });
    return list;
  }, [items, sort]);

  const galleryItems: GalleryViewerItem[] = useMemo(
    () =>
      sortedItems
        .filter((it) => Boolean(it.image))
        .map((it) => ({
          id: String(it.id),
          url: withMediaAccess(String(it.image)),
          caption: it.title || "Item",
        })),
    [sortedItems]
  );

  function toggleSort(col: string) {
    setSort((prev) =>
      prev.col === col
        ? { col, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { col, dir: "asc" }
    );
  }

  function sortMark(col: string) {
    if (sort.col !== col) return "";
    return sort.dir === "asc" ? " ▲" : " ▼";
  }

  const colSpan = tableCols.length + 2 + (selectMode ? 1 : 0);

  return (
    <div className="hobbies-collection">
      <div className="hobbies-collection__toolbar">
        <div className="hobbies-collection__identity">
          <button
            type="button"
            className="hobbies-collection__icon-btn"
            title="Change cover"
            onClick={() => coverRef.current?.click()}
          >
            {coverSrc ? (
              <img
                src={withMediaAccess(coverSrc)}
                alt=""
                className="hobbies-collection__icon"
              />
            ) : (
              <span
                className="hobbies-collection__icon hobbies-collection__icon--empty"
                aria-hidden
              />
            )}
            <span className="hobbies-collection__icon-edit" aria-hidden>
              <IconPencil />
            </span>
          </button>
          <input
            ref={coverRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void uploadHobbyCollectionArt(collection.id, file, "cover").then(
                () => onChanged()
              );
              e.target.value = "";
            }}
          />
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void (async () => {
                const preview = await previewHobbyImport(collection.id, file);
                if (!preview.ok) {
                  window.alert(preview.error || "Import failed");
                  return;
                }
                if (
                  !window.confirm(
                    `Import ${preview.count ?? preview.rows.length} row(s)?`
                  )
                ) {
                  return;
                }
                await commitHobbyImport(collection.id, preview.rows);
                await reload();
                onChanged();
              })();
              e.target.value = "";
            }}
          />
          <div className="hobbies-collection__title-block">
            <div className="hobbies-collection__title-row">
              <h2 className="hobbies-collection__title">
                {titleBrand.mark ? (
                  <img
                    src={withMediaAccess(titleBrand.mark)}
                    alt=""
                    className="hobbies-collection__title-mark"
                  />
                ) : null}
                {titleBrand.logo ? (
                  <img
                    src={withMediaAccess(titleBrand.logo)}
                    alt={collection.name}
                    className="hobbies-collection__title-logo"
                  />
                ) : (
                  <span className="hobbies-collection__title-text">
                    {collection.name}
                  </span>
                )}
                {collection.is_complete ? (
                  <span
                    className="hobbies-collection__complete-star"
                    title="Collection complete"
                    aria-label="Collection complete"
                  >
                    <IconStar />
                  </span>
                ) : null}
                {collection.private ? (
                  <span className="hobbies-collection__private-badge">
                    Private
                  </span>
                ) : null}
              </h2>
              <div className="hobbies-collection__title-art" aria-label="Edit collection">
                <button
                  type="button"
                  className="hobbies-collection__title-art-btn"
                  title="Edit collection"
                  aria-label="Edit collection"
                  onClick={(e) => {
                    onEditCollection();
                    (e.currentTarget as HTMLButtonElement).blur();
                  }}
                >
                  <IconPencil />
                </button>
              </div>
            </div>
            {collection.limited ? (
              <div className="hobbies-collection__info-strip">
                {collection.theme ? <span>{collection.theme}</span> : null}
                {collection.brand &&
                collection.brand.trim().toLowerCase() !==
                  (collection.theme || "").trim().toLowerCase() ? (
                  <span>{collection.brand}</span>
                ) : null}
                {collection.year != null ? (
                  <span>{collection.year}</span>
                ) : null}
                {fields.includes("items_collected") &&
                collection.items_collected != null &&
                collection.collection_total != null ? (
                  <span title="Collected">
                    {collection.items_collected}/{collection.collection_total}
                  </span>
                ) : null}
                {fields.includes("completion_pct") &&
                collection.completion_pct != null ? (
                  <span>{collection.completion_pct}%</span>
                ) : null}
                <button
                  type="button"
                  className="hobbies-collection__missing-link"
                  title={
                    collection.missing?.length
                      ? collection.missing.join(", ")
                      : "Edit missing items"
                  }
                  onClick={() => onEditCollection("missing")}
                >
                  Missing {collection.missing?.length ?? 0}
                </button>
                {collection.collection_total != null ? (
                  <span
                    title={
                      collection.items_list?.length
                        ? collection.items_list.join(", ")
                        : undefined
                    }
                  >
                    Total {collection.collection_total}
                  </span>
                ) : null}
                {collection.shop_url ? (
                  <a
                    className="hobbies-collection__ext-link"
                    href={normalizeExternalUrl(collection.shop_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Shop"
                    aria-label="Shop"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <IconExternalLink />
                  </a>
                ) : null}
                {collection.pdf_url ? (
                  <a
                    className="hobbies-collection__ext-link"
                    href={withMediaAccess(String(collection.pdf_url))}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="PDF"
                    aria-label="PDF"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <IconExternalLink />
                  </a>
                ) : null}
                {collection.tutorial_url ? (
                  <a
                    className="hobbies-collection__ext-link"
                    href={normalizeExternalUrl(collection.tutorial_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Tutorial"
                    aria-label="Tutorial"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <IconExternalLink />
                  </a>
                ) : null}
              </div>
            ) : (
              <div className="hobbies-collection__info-strip">
                <span>
                  {items.length} {items.length === 1 ? "item" : "items"}
                </span>
              </div>
            )}
          </div>
        </div>
        {selectMode && selected.size > 0 ? (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setBatchDeleteOpen(true)}
          >
            Delete selected ({selected.size})
          </button>
        ) : null}
      </div>

      <div className="hobbies-collection__table-wrap">
        <table className="hobbies-collection__table">
          <thead>
            <tr>
              {selectMode ? (
                <th className="hobbies-collection__select-col">
                  <input
                    type="checkbox"
                    checked={
                      sortedItems.length > 0 &&
                      selected.size === sortedItems.length
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelected(new Set(sortedItems.map((i) => i.id)));
                      } else setSelected(new Set());
                    }}
                    aria-label="Select all"
                  />
                </th>
              ) : null}
              <th>
                <button
                  type="button"
                  className="hobbies-collection__sort-btn"
                  onClick={() => toggleSort("image")}
                >
                  Image{sortMark("image")}
                </button>
              </th>
              {tableCols.map((col) => (
                <th key={col}>
                  <button
                    type="button"
                    className="hobbies-collection__sort-btn"
                    onClick={() => toggleSort(col)}
                  >
                    {col === "missing" && missingTotal > 0
                      ? `Missing (${missingTotal})`
                      : fieldLabel(col, collection.preset, fieldLabels)}
                    {sortMark(col)}
                  </button>
                </th>
              ))}
              <th className="hobbies-collection__actions-col" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colSpan} className="muted">
                  Loading…
                </td>
              </tr>
            ) : sortedItems.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="muted">
                  No items yet.
                </td>
              </tr>
            ) : (
              sortedItems.map((it) => (
                <tr key={it.id} className="hobbies-collection__row">
                  {selectMode ? (
                    <td className="hobbies-collection__select-col">
                      <input
                        type="checkbox"
                        checked={selected.has(it.id)}
                        onChange={(e) => {
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(it.id);
                            else next.delete(it.id);
                            return next;
                          });
                        }}
                        aria-label={`Select ${it.title || it.id}`}
                      />
                    </td>
                  ) : null}
                  <td>
                    {it.image ? (
                      <button
                        type="button"
                        className="hobbies-collection__thumb-btn"
                        onMouseEnter={(e) => {
                          const rect = (
                            e.currentTarget as HTMLElement
                          ).getBoundingClientRect();
                          const previewW = 260;
                          const x =
                            rect.right + 12 + previewW > window.innerWidth
                              ? Math.max(8, rect.left - previewW - 12)
                              : rect.right + 12;
                          setHoverPreview({
                            url: withMediaAccess(String(it.image)),
                            x,
                            y: Math.max(8, rect.top),
                          });
                        }}
                        onMouseLeave={() => setHoverPreview(null)}
                        onClick={() => {
                          setHoverPreview(null);
                          const idx = galleryItems.findIndex(
                            (g) => g.id === String(it.id)
                          );
                          if (idx >= 0) setViewerIndex(idx);
                        }}
                        aria-label={`View ${it.title || "image"}`}
                      >
                        <img
                          src={withMediaAccess(String(it.image))}
                          alt=""
                          className="hobbies-collection__thumb"
                        />
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  {tableCols.map((col) => (
                    <td key={col}>
                      {renderCell(it, col, collection, {
                        onMissingMore: () => {
                          trackHobbyItemActivity(collection, it);
                          setEditFocusField("missing");
                          setEditItem(it);
                        },
                      })}
                    </td>
                  ))}
                  <td className="hobbies-collection__actions-col">
                    <div className="hobbies-collection__row-actions">
                      {collection.preset === "marbles" ? (
                        <>
                          <button
                            type="button"
                            className="hobbies-collection__icon-action"
                            title="Decrease qty"
                            onClick={() => {
                              trackHobbyItemActivity(collection, it);
                              void adjustHobbyItemQuantity(
                                collection.id,
                                it.id,
                                { delta: -1 }
                              ).then(() => {
                                void reload();
                                onChanged();
                              });
                            }}
                          >
                            −
                          </button>
                          <button
                            type="button"
                            className="hobbies-collection__icon-action"
                            title="Increase qty"
                            onClick={() => {
                              trackHobbyItemActivity(collection, it);
                              void adjustHobbyItemQuantity(
                                collection.id,
                                it.id,
                                { delta: 1 }
                              ).then(() => {
                                void reload();
                                onChanged();
                              });
                            }}
                          >
                            +
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="hobbies-collection__icon-action"
                        title="Edit"
                        aria-label="Edit"
                        onClick={() => {
                          trackHobbyItemActivity(collection, it);
                          setEditFocusField(null);
                          setEditItem(it);
                        }}
                      >
                        <IconPencil />
                      </button>
                      <button
                        type="button"
                        className="hobbies-collection__icon-action hobbies-collection__icon-action--danger"
                        title="Delete"
                        aria-label="Delete"
                        onClick={() => setItemDeleteTarget(it)}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <FixedImagePreview preview={hoverPreview} />

      {viewerIndex != null && galleryItems.length ? (
        <GalleryViewerModal
          items={galleryItems}
          index={viewerIndex}
          onIndexChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}

      {editItem !== null ? (
        <HobbyItemModal
          collection={collection}
          item={editItem === "new" ? null : editItem}
          focusField={editFocusField}
          showPrivateToggle={showPrivateToggle}
          onClose={() => {
            setEditItem(null);
            setEditFocusField(null);
          }}
          onSaved={() => {
            setEditItem(null);
            setEditFocusField(null);
            void reload();
            onChanged();
          }}
        />
      ) : null}
      {deleteConfirmOpen ? (
        <ConfirmDialog
          title="Delete collection"
          message={`Delete collection “${collection.name}” and all items?`}
          confirmLabel="Delete"
          destructive
          hideCancel
          busy={deleteBusy}
          onConfirm={confirmDeleteCollection}
          onClose={() => {
            if (!deleteBusy) setDeleteConfirmOpen(false);
          }}
        />
      ) : null}
      {itemDeleteTarget ? (
        <ConfirmDialog
          title="Delete item"
          message={`Delete “${itemDeleteTarget.title || "this item"}”?`}
          confirmLabel="Delete"
          destructive
          busy={itemDeleteBusy}
          onConfirm={() => {
            const title = (itemDeleteTarget.title || "").trim();
            let restore = false;
            if (collection.limited && title) {
              restore = window.confirm(`Add “${title}” back to Missing?`);
            }
            setItemDeleteBusy(true);
            void deleteHobbyItem(collection.id, itemDeleteTarget.id, {
              restore_missing: restore,
            })
              .then(() => {
                setItemDeleteTarget(null);
                void reload();
                onChanged();
              })
              .finally(() => setItemDeleteBusy(false));
          }}
          onClose={() => {
            if (!itemDeleteBusy) setItemDeleteTarget(null);
          }}
        />
      ) : null}
      {batchDeleteOpen ? (
        <ConfirmDialog
          title="Delete items"
          message={`Delete ${selected.size} selected item(s)?`}
          confirmLabel="Delete"
          destructive
          busy={itemDeleteBusy}
          onConfirm={() => {
            let restore = false;
            if (collection.limited) {
              restore = window.confirm(
                "Add deleted item titles back to Missing when possible?"
              );
            }
            setItemDeleteBusy(true);
            void deleteHobbyItemsBatch(collection.id, [...selected], {
              restore_missing: restore,
            })
              .then(() => {
                setSelected(new Set());
                setBatchDeleteOpen(false);
                void reload();
                onChanged();
              })
              .finally(() => setItemDeleteBusy(false));
          }}
          onClose={() => {
            if (!itemDeleteBusy) setBatchDeleteOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function renderCell(
  it: HobbyItem,
  col: string,
  collection: HobbyCollection,
  handlers?: { onMissingMore?: () => void }
): ReactNode {
  if (col === "pdf_url") {
    const url = (it.pdf_url || "").trim();
    if (!url) {
      return (
        <span
          className="hobbies-collection__ext-link hobbies-collection__ext-link--disabled"
          title="PDF not found"
          aria-label="PDF not found"
          aria-disabled="true"
        >
          <IconExternalLink />
        </span>
      );
    }
    return (
      <a
        className="hobbies-collection__ext-link"
        href={withMediaAccess(url)}
        target="_blank"
        rel="noopener noreferrer"
        title="Open PDF"
        aria-label="Open PDF"
        onClick={(e) => e.stopPropagation()}
      >
        <IconExternalLink />
      </a>
    );
  }
  if (col === "shop_url" || col === "tutorial_url") {
    const raw = (it as Record<string, unknown>)[col];
    const url = typeof raw === "string" ? normalizeExternalUrl(raw) : "";
    if (!url) return "—";
    const label = col === "shop_url" ? "Open shop" : "Open tutorial";
    return (
      <a
        className="hobbies-collection__ext-link"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title={url}
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        <IconExternalLink />
      </a>
    );
  }
  if (col === "missing" || col === "duplicates") {
    const list = (it[col as "missing" | "duplicates"] || []) as string[];
    if (!list.length) return "—";
    if (col === "missing" && list.length > 5) {
      return (
        <span className="hobbies-collection__tag-list">
          {list.slice(0, 5).join(", ")}{" "}
          <button
            type="button"
            className="hobbies-collection__more-pill"
            title={`Show all ${list.length} missing`}
            onClick={(e) => {
              e.stopPropagation();
              handlers?.onMissingMore?.();
            }}
          >
            +more
          </button>
        </span>
      );
    }
    return list.join(", ");
  }
  if (col === "completion_pct") {
    if (it.completion_pct == null) return "—";
    const complete = it.completion_pct >= 100;
    return (
      <span
        className={
          complete
            ? "hobbies-collection__pct hobbies-collection__pct--complete"
            : "hobbies-collection__pct"
        }
      >
        {`${it.completion_pct}%`}
        {complete ? (
          <span
            className="hobbies-collection__complete-star"
            title="Complete"
            aria-label="Complete"
          >
            <IconStar />
          </span>
        ) : null}
      </span>
    );
  }
  if (col === "year") {
    return it.year != null ? String(it.year) : "—";
  }
  if (col === "quantity" && collection.preset === "marbles") {
    return it.quantity;
  }
  if (col === "notes") {
    const text = (it.notes || "").trim();
    if (!text) return "—";
    return (
      <span className="hobbies-collection__notes-cell" title={text}>
        {text}
      </span>
    );
  }
  if (col.startsWith("custom_")) {
    const extra = (it as { extra?: Record<string, string> }).extra;
    const val = extra?.[col] ?? (it as Record<string, unknown>)[col];
    if (val == null || val === "") return "—";
    return String(val);
  }
  const val = (it as Record<string, unknown>)[col];
  if (val == null || val === "") return "—";
  return String(val);
}

function HobbyItemModal({
  collection,
  item,
  focusField = null,
  showPrivateToggle = false,
  onClose,
  onSaved,
}: {
  collection: HobbyCollection;
  item: HobbyItem | null;
  focusField?: string | null;
  showPrivateToggle?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const fields = useMemo(() => {
    // Item form mirrors table columns only (limited meta stays on the collection).
    const enabled = collection.fields.filter(
      (f) => f !== "items_collected" && f !== "completion_pct" && f !== "pdf_url"
    );
    const preferredPairs: [string, string][] = [
      ["title", "year"],
      ["brand", "theme"],
      ["type", "category"],
      ["size", "style"],
    ];
    const used = new Set<string>();
    const layout: Array<{ kind: "pair"; a: string; b: string } | { kind: "single"; key: string }> =
      [];
    for (const [a, b] of preferredPairs) {
      if (enabled.includes(a) && enabled.includes(b)) {
        layout.push({ kind: "pair", a, b });
        used.add(a);
        used.add(b);
      }
    }
    // Image first, then Number beside Title when both are columns.
    if (enabled.includes("image")) {
      layout.unshift({ kind: "single", key: "image" });
      used.add("image");
    }
    if (
      enabled.includes("quantity") &&
      enabled.includes("title") &&
      !used.has("quantity") &&
      !used.has("title")
    ) {
      layout.push({ kind: "pair", a: "quantity", b: "title" });
      used.add("quantity");
      used.add("title");
    }
    const restOrder = [
      ...TABLE_COL_ORDER,
      ...COLUMN_PICKER_ORDER.filter(
        (k) => !TABLE_COL_ORDER.includes(k as (typeof TABLE_COL_ORDER)[number])
      ),
    ];
    const orderedRest = [
      ...restOrder.filter((k) => enabled.includes(k) && !used.has(k)),
      ...enabled.filter((k) => !used.has(k) && !restOrder.includes(k as never)),
    ];
    for (const key of orderedRest) {
      layout.push({ kind: "single", key });
    }
    return { enabled, layout };
  }, [collection.fields]);
  const fieldLabels = collection.field_labels || null;
  const [form, setForm] = useState<Record<string, unknown>>(() => {
    const extra = (item as { extra?: Record<string, string> } | null)?.extra || {};
    const base: Record<string, unknown> = {
      title: item?.title ?? "",
      year: item?.year ?? "",
      brand: item?.brand ?? "",
      theme: item?.theme ?? "",
      type: item?.type ?? "",
      category: item?.category ?? "",
      size: item?.size ?? "",
      style: item?.style ?? "",
      quantity: item?.quantity ?? 1,
      total_slots: item?.total_slots ?? "",
      box_size: item?.box_size ?? "",
      missing: (item?.missing || []).join(", "),
      duplicates: (item?.duplicates || []).join(", "),
      image_url: item?.image_url ?? "",
      shop_url: item?.shop_url ?? "",
      tutorial_url: item?.tutorial_url ?? "",
      notes: item?.notes ?? "",
      // New items default unchecked; edit keeps saved flag.
      private: Boolean(item?.private),
    };
    for (const f of collection.fields) {
      if (f.startsWith("custom_")) {
        base[f] =
          extra[f] ??
          (item as Record<string, unknown> | null)?.[f] ??
          "";
      }
    }
    return base;
  });
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [franchiseOptions, setFranchiseOptions] = useState<string[]>([]);
  const [franchiseOpen, setFranchiseOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const missingRef = useRef<HTMLTextAreaElement>(null);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  useEffect(() => {
    const dropdownFields = ["type", "size", "style", "theme", "category", "brand"];
    void Promise.all(
      dropdownFields
        .filter((f) => fields.enabled.includes(f))
        .map(async (f) => {
          const res = await fetchHobbyFieldOptions(collection.id, f);
          return [f, res.options] as const;
        })
    ).then((pairs) => {
      const map: Record<string, string[]> = {};
      for (const [f, opts] of pairs) map[f] = opts;
      setOptions(map);
    });
    if (fields.enabled.includes("theme")) {
      void fetchHobbyFranchiseOptions()
        .then((res) => setFranchiseOptions(res.options || []))
        .catch(() => setFranchiseOptions([]));
    }
  }, [collection.id, fields.enabled]);

  useEffect(() => {
    if (focusField !== "missing") return;
    const t = window.setTimeout(() => {
      missingRef.current?.focus();
      missingRef.current?.select();
    }, 50);
    return () => window.clearTimeout(t);
  }, [focusField]);

  useEffect(() => {
    if (!pendingImage) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingImage);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingImage]);

  const existingImage =
    !imagePreview && item?.image ? withMediaAccess(String(item.image)) : null;
  const shownImage = imagePreview || existingImage;

  const franchiseList = useMemo(
    () => mergeUniqueOptions(franchiseOptions, options.theme || []),
    [franchiseOptions, options.theme]
  );
  const franchiseQuery = String(form.theme ?? "").trim();
  const franchiseSuggestions = useMemo(() => {
    const q = franchiseQuery.toLowerCase();
    // Only suggest after the user types; empty focus must not dump the full list.
    if (!q) return [];
    return franchiseList
      .filter((opt) => opt.toLowerCase().includes(q))
      .slice(0, 12);
  }, [franchiseList, franchiseQuery]);

  function setField(key: string, value: unknown) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {};
      for (const f of fields.enabled) {
        if (f === "image") continue;
        if (f === "missing" || f === "duplicates") {
          const raw = String(form[f] ?? "");
          body[f] = raw
            .split(/[,|;]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          continue;
        }
        if (f === "quantity" || f === "total_slots" || f === "year") {
          const raw = form[f];
          body[f] =
            raw === "" || raw == null
              ? f === "quantity"
                ? 1
                : null
              : Number(raw);
          continue;
        }
        if (f.startsWith("custom_")) {
          body[f] = String(form[f] ?? "").trim() || null;
          continue;
        }
        if (f in form) body[f] = form[f] || null;
      }
      if ("image_url" in form) body.image_url = form.image_url || null;
      if (showPrivateToggle) {
        body.private = Boolean(form.private);
      }

      let saved: HobbyItem;
      if (item) {
        saved = await updateHobbyItem(collection.id, item.id, body);
      } else {
        saved = await createHobbyItem(collection.id, body);
      }
      if (pendingImage && saved.id && !saved.deleted) {
        await uploadHobbyItemImage(collection.id, saved.id, pendingImage);
      }
      for (const f of ["type", "size", "style", "theme", "category", "brand"]) {
        const v = String(form[f] || "").trim();
        if (v) {
          void addHobbyFieldOption(collection.id, f, v).catch(() => {});
        }
      }
      if (saved.id && !saved.deleted) {
        trackHobbyItemActivity(collection, saved);
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="modal-panel artist-admin-modal hobbies-item-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-panel-header">
          <h3>{item ? "Edit item" : "Add item"}</h3>
          <button type="button" className="modal-close-x" onClick={onClose}>
            ×
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <div className="artist-admin-form">
          {fields.layout.map((row) => {
            const keys =
              row.kind === "pair" ? [row.a, row.b] : ([row.key] as string[]);
            const controls = keys.map((f) => {
              if (f === "image") {
                return (
                  <div key={f} className="hobbies-item-modal__image-field">
                    <span className="hobbies-item-modal__image-label">Image</span>
                    <div className="hobbies-item-modal__image-row">
                      <input
                        ref={imageRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) =>
                          setPendingImage(e.target.files?.[0] ?? null)
                        }
                      />
                      <button
                        type="button"
                        className={`hobbies-item-modal__image-pick${
                          shownImage
                            ? " hobbies-item-modal__image-pick--filled"
                            : ""
                        }`}
                        onClick={() => imageRef.current?.click()}
                        aria-label={shownImage ? "Change image" : "Add image"}
                      >
                        {shownImage ? (
                          <>
                            <img src={shownImage} alt="" />
                            <span
                              className="hobbies-item-modal__image-overlay"
                              aria-hidden
                            >
                              Change
                            </span>
                          </>
                        ) : (
                          <>
                            <span
                              className="hobbies-item-modal__image-plus"
                              aria-hidden
                            >
                              +
                            </span>
                            <span className="hobbies-item-modal__image-caption">
                              Add image
                            </span>
                          </>
                        )}
                      </button>
                      <input
                        className="hobbies-item-modal__image-url"
                        value={String(form.image_url ?? "")}
                        onChange={(e) => setField("image_url", e.target.value)}
                        placeholder="Image URL"
                        aria-label="Image URL"
                      />
                    </div>
                  </div>
                );
              }
              if (f === "missing" || f === "duplicates" || f === "notes") {
                return (
                  <label key={f}>
                    {fieldLabel(f, collection.preset, fieldLabels)}
                    <textarea
                      ref={f === "missing" ? missingRef : undefined}
                      value={String(form[f] ?? "")}
                      onChange={(e) => setField(f, e.target.value)}
                      rows={f === "missing" ? 4 : 2}
                      placeholder={
                        f === "missing" || f === "duplicates"
                          ? "Comma-separated tags"
                          : undefined
                      }
                    />
                  </label>
                );
              }
              if (f === "theme") {
                return (
                  <label key={f} className="hobbies-item-modal__franchise">
                    {fieldLabel(f, collection.preset, fieldLabels)}
                    <input
                      value={String(form.theme ?? "")}
                      onChange={(e) => {
                        setField("theme", e.target.value);
                        setFranchiseOpen(true);
                      }}
                      onFocus={() => setFranchiseOpen(true)}
                      onBlur={() => {
                        window.setTimeout(() => setFranchiseOpen(false), 150);
                      }}
                      autoComplete="off"
                    />
                    {franchiseOpen && franchiseSuggestions.length > 0 ? (
                      <ul
                        className="hobbies-item-modal__suggest"
                        role="listbox"
                      >
                        {franchiseSuggestions.map((opt) => (
                          <li key={opt}>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setField("theme", opt);
                                setFranchiseOpen(false);
                              }}
                            >
                              {opt}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </label>
                );
              }
              const isDropdown = [
                "type",
                "size",
                "style",
                "category",
                "brand",
              ].includes(f);
              if (isDropdown) {
                const list = options[f] || [];
                return (
                  <label key={f}>
                    {fieldLabel(f, collection.preset, fieldLabels)}
                    <input
                      list={`hobby-opts-${f}`}
                      value={String(form[f] ?? "")}
                      onChange={(e) => setField(f, e.target.value)}
                      placeholder={
                        f === "size" && collection.preset === "puzzle"
                          ? "e.g. 1000"
                          : undefined
                      }
                    />
                    <datalist id={`hobby-opts-${f}`}>
                      {list.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </label>
                );
              }
              const placeholder =
                f === "shop_url" || f === "tutorial_url"
                  ? "https://…"
                  : undefined;
              return (
                <label key={f}>
                  {fieldLabel(f, collection.preset, fieldLabels)}
                  <input
                    type={
                      f === "quantity" || f === "total_slots" || f === "year"
                        ? "number"
                        : "text"
                    }
                    value={String(form[f] ?? "")}
                    onChange={(e) => setField(f, e.target.value)}
                    placeholder={placeholder}
                    min={f === "year" ? 1000 : undefined}
                    max={f === "year" ? 9999 : undefined}
                  />
                </label>
              );
            });
            if (row.kind === "pair") {
              return (
                <div key={`${row.a}-${row.b}`} className="hobbies-item-modal__row">
                  {controls}
                </div>
              );
            }
            return controls[0];
          })}
          {showPrivateToggle ? (
            <label className="ms-checkbox hobbies-collection-editor__check">
              <input
                type="checkbox"
                checked={Boolean(form.private)}
                onChange={(e) => setField("private", e.target.checked)}
              />
              <span className="ms-checkbox__box" aria-hidden="true" />
              <span className="ms-checkbox__label">Private</span>
            </label>
          ) : null}
        </div>
        <div className="modal-actions-row">
          <span className="modal-actions__spacer" />
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
