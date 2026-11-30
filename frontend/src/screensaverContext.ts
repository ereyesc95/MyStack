import type { View } from "./types";

export type ScreensaverContext = {
  module: string;
  scope: string;
  bandId?: number | null;
  franchise?: string | null;
};

function franchiseLabel(id?: string | null): string | null {
  if (!id) return null;
  try {
    return decodeURIComponent(id).replace(/-/g, " ").trim() || null;
  } catch {
    return id.replace(/-/g, " ").trim() || null;
  }
}

/** Map current App view → screensaver playlist scope (null = no SS, e.g. hub). */
export function screensaverContextFromView(view: View): ScreensaverContext | null {
  switch (view.kind) {
    case "hub":
      return null;
    case "music": {
      if (view.releaseId && view.bandId != null) {
        return {
          module: "music",
          scope: "release",
          bandId: view.bandId,
        };
      }
      if (view.bandId != null) {
        return {
          module: "music",
          scope: "artist",
          bandId: view.bandId,
        };
      }
      return { module: "music", scope: "home" };
    }
    case "series": {
      const fran = franchiseLabel(view.franchiseId);
      if (fran || view.seriesId != null || view.subseriesId) {
        return {
          module: "series",
          scope: view.subseriesId || view.seriesId != null ? "leaf" : "franchise",
          franchise: fran,
        };
      }
      if (view.universeId != null) {
        return { module: "series", scope: "universe", franchise: fran };
      }
      return { module: "series", scope: "home" };
    }
    case "movies": {
      const fran = franchiseLabel(view.franchiseId);
      if (fran || view.filmId) {
        return {
          module: "movies",
          scope: view.filmId ? "leaf" : "franchise",
          franchise: fran,
        };
      }
      if (view.universeId != null) {
        return { module: "movies", scope: "universe", franchise: fran };
      }
      return { module: "movies", scope: "home" };
    }
    case "books": {
      const fran = franchiseLabel(view.franchiseId);
      if (fran || view.bookId) {
        return {
          module: "books",
          scope: view.bookId ? "leaf" : "franchise",
          franchise: fran,
        };
      }
      return { module: "books", scope: "home" };
    }
    case "games": {
      const fran = franchiseLabel(view.franchiseId);
      if (fran || view.gameId) {
        return {
          module: "games",
          scope: view.gameId ? "leaf" : "franchise",
          franchise: fran,
        };
      }
      return { module: "games", scope: "home" };
    }
    case "universe":
      // Universe spans modules — prefer series-style leaf art pool.
      return { module: "series", scope: "universe" };
    case "photos":
      return { module: "photos", scope: "home" };
    case "files":
      return { module: "files", scope: "home" };
    case "hobbies":
      return { module: "hobbies", scope: "home" };
    default:
      return null;
  }
}
