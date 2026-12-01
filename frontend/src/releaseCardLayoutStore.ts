/**
 * Live-shared release card layout (cover / banner / list).
 * One preference for Music catalog albums, artist pages, franchise/leaf, universes.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { ReleaseCardLayout } from "./types";
import {
  getStoredReleaseCardLayout,
  saveReleaseCardLayout,
} from "./themes";

let currentUserId: number | null = null;
let current: ReleaseCardLayout = "cover";
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

export function hydrateReleaseCardLayout(userId: number | null) {
  const nextUser = userId;
  const next =
    nextUser != null ? getStoredReleaseCardLayout(nextUser) : "cover";
  if (nextUser === currentUserId && next === current) return;
  currentUserId = nextUser;
  current = next;
  notify();
}

export function getReleaseCardLayout(): ReleaseCardLayout {
  return current;
}

export function setReleaseCardLayoutValue(next: ReleaseCardLayout) {
  if (next !== "cover" && next !== "banner" && next !== "list") return;
  if (next === current) return;
  current = next;
  if (currentUserId != null) saveReleaseCardLayout(currentUserId, next);
  notify();
}

export function subscribeReleaseCardLayout(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Subscribe to the shared release-card layout; hydrates when userId changes. */
export function useReleaseCardLayout(
  userId: number | null | undefined
): [ReleaseCardLayout, (next: ReleaseCardLayout) => void] {
  useEffect(() => {
    hydrateReleaseCardLayout(userId ?? null);
  }, [userId]);
  const value = useSyncExternalStore(
    subscribeReleaseCardLayout,
    getReleaseCardLayout,
    () => "cover" as ReleaseCardLayout
  );
  return [value, setReleaseCardLayoutValue];
}
