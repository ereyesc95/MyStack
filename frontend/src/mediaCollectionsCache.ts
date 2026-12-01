/** Session cache for module COLLECTIONS chrome (media cards + Merch presence). */
import {
  fetchMediaCollections,
  fetchMerch,
  fetchLeafOwnership,
  type HobbyCollection,
  type LeafOwnershipModule,
  type MerchCategory,
  type MerchItem,
  type PhysicalOwnershipItem,
} from "./api";
import {
  readSessionEntry,
  removeSessionEntry,
  sessionCacheKey,
  writeSessionEntry,
} from "./sessionCache";

export type MediaCollectionsModule =
  | "music"
  | "movies"
  | "series"
  | "books"
  | "games";

export type MediaCollectionsSnapshot = {
  collections: HobbyCollection[];
  /** Music: Souvenirs inventory present. */
  merchHasItems?: boolean;
  /** Music: category strip for MerchBrowse first paint. */
  merchCategories?: MerchCategory[];
  /** Non-music Physical: owned leaf count. */
  ownedCount?: number;
};

type MerchSnapshot = {
  categories: MerchCategory[];
  items: MerchItem[];
  hasItems: boolean;
};

export type PhysicalOwnershipSnapshot = {
  items: PhysicalOwnershipItem[];
  counts: { owned: number; signed: number };
};

const NAMESPACE = "media-collections-v1";
const MERCH_NAMESPACE = "music-merch-v2";
const PHYSICAL_NAMESPACE = "physical-ownership-v2";

const memory = new Map<string, MediaCollectionsSnapshot>();
const inflight = new Map<string, Promise<MediaCollectionsSnapshot>>();

let merchMemory: MerchSnapshot | null = null;
let merchInflight: Promise<MerchSnapshot> | null = null;

const physicalMemory = new Map<string, PhysicalOwnershipSnapshot>();
const physicalInflight = new Map<string, Promise<PhysicalOwnershipSnapshot>>();

function moduleKey(module: MediaCollectionsModule, userId?: number | null): string {
  return sessionCacheKey(NAMESPACE, `${userId ?? "anon"}:${module}`);
}

function merchKey(userId?: number | null): string {
  return sessionCacheKey(MERCH_NAMESPACE, `${userId ?? "anon"}:inventory`);
}

function physicalKey(
  module: LeafOwnershipModule,
  userId?: number | null
): string {
  return sessionCacheKey(
    PHYSICAL_NAMESPACE,
    `${userId ?? "anon"}:${module}:enriched`
  );
}

export function getCachedMediaCollections(
  module: MediaCollectionsModule,
  userId?: number | null
): MediaCollectionsSnapshot | null {
  const key = moduleKey(module, userId);
  if (memory.has(key)) return memory.get(key)!;
  const fromSession = readSessionEntry<MediaCollectionsSnapshot>(key);
  if (fromSession) {
    memory.set(key, fromSession);
    return fromSession;
  }
  return null;
}

export function setCachedMediaCollections(
  module: MediaCollectionsModule,
  snapshot: MediaCollectionsSnapshot,
  userId?: number | null
): MediaCollectionsSnapshot {
  const key = moduleKey(module, userId);
  memory.set(key, snapshot);
  writeSessionEntry(key, snapshot);
  return snapshot;
}

export function clearMediaCollectionsCache(userId?: number | null): void {
  if (userId != null) {
    for (const mod of [
      "music",
      "movies",
      "series",
      "books",
      "games",
    ] as const) {
      const key = moduleKey(mod, userId);
      memory.delete(key);
      inflight.delete(key);
      removeSessionEntry(key);
    }
    const mk = merchKey(userId);
    removeSessionEntry(mk);
    for (const mod of ["movies", "series", "books", "games"] as const) {
      const pk = physicalKey(mod, userId);
      physicalMemory.delete(pk);
      physicalInflight.delete(pk);
      removeSessionEntry(pk);
    }
  } else {
    memory.clear();
    inflight.clear();
    physicalMemory.clear();
    physicalInflight.clear();
  }
  merchMemory = null;
  merchInflight = null;
}

export function getCachedMerchSnapshot(
  userId?: number | null
): MerchSnapshot | null {
  if (merchMemory) return merchMemory;
  const fromSession = readSessionEntry<MerchSnapshot>(merchKey(userId));
  if (fromSession) {
    merchMemory = fromSession;
    return fromSession;
  }
  return null;
}

function rememberMerch(
  data: { categories: MerchCategory[]; items: MerchItem[] },
  userId?: number | null
): MerchSnapshot {
  const next: MerchSnapshot = {
    categories: data.categories || [],
    items: data.items || [],
    hasItems: (data.items || []).length > 0,
  };
  merchMemory = next;
  // Categories + light item stubs only — drop heavy optional fields if needed later.
  writeSessionEntry(merchKey(userId), next);
  return next;
}

