import { useEffect, useMemo, useState } from "react";
import {
  fetchReleaseLyrics,
  fetchReleaseTracklist,
  saveTrackLyrics,
} from "../../../api";
import type { ReleaseTrackItem } from "../../../types";
import { trackDisplayTitle, trackMainTitle } from "./releaseTrackPanelMeta";
import { invalidateWordCloud } from "../../../wordCloudInvalidation";
import ModalPortal from "../../ModalPortal";
import { IconDoc } from "../../MenuIcons";

type Props = {
  bandId: number;
  releaseId: string;
  artistName: string;
  onClose: () => void;
  onSaved: () => void;
};

type PendingLrc = {
  content: string;
  fileName: string;
};

type UniqueTrack = {
  id: string;
  title: string;
  mainTitle: string;
  paths: string[];
  has_synced_lrc: boolean;
};

function allTracks(
  editions: { groups: { tracks: ReleaseTrackItem[] }[] }[]
): ReleaseTrackItem[] {
  return editions.flatMap((ed) => ed.groups.flatMap((g) => g.tracks));
}

function uniqueTracksByMainTitle(tracks: ReleaseTrackItem[]): UniqueTrack[] {
  const byKey = new Map<string, UniqueTrack>();
  for (const track of tracks) {
    const mainTitle = trackMainTitle(track.title);
    const key = mainTitle.toLowerCase();
    const existing = byKey.get(key);
    if (existing) {
      existing.paths.push(track.play_path);
      existing.has_synced_lrc =
        existing.has_synced_lrc || Boolean(track.has_synced_lrc);
    } else {
      byKey.set(key, {
        id: key,
        title: trackDisplayTitle(track.title),
        mainTitle,
        paths: [track.play_path],
        has_synced_lrc: Boolean(track.has_synced_lrc),
      });
    }
  }
  return [...byKey.values()];
}

