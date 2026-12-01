/** Session/memory cache for Music Records (CollectionBrowse) pages + facets. */
import {
  fetchCollection,
  fetchCollectionFacets,
  type CollectionListParams,
} from "./api";
import {
  clearSessionNamespace,
  readSessionEntry,
  sessionCacheKey,
  writeSessionEntry,
} from "./sessionCache";
import type { CollectionLeaf } from "./types";

const PAGE_NS = "records-collection-page-v2";
const FACETS_NS = "records-collection-facets-v2";
const MAX_PAGES = 12;

export type RecordsFacetsSnapshot = {
  media: string[];
  animation: string[];
  canvas: string[];
  genres: string[];
  subgenre_groups: {
    genre: string;
    items: { id: number | string; name: string }[];
  }[];
  country_groups: {
    continent: string;
    items: { id: number | string; name: string; iso?: string | null }[];
  }[];
  continents: { id: number; name: string }[];
  counts: {
    pending: number;
    orphan: number;
    autographs: number;
    matched: number;
    media: number;
    animation: number;
    canvas: number;
    genre: number;
    country: number;
  };
  total: number;
};

export type RecordsPageSnapshot = {
  items: CollectionLeaf[];
  total: number;
  inventoryTotal?: number;
};

const pageMemory = new Map<string, RecordsPageSnapshot>();
const pageInflight = new Map<string, Promise<RecordsPageSnapshot>>();
let facetsMemory: RecordsFacetsSnapshot | null = null;
let facetsInflight: Promise<RecordsFacetsSnapshot> | null = null;

export function recordsPageCacheKey(params: CollectionListParams): string {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== "")
    .map(([k, v]) => [k, String(v)] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.map(([k, v]) => `${k}=${v}`).join("&") || "default";
}

function pageSessionKey(queryKey: string): string {
  return sessionCacheKey(PAGE_NS, queryKey);
}

function facetsSessionKey(): string {
  return sessionCacheKey(FACETS_NS, "all");
}

export function getCachedRecordsPage(
  queryKey: string
): RecordsPageSnapshot | null {
  if (pageMemory.has(queryKey)) return pageMemory.get(queryKey)!;
  const fromSession = readSessionEntry<RecordsPageSnapshot>(
    pageSessionKey(queryKey)
  );
  if (fromSession) {
    pageMemory.set(queryKey, fromSession);
    return fromSession;
  }
  return null;
}

export function setCachedRecordsPage(
  queryKey: string,
  snap: RecordsPageSnapshot
): RecordsPageSnapshot {
  if (pageMemory.has(queryKey)) pageMemory.delete(queryKey);
  pageMemory.set(queryKey, snap);
  while (pageMemory.size > MAX_PAGES) {
    const oldest = pageMemory.keys().next().value;
    if (oldest) pageMemory.delete(oldest);
  }
  writeSessionEntry(pageSessionKey(queryKey), snap);
  return snap;
}

export function getCachedRecordsFacets(): RecordsFacetsSnapshot | null {
  if (facetsMemory) return facetsMemory;
  const fromSession = readSessionEntry<RecordsFacetsSnapshot>(facetsSessionKey());
  if (fromSession) {
    facetsMemory = fromSession;
    return fromSession;
  }
  return null;
}

export function setCachedRecordsFacets(
  snap: RecordsFacetsSnapshot
): RecordsFacetsSnapshot {
  facetsMemory = snap;
  writeSessionEntry(facetsSessionKey(), snap);
  return snap;
}

export function clearRecordsCollectionCache(): void {
  pageMemory.clear();
  pageInflight.clear();
  facetsMemory = null;
  facetsInflight = null;
  clearSessionNamespace(PAGE_NS);
  clearSessionNamespace(FACETS_NS);
}

function pageLooksWarm(snap: RecordsPageSnapshot | null): boolean {
  if (!snap) return false;
  return (snap.items?.length ?? 0) > 0 || (snap.total ?? 0) > 0;
}

export async function loadRecordsPage(
  params: CollectionListParams,
  options?: { force?: boolean }
): Promise<RecordsPageSnapshot> {
  const force = options?.force ?? false;
  const queryKey = recordsPageCacheKey(params);
  if (!force) {
    const cached = getCachedRecordsPage(queryKey);
    // Never sticky-serve an empty miss — that made HobbyStack Records look vacant.
    if (pageLooksWarm(cached)) return cached!;
  }
  const existing = pageInflight.get(queryKey);
  if (existing) return existing;

  const work = fetchCollection(params)
    .then((data) => {
      const groupHeaders = data.items.filter((r) => r.row_kind === "group")
        .length;
      const unfiltered =
        !params.q &&
        !params.subfilter &&
        !params.media &&
        !params.animation &&
        !params.canvas &&
        !params.genre &&
        !params.country &&
        !params.continent;
      return setCachedRecordsPage(queryKey, {
        items: data.items,
        total: Math.max(0, data.total - groupHeaders),
        inventoryTotal: unfiltered ? data.total : undefined,
      });
    })
    .finally(() => {
      pageInflight.delete(queryKey);
    });

  pageInflight.set(queryKey, work);
  return work;
}

export async function loadRecordsFacets(options?: {
  force?: boolean;
}): Promise<RecordsFacetsSnapshot> {
  const force = options?.force ?? false;
  if (!force) {
    const cached = getCachedRecordsFacets();
    if (cached) return cached;
  }
  if (facetsInflight) return facetsInflight;

  facetsInflight = fetchCollectionFacets()
    .then((f) =>
      setCachedRecordsFacets({
        media: f.media || [],
        animation: f.animation || [],
        canvas: f.canvas || [],
        genres: f.genres || [],
        subgenre_groups: f.subgenre_groups || [],
        country_groups: f.country_groups || [],
        continents: f.continents || [],
        counts: {
          pending: 0,
          orphan: 0,
          autographs: 0,
          matched: 0,
          media: 0,
          animation: 0,
          canvas: 0,
          genre: 0,
          country: 0,
          ...(f.counts || {}),
        },
        total: f.total,
      })
    )
    .finally(() => {
      facetsInflight = null;
    });

  return facetsInflight;
}