export function prefetchMerchInventory(options?: {
  force?: boolean;
  userId?: number | null;
}): Promise<MerchSnapshot> {
  const force = options?.force ?? false;
  const userId = options?.userId;
  if (!force) {
    const cached = getCachedMerchSnapshot(userId);
    // Empty snapshots must not block a real disk scan (HobbyStack Merch looked vacant).
    if (cached && cached.hasItems) return Promise.resolve(cached);
  }
  if (merchInflight) return merchInflight;
  merchInflight = fetchMerch()
    .then((res) =>
      rememberMerch(
        { categories: res.categories || [], items: res.items || [] },
        userId
      )
    )
    .catch(() => getCachedMerchSnapshot(userId) ?? {
      categories: [],
      items: [],
      hasItems: false,
    })
    .finally(() => {
      merchInflight = null;
    });
  return merchInflight;
}

export async function prefetchMediaCollections(
  module: MediaCollectionsModule,
  options?: { force?: boolean; userId?: number | null }
): Promise<MediaCollectionsSnapshot> {
  const force = options?.force ?? false;
  const userId = options?.userId;
  const key = moduleKey(module, userId);
  if (!force) {
    const cached = getCachedMediaCollections(module, userId);
    if (cached) return cached;
  }
  const existing = inflight.get(key);
  if (existing) return existing;

  const work = (async (): Promise<MediaCollectionsSnapshot> => {
    if (module === "music") {
      const [colsRes, merch] = await Promise.all([
        fetchMediaCollections({ module: "music", onlyWithItems: true }).catch(
          () => ({ collections: [] as HobbyCollection[] })
        ),
        prefetchMerchInventory({ force, userId }),
      ]);
      const collections = colsRes.collections || [];
      return setCachedMediaCollections(
        "music",
        {
          collections,
          merchHasItems: merch.hasItems,
          merchCategories: merch.categories,
        },
        userId
      );
    }

    const ownershipMod = module as LeafOwnershipModule;
    const [colsRes, ownership] = await Promise.all([
      fetchMediaCollections({ module, onlyWithItems: true }).catch(() => ({
        collections: [] as HobbyCollection[],
      })),
      fetchLeafOwnership(ownershipMod).catch(() => ({
        counts: { owned: 0, signed: 0 },
        items: [],
        module,
      })),
    ]);
    return setCachedMediaCollections(
      module,
      {
        collections: colsRes.collections || [],
        ownedCount: ownership.counts?.owned ?? 0,
      },
      userId
    );
  })();

  inflight.set(key, work);
  try {
    return await work;
  } finally {
    inflight.delete(key);
  }
}

export function getCachedPhysicalOwnership(
  module: LeafOwnershipModule,
  userId?: number | null
): PhysicalOwnershipSnapshot | null {
  const key = physicalKey(module, userId);
  if (physicalMemory.has(key)) return physicalMemory.get(key)!;
  const fromSession = readSessionEntry<PhysicalOwnershipSnapshot>(key);
  if (fromSession) {
    physicalMemory.set(key, fromSession);
    return fromSession;
  }
  return null;
}

export function setCachedPhysicalOwnership(
  module: LeafOwnershipModule,
  snap: PhysicalOwnershipSnapshot,
  userId?: number | null
): PhysicalOwnershipSnapshot {
  const key = physicalKey(module, userId);
  physicalMemory.set(key, snap);
  writeSessionEntry(key, snap);
  return snap;
}

export function prefetchPhysicalOwnership(
  module: LeafOwnershipModule,
  options?: { force?: boolean; userId?: number | null }
): Promise<PhysicalOwnershipSnapshot> {
  const force = options?.force ?? false;
  const userId = options?.userId;
  const key = physicalKey(module, userId);
  if (!force) {
    const cached = getCachedPhysicalOwnership(module, userId);
    if (cached && (cached.items?.length ?? 0) > 0) {
      return Promise.resolve(cached);
    }
  }
  const existing = physicalInflight.get(key);
  if (existing) return existing;

  const work = fetchLeafOwnership(module, { enriched: true })
    .then((data) =>
      setCachedPhysicalOwnership(
        module,
        {
          items: data.items || [],
          counts: data.counts || { owned: 0, signed: 0 },
        },
        userId
      )
    )
    .catch(() => {
      return (
        getCachedPhysicalOwnership(module, userId) ?? {
          items: [],
          counts: { owned: 0, signed: 0 },
        }
      );
    })
    .finally(() => {
      physicalInflight.delete(key);
    });

  physicalInflight.set(key, work);
  return work;
}

/** Warm Music + Physical modules after login. */
export function prefetchAllMediaCollections(userId?: number | null): void {
  void prefetchMediaCollections("music", { userId });
  void prefetchMediaCollections("movies", { userId });
  void prefetchMediaCollections("series", { userId });
  void prefetchMediaCollections("books", { userId });
  void prefetchMediaCollections("games", { userId });
  void prefetchPhysicalOwnership("movies", { userId });
  void prefetchPhysicalOwnership("series", { userId });
  void prefetchPhysicalOwnership("books", { userId });
  void prefetchPhysicalOwnership("games", { userId });
}
