import { useEffect, useMemo, useState } from "react";
import {
  fetchFilterOptions,
  patchReleaseOverview,
  refreshReleaseMetadata,
} from "../../../api";
import type { ReleaseOverview } from "../../../types";
import ModalPortal from "../../ModalPortal";
import SearchableDropdown, {
  type DropdownOption,
} from "../../SearchableDropdown";

type GenreChip = { id: string; name: string };

type Props = {
  bandId: number;
  releaseId: string;
  data: ReleaseOverview;
  onClose: () => void;
  onSaved: () => void;
  /** Called after a fetch persisted new provider metadata (page can refresh its overview). */
  onMetadataFetched?: (overview: ReleaseOverview) => void;
};

type FetchKind = "metadata" | "description";

const FETCH_WAIT_COPY = "Fetching data/description, please wait.";

export default function ReleaseAboutEditModal({
  bandId,
  releaseId,
  data,
  onClose,
  onSaved,
  onMetadataFetched,
}: Props) {
  const [description, setDescription] = useState(data.description ?? "");
  const [producer, setProducer] = useState(data.producer ?? "");
  const [label, setLabel] = useState(data.label ?? "");
  const [genres, setGenres] = useState<GenreChip[]>(() =>
    data.subgenres.map((s) => ({ id: String(s.id), name: s.name }))
  );
  const [genreOptions, setGenreOptions] = useState<DropdownOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState<FetchKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFilterOptions()
      .then((opts) => {
        if (cancelled) return;
        const groups = opts.all_subgenre_groups?.length
          ? opts.all_subgenre_groups
          : opts.subgenre_groups;
        setGenreOptions(
          (groups || []).flatMap((g) =>
            g.items
              .filter((s) => s.name)
              .map((s) => ({
                value: String(s.id),
                label: s.name ?? "",
                group: g.genre,
              }))
          )
        );
      })
      .catch(() => {
        if (!cancelled) setGenreOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableGenres = useMemo(
    () =>
      genreOptions.filter(
        (o) =>
          !genres.some(
            (g) =>
              g.id === o.value ||
              g.name.toLowerCase() === o.label.toLowerCase()
          )
      ),
    [genreOptions, genres]
  );

  function addGenre(value: string) {
    const opt = genreOptions.find((o) => o.value === value);
    if (!opt) return;
    setGenres((prev) =>
      prev.some((g) => g.id === opt.value || g.name === opt.label)
        ? prev
        : [...prev, { id: opt.value, name: opt.label }]
    );
  }

  /** Fill-empty-only merge: never overwrites what the user already has in the modal. */
  async function handleFetch(kind: FetchKind) {
    if (fetching || saving) return;
    setFetching(kind);
    setError(null);
    try {
      const res = await refreshReleaseMetadata(
        bandId,
        releaseId,
        kind === "description"
      );
      const ov = res.overview;
      if (!res.ok && !ov) {
        setError(res.error ?? "Fetch failed");
        return;
      }
      if (ov) {
        const fetchedDescription = (ov.description ?? "").trim();
        if (fetchedDescription) {
          setDescription((prev) => (prev.trim() ? prev : fetchedDescription));
        }
        if (kind === "metadata") {
          const fetchedProducer = (ov.producer ?? "").trim();
          if (fetchedProducer) {
            setProducer((prev) => (prev.trim() ? prev : fetchedProducer));
          }
          const fetchedLabel = (ov.label ?? "").trim();
          if (fetchedLabel) {
            setLabel((prev) => (prev.trim() ? prev : fetchedLabel));
          }
          if (ov.subgenres?.length) {
            setGenres((prev) =>
              prev.length
                ? prev
                : ov.subgenres.map((s) => ({
                    id: String(s.id),
                    name: s.name,
                  }))
            );
          }
        }
        onMetadataFetched?.(ov);
      }
      if (!res.ok) setError(res.error ?? "Fetch failed");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setFetching(null);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await patchReleaseOverview(bandId, releaseId, {
        description,
        producer,
        label,
        subgenres: genres.map((g) => g.name.trim()).filter(Boolean),
      });
      onSaved();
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
        className="artist-word-cloud-modal__panel release-about-edit-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="artist-word-cloud-modal__head">
          <h3>Edit metadata</h3>
          <button
            type="button"
            className="artist-word-cloud-modal__close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        {error && <p className="error">{error}</p>}

        <div className="artist-admin-form release-about-edit-modal__form">
          <label className="release-about-edit-modal__field--description">
            <span className="release-about-edit-modal__field-label">
              Description
            </span>
            <span
              className="release-about-edit-modal__fetch-hint"
              role={fetching ? "status" : undefined}
              aria-live="polite"
            >
              {fetching ? (
                FETCH_WAIT_COPY
              ) : (
                <>
                  <button
                    type="button"
                    className="release-about-edit-modal__fetch-link"
                    disabled={saving}
                    onClick={() => void handleFetch("metadata")}
                  >
                    Fetch metadata
                  </button>
                  {", "}
                  <button
                    type="button"
                    className="release-about-edit-modal__fetch-link release-about-edit-modal__fetch-link--strong"
                    disabled={saving}
                    onClick={() => void handleFetch("description")}
                  >
                    Fetch description
                  </button>
                  {" or insert below:"}
                </>
              )}
            </span>
            <textarea
              className="release-about-edit-modal__textarea ms-scrollbar"
              rows={8}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="artist-admin-form__inline release-about-edit-modal__genres">
            <span className="artist-admin-form__inline-label">Genres</span>
            <div className="release-about-edit-modal__genre-body">
              {genres.length > 0 && (
                <div className="release-about-edit-modal__chips ms-scrollbar">
                  {genres.map((g) => (
                    <span key={g.id} className="series-about-edit__chip">
                      {g.name}
                      <button
                        type="button"
                        className="series-about-edit__chip-x"
                        aria-label={`Remove ${g.name}`}
                        disabled={saving}
                        onClick={() =>
                          setGenres((prev) =>
                            prev.filter((x) => x.id !== g.id)
                          )
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <SearchableDropdown
                key={genres.map((g) => g.id).join("|")}
                options={availableGenres}
                value=""
                onChange={addGenre}
                placeholder="Select a genre"
                visibleRows={8}
                portal
              />
            </div>
          </div>
          <label className="artist-admin-form__inline">
            <span className="artist-admin-form__inline-label">Producer</span>
            <input
              className="artist-admin-form__inline-field"
              type="text"
              placeholder="Separate with ;"
              value={producer}
              onChange={(e) => setProducer(e.target.value)}
            />
          </label>
          <label className="artist-admin-form__inline">
            <span className="artist-admin-form__inline-label">Label</span>
            <input
              className="artist-admin-form__inline-field"
              type="text"
              placeholder="Separate with ;"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
        </div>

        <div className="modal-actions-row">
          <button
            type="button"
            className="btn"
            disabled={saving || fetching != null}
            onClick={() => void handleSave()}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