function plainFromLrc(raw: string): string {
  return raw
    .replace(/\[[^\]]+\]/g, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function hasLrcTimestamps(raw: string): boolean {
  return /\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/.test(raw);
}

export default function ReleaseLyricsSetModal({
  bandId,
  releaseId,
  artistName,
  onClose,
  onSaved,
}: Props) {
  const [tracks, setTracks] = useState<UniqueTrack[]>([]);
  const [pending, setPending] = useState<Record<string, PendingLrc>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchResult, setFetchResult] = useState<string | null>(null);

  async function handleFetchLyrics() {
    if (fetching) return;
    setFetching(true);
    setFetchResult(null);
    setError(null);
    try {
      // Non-forced: the server skips tracks that already have lyrics, so
      // existing lyrics are never overwritten.
      const res = await fetchReleaseLyrics(bandId, releaseId, false);
      if (!res.ok) {
        setError(res.error || "Lyrics fetch failed");
        return;
      }
      setFetchResult(
        `Lyrics fetched: ${res.fetched ?? 0} saved · ${res.skipped ?? 0} skipped · ${res.not_found ?? 0} not found`
      );
      if ((res.fetched ?? 0) > 0) {
        onSaved();
        invalidateWordCloud(bandId);
      }
      // Refresh rows so newly fetched tracks show Synced; keep queued files.
      try {
        const payload = await fetchReleaseTracklist(bandId, releaseId);
        setTracks((prev) => {
          const fresh = uniqueTracksByMainTitle(allTracks(payload.editions));
          const prevById = new Map(prev.map((t) => [t.id, t]));
          return fresh.map((t) => {
            const old = prevById.get(t.id);
            return old
              ? { ...t, has_synced_lrc: t.has_synced_lrc || old.has_synced_lrc }
              : t;
          });
        });
      } catch {
        /* rows keep their previous state */
      }
    } catch (e) {
      setError(e instanceof Error ? e.message || "Lyrics fetch failed" : String(e));
    } finally {
      setFetching(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void fetchReleaseTracklist(bandId, releaseId)
      .then((payload) => {
        if (cancelled) return;
        setTracks(uniqueTracksByMainTitle(allTracks(payload.editions)));
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bandId, releaseId]);

  const changedCount = useMemo(() => Object.keys(pending).length, [pending]);

  async function handleFileChange(track: UniqueTrack, file: File | null) {
    if (!file) {
      setPending((prev) => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
      return;
    }
    try {
      const content = (await file.text()).trim();
      if (!content) {
        setError("The selected file is empty.");
        return;
      }
      if (!hasLrcTimestamps(content)) {
        setError("LRC files must include timestamps like [00:12.34].");
        return;
      }
      setError(null);
      setPending((prev) => ({
        ...prev,
        [track.id]: { content, fileName: file.name },
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleSave() {
    if (!changedCount) return;
    setSaving(true);
    setError(null);
    try {
      for (const track of tracks) {
        const item = pending[track.id];
        if (!item) continue;
        const plain = plainFromLrc(item.content);
        if (!plain) {
          throw new Error(`Could not read lyrics from ${item.fileName}.`);
        }
        for (const playPath of track.paths) {
          await saveTrackLyrics({
            artist: artistName,
            title: track.mainTitle,
            play_path: playPath,
            lyrics: plain,
            synced_lyrics: item.content,
            band_id: bandId,
          });
        }
      }
      onSaved();
      invalidateWordCloud(bandId);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="artist-word-cloud-modal__panel release-lyrics-set-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="artist-word-cloud-modal__head">
          <h3>Set lyrics</h3>
          <button
            type="button"
            className="artist-word-cloud-modal__close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        {fetching ? (
          <p
            className="release-lyrics-set-modal__hint muted"
            role="status"
            aria-live="polite"
          >
            Fetching lyrics, please wait.
          </p>
        ) : (
          <>
            <p className="release-lyrics-set-modal__hint muted">
              Select one file per song.{" "}
              <button
                type="button"
                className="lyrics-source-link lyrics-source-link--button"
                disabled={loading || saving}
                onClick={() => void handleFetchLyrics()}
              >
                <strong>Fetch lyrics</strong>
              </button>{" "}
              or find more synced lyrics{" "}
              <a
                href="https://lrclib.net"
                target="_blank"
                rel="noopener noreferrer"
                className="lyrics-source-link"
              >
                <strong>here</strong>
              </a>
              .
            </p>
            {fetchResult && (
              <p
                className="release-lyrics-set-modal__hint release-lyrics-set-modal__result muted"
                role="status"
              >
                {fetchResult}
              </p>
            )}
          </>
        )}

        {error && <p className="error">{error}</p>}
        {loading && <p className="muted">Loading tracks…</p>}

        {!loading && tracks.length > 0 && (
          <ul className="release-lyrics-set-modal__list ms-scrollbar">
            {tracks.map((track) => {
              const queued = pending[track.id];
              return (
                <li key={track.id} className="release-lyrics-set-modal__item">
                  <div className="release-lyrics-set-modal__row">
                    <span
                      className="release-lyrics-set-modal__title"
                      title={track.title}
                    >
                      {track.title}
                    </span>
                    <label
                      className="release-lyrics-set-modal__file"
                      title={queued ? queued.fileName : "Choose .lrc file"}
                    >
                      <IconDoc className="release-lyrics-set-modal__file-icon" />
                      <input
                        type="file"
                        accept=".lrc,text/plain"
                        className="release-lyrics-set-modal__file-input"
                        aria-label={`Choose .lrc file for ${track.title}`}
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          void handleFileChange(track, file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {queued ? (
                      <span className="lyrics-status-badge lyrics-status-badge--queued">
                        Ready
                      </span>
                    ) : track.has_synced_lrc ? (
                      <span className="lyrics-status-badge lyrics-status-badge--synced">
                        Synced
                      </span>
                    ) : (
                      <span
                        className="release-lyrics-set-modal__badge-spacer"
                        aria-hidden
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="modal-actions-row">
          <button
            type="button"
            className="btn"
            disabled={saving || loading || fetching || changedCount === 0}
            onClick={() => void handleSave()}
          >
            {saving
              ? "Saving…"
              : changedCount > 0
                ? `Save ${changedCount} file${changedCount === 1 ? "" : "s"}`
                : "Save"}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
