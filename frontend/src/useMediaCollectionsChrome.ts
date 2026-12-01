/** Hydrate COLLECTIONS tab chrome from session cache; refresh in background. */
import { useEffect, useState } from "react";
import type { HobbyCollection } from "./api";
import {
  getCachedMediaCollections,
  prefetchMediaCollections,
  type MediaCollectionsModule,
} from "./mediaCollectionsCache";

export function useMediaCollectionsChrome(
  module: MediaCollectionsModule,
  userId?: number | null,
  syncTick?: number
) {
  const cached = getCachedMediaCollections(module, userId);
  const [collections, setCollections] = useState<HobbyCollection[]>(
    () => cached?.collections ?? []
  );
  const [merchHasItems, setMerchHasItems] = useState(
    () => Boolean(cached?.merchHasItems)
  );
  const [ownedCount, setOwnedCount] = useState(() => cached?.ownedCount ?? 0);
  const [ready, setReady] = useState(() => cached != null);

  useEffect(() => {
    if (!userId) {
      setCollections([]);
      setMerchHasItems(false);
      setOwnedCount(0);
      setReady(true);
      return;
    }
    let cancelled = false;
    const apply = (snap: {
      collections: HobbyCollection[];
      merchHasItems?: boolean;
      ownedCount?: number;
    }) => {
      if (cancelled) return;
      setCollections(snap.collections || []);
      setMerchHasItems(Boolean(snap.merchHasItems));
      setOwnedCount(snap.ownedCount ?? 0);
      setReady(true);
    };
    const hit = getCachedMediaCollections(module, userId);
    if (hit) {
      apply(hit);
      void prefetchMediaCollections(module, { force: true, userId }).then(
        apply
      );
    } else {
      setReady(false);
      void prefetchMediaCollections(module, { force: true, userId }).then(
        apply
      );
    }
    const onMedia = () => {
      void prefetchMediaCollections(module, { force: true, userId }).then(
        apply
      );
    };
    const onOwned = (e: Event) => {
      const mod = (e as CustomEvent<{ module?: string }>).detail?.module;
      if (mod && mod !== module) return;
      onMedia();
    };
    window.addEventListener("collection-changed", onMedia);
    window.addEventListener("leaf-ownership-changed", onOwned);
    return () => {
      cancelled = true;
      window.removeEventListener("collection-changed", onMedia);
      window.removeEventListener("leaf-ownership-changed", onOwned);
    };
  }, [module, userId, syncTick]);

  return {
    collections,
    merchHasItems,
    ownedCount,
    ready,
  };
}
