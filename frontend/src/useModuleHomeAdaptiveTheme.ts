import { useEffect } from "react";
import {
  applyMediaTheme,
  beginArtistPageSession,
  colorsFromImageUrl,
  isAdaptiveThemeActive,
  isMediaPageThemeSessionActive,
  isPlaybackThemeActive,
} from "./mediaTheme";
import { getHomeAdaptivePref } from "./themes";

/**
 * Shared Adaptive for module homes: sample from backdrop / home-audio cover
 * and crossfade into the shared palette (same Adaptive across all modules).
 */
export function useModuleHomeAdaptiveTheme(
  sampleUrl: string | null | undefined,
  userId?: number
) {
  useEffect(() => {
    if (!getHomeAdaptivePref(userId)) return;
    if (!isMediaPageThemeSessionActive()) {
      beginArtistPageSession(userId);
    }
  }, [userId]);

  useEffect(() => {
    if (!sampleUrl) return;
    if (!getHomeAdaptivePref(userId) && !isAdaptiveThemeActive()) return;
    if (!isMediaPageThemeSessionActive() || !isAdaptiveThemeActive()) return;
    if (isPlaybackThemeActive()) return;
    let cancelled = false;
    void colorsFromImageUrl(sampleUrl).then((colors) => {
      if (cancelled || !colors || isPlaybackThemeActive()) return;
      if (!isMediaPageThemeSessionActive() || !isAdaptiveThemeActive()) return;
      applyMediaTheme(colors, userId);
    });
    return () => {
      cancelled = true;
    };
  }, [sampleUrl, userId]);

  useEffect(() => {
    if (!sampleUrl) return;
    const onRequest = () => {
      if (isPlaybackThemeActive()) return;
      if (!getHomeAdaptivePref(userId) && !isAdaptiveThemeActive()) return;
      void colorsFromImageUrl(sampleUrl).then((colors) => {
        if (!colors || isPlaybackThemeActive()) return;
        applyMediaTheme(colors, userId);
      });
    };
    window.addEventListener("adaptive-theme-requested", onRequest);
    return () =>
      window.removeEventListener("adaptive-theme-requested", onRequest);
  }, [sampleUrl, userId]);
}
