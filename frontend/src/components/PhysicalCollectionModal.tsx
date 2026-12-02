import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchPhysicalOwnershipDetail,
  setLeafOwnership,
  syncPhysicalOwnershipLocal,
  type LeafOwnershipModule,
  type PhysicalArtworkEntry,
  type PhysicalOwnershipDetail,
  type PhysicalOwnershipItem,
} from "../api";
import { formatTrackDate } from "../formatDate";
import { withMediaAccess } from "../mediaFileUrl";
import { IconPlus, IconSync, IconTrash } from "./MenuIcons";
import ModalPortal from "./ModalPortal";

type Props = {
  open: boolean;
  module: LeafOwnershipModule;
  item: PhysicalOwnershipItem | null;
  unitNoun?: string;
  isAdmin?: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

const FORMAT_OPTIONS: Record<LeafOwnershipModule, readonly string[]> = {
  movies: [
    "",
    "Blu-ray",
    "4K UHD",
    "DVD",
    "Steelbook",
    "Box Set",
    "VHS",
    "LaserDisc",
    "Digital",
  ],
  series: [
    "",
    "Blu-ray",
    "4K UHD",
    "DVD",
    "Steelbook",
    "Box Set",
    "VHS",
    "Digital",
  ],
  books: [
    "",
    "Hardcover",
    "Paperback",
    "Manga",
    "Omnibus",
    "Box Set",
    "Comic",
    "Digital",
  ],
  games: [
    "",
    "CIB",
    "Boxed",
    "Disc",
    "Cartridge",
    "Collector's Edition",
    "Steelbook",
    "Digital",
  ],
};

const MODULE_SECTION_TITLE: Record<LeafOwnershipModule, string> = {
  movies: "Film",
  series: "Series",
  books: "Book",
  games: "Game",
};

const ARTWORK_ORDER = [
  "Cover",
  "Branding",
  "Autographs",
  "Photo",
  "Photocards",
  "Extras",
  "Gallery",
  "Other",
] as const;

function parseCommaList(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function sourceClass(label: string | undefined) {
  const low = (label || "").toLowerCase();
  if (low === "none" || low.split(/[/|,]/).every((p) => p.trim() === "none")) {
    return "collection-modal__none";
  }
  return undefined;
}

function orderedArtworkGroups(
  artwork: Record<string, PhysicalArtworkEntry[]> | undefined
): [string, PhysicalArtworkEntry[]][] {
  if (!artwork) return [];
  const entries = Object.entries(artwork).filter(
    ([, items]) => Array.isArray(items) && items.length > 0
  );
  entries.sort((a, b) => {
    const ia = ARTWORK_ORDER.indexOf(a[0] as (typeof ARTWORK_ORDER)[number]);
    const ib = ARTWORK_ORDER.indexOf(b[0] as (typeof ARTWORK_ORDER)[number]);
    if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    return a[0].localeCompare(b[0], undefined, { sensitivity: "base" });
  });
  return entries;
}

function dispatchOwnershipChanged(module: LeafOwnershipModule) {
  window.dispatchEvent(
    new CustomEvent("leaf-ownership-changed", { detail: { module } })
  );
}

export default function PhysicalCollectionModal({
  open,
  module,
  item,
  unitNoun = "item",
  isAdmin: _isAdmin = false,
  onClose,
  onSaved,
}: Props) {
  const folderPath = item?.folder_path || "";
  const leafId = item?.leaf_id ?? null;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [previewArt, setPreviewArt] = useState<PhysicalArtworkEntry | null>(null);

  const [localExists, setLocalExists] = useState(true);
  const [title, setTitle] = useState("");
  const [franchise, setFranchise] = useState("");
  const [year, setYear] = useState("");
  const [dateIso, setDateIso] = useState("");
  const [platform, setPlatform] = useState("");
  const [genres, setGenres] = useState("");
  const [owned, setOwned] = useState(true);
  const [signed, setSigned] = useState(false);
  const [edition, setEdition] = useState("");
  const [format, setFormat] = useState("");
  const [autographs, setAutographs] = useState("");
  const [notes, setNotes] = useState("");
  const [artwork, setArtwork] = useState<
    Record<string, PhysicalArtworkEntry[]> | undefined
  >(undefined);
  const [autographImages, setAutographImages] = useState<PhysicalArtworkEntry[]>(
    []
  );
  const [localMeta, setLocalMeta] = useState<{
    title: string;
    franchise: string;
    year: string;
    genres: string[];
  }>({ title: "", franchise: "", year: "", genres: [] });

  function applyDetail(data: PhysicalOwnershipDetail | PhysicalOwnershipItem) {
    setLocalExists(data.local !== false);
    setTitle(data.title || "");
    setFranchise(data.franchise || "");
    setYear(data.year || "");
    setDateIso(data.date_iso || "");
    setPlatform(data.platform || "");
    setGenres((data.genres || []).join(", "));
    setOwned(Boolean(data.owned ?? true));
    setSigned(Boolean(data.signed ?? false));
    setEdition(data.edition || "");
    setFormat(data.format || "");
    setAutographs((data.autographs || []).join(", "));
    setNotes(data.notes || "");
    setAutographImages(data.autograph_images || []);
    if ("artwork" in data) {
      setArtwork(data.artwork);
      setLocalMeta({
        title: data.local_title || data.title || "",
        franchise: data.local_franchise || data.franchise || "",
        year: data.local_year || data.year || "",
        genres: data.local_genres || data.genres || [],
      });
    }
  }

  useEffect(() => {
    if (!open || !item || !folderPath) return;
    let cancelled = false;
    setError(null);
    setToast(null);
    setConfirmRemove(false);
    setPreviewArt(null);
    applyDetail(item);
    setLoading(true);

    void fetchPhysicalOwnershipDetail(module, folderPath)
      .then((detail) => {
        if (cancelled) return;
        applyDetail(detail);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, module, folderPath, item]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const artworkGroups = useMemo(() => orderedArtworkGroups(artwork), [artwork]);
  const totalImages = useMemo(
    () => artworkGroups.reduce((acc, [, list]) => acc + list.length, 0),
    [artworkGroups]
  );

  // Map autograph names to local Autograph - * images (same pattern as Music Records).
  const linkedAutographs = useMemo(() => {
    const byName = new Map<string, PhysicalArtworkEntry>();
    for (const img of autographImages) {
      const key = (img.label || "").trim().toLowerCase();
      if (key && !byName.has(key)) byName.set(key, img);
    }
    const typed = parseCommaList(autographs);
    const linked: { label: string; image: PhysicalArtworkEntry | null }[] = [];
    const seen = new Set<string>();
    for (const name of typed) {
      const key = name.toLowerCase();
      seen.add(key);
      linked.push({ label: name, image: byName.get(key) ?? null });
    }
    // Also surface any local Autograph - * images not yet listed in text field.
    for (const img of autographImages) {
      const key = (img.label || "").trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        linked.push({ label: img.label, image: img });
      }
    }
    return linked;
  }, [autographs, autographImages]);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !open) return;
    const check = () => {
      el.classList.toggle("is-scrollable", el.scrollHeight > el.clientHeight + 2);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [open, artworkGroups, folderPath, genres, edition, format, autographs, notes]);

  async function handleSyncLocal() {
    if (!folderPath) {
      setToast("No linked local folder to sync.");
      return;
    }
    setSyncing(true);
    setError(null);
    try {
      const data = await syncPhysicalOwnershipLocal(module, folderPath, leafId);
      setLocalExists(Boolean(data.local));
      setArtwork(data.artwork);
      setAutographImages(data.autograph_images || []);
      const syncedAuto = data.autographs || [];
      setAutographs(syncedAuto.join(", "));
      if (syncedAuto.length > 0) {
        setSigned(true);
        setOwned(true);
      }
      if (!title.trim() && data.title) setTitle(data.title);
      if (!franchise.trim() && data.franchise) setFranchise(data.franchise);
      if (!year.trim() && data.year) setYear(data.year);
      if (data.date_iso) setDateIso(data.date_iso);
      if (data.platform) setPlatform(data.platform);
      if (!genres.trim() && data.genres?.length) {
        setGenres(data.genres.join(", "));
      }
      setLocalMeta({
        title: data.title || "",
        franchise: data.franchise || "",
        year: data.year || "",
        genres: data.genres || [],
      });
      if (!data.local) {
        setToast("Local folder not found on disk.");
      } else {
        const count = data.total_images ?? 0;
        const autoCount = syncedAuto.length;
        setToast(
          `Synced ${count} local image${count === 1 ? "" : "s"}${
            autoCount
              ? ` (${autoCount} autograph${autoCount === 1 ? "" : "s"})`
              : ""
          }.`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  }

  async function handleSave() {
    if (!folderPath) return;
    if (!owned && !signed) {
      setConfirmRemove(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const parsedGenres = parseCommaList(genres);
      const parsedAutographs = parseCommaList(autographs);
      const trimmedTitle = title.trim();
      const trimmedFranchise = franchise.trim();
      const trimmedYear = year.trim();

      // Store null when matching local parsed defaults so future folder/DB updates stay live.
      const titleOverride =
        localMeta.title && trimmedTitle === localMeta.title ? null : trimmedTitle || null;
      const franchiseOverride =
        localMeta.franchise && trimmedFranchise === localMeta.franchise
          ? null
          : trimmedFranchise || null;
      const yearOverride =
        localMeta.year && trimmedYear === localMeta.year ? null : trimmedYear || null;

      await setLeafOwnership({
        module,
        folder_path: folderPath,
        leaf_id: leafId,
        owned: owned || signed,
        signed,
        title: titleOverride,
        franchise: franchiseOverride,
        year: yearOverride,
        edition: edition.trim() || null,
        format: format.trim() || null,
        genres: parsedGenres,
        autographs: parsedAutographs,
        notes: notes.trim() || null,
      });
      dispatchOwnershipChanged(module);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveConfirmed() {
    if (!folderPath) return;
    setSaving(true);
    setConfirmRemove(false);
    setError(null);
    try {
      await setLeafOwnership({
        module,
        folder_path: folderPath,
        leaf_id: leafId,
        owned: false,
        signed: false,
      });
      dispatchOwnershipChanged(module);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  const formatOptions = useMemo(() => {
    const base = FORMAT_OPTIONS[module] ?? FORMAT_OPTIONS.movies;
    if (format && !base.includes(format)) {
      return [...base, format];
    }
    return base;
  }, [module, format]);

  if (!open || !item) return null;

  const heading = "Edit in my collection";

  const yearDisplay =
    dateIso && year && dateIso.startsWith(year)
      ? formatTrackDate(dateIso) || year
      : year;

  return (
    <ModalPortal
      onClose={() => {
        if (previewArt) {
          setPreviewArt(null);
          return;
        }
        onClose();
      }}
    >
      <div
        className="modal-panel collection-modal physical-collection-modal"
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal-panel-header collection-modal__header">
          <h3>{heading}</h3>
          <button
            type="button"
            className="modal-close-x artist-word-cloud-modal__close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        <div className="collection-modal__scroll" ref={scrollRef}>
          {folderPath ? (
            <p className="muted collection-modal__hint collection-modal__linked">
              <span className="collection-badge">
                {localExists ? "Linked" : "Missing"}
              </span>{" "}
              {folderPath}
            </p>
          ) : null}

          {toast ? (
            <p className="collection-modal__toast" role="status">
              {toast}
            </p>
          ) : null}

          {loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <div className="collection-modal__body">
              {error ? <p className="error">{error}</p> : null}

              <div className="collection-modal__columns">
                <section className="collection-modal__col">
                  <h4 className="collection-modal__section-title">
                    {MODULE_SECTION_TITLE[module]}
                  </h4>
                  <EditableField
                    label="Title"
                    value={title}
                    onChange={setTitle}
                    editable
                  />
                  <EditableField
                    label="Franchise"
                    value={franchise}
                    onChange={setFranchise}
                    editable
                  />
                  <EditableField
                    label="Year"
                    value={year}
                    displayValue={yearDisplay}
                    onChange={setYear}
                    editable
                  />
                  {module === "games" && platform ? (
                    <EditableField
                      label="Platform"
                      value={platform}
                      onChange={() => undefined}
                      editable={false}
                    />
                  ) : null}
                  <EditableField
                    label="Genres"
                    value={genres}
                    onChange={setGenres}
                    editable
                  />
                </section>

                <section className="collection-modal__col">
                  <h4 className="collection-modal__section-title">Physical</h4>
                  <EditableField
                    label="Owned"
                    value={owned ? "Yes" : "No"}
                    onChange={(next) => {
                      const isYes = next === "Yes";
                      setOwned(isYes);
                      if (!isYes) setSigned(false);
                    }}
                    options={["Yes", "No"]}
                    editable
                  />
                  <EditableField
                    label="Signed"
                    value={signed ? "Yes" : "No"}
                    onChange={(next) => {
                      const isYes = next === "Yes";
                      setSigned(isYes);
                      if (isYes) setOwned(true);
                    }}
                    options={["No", "Yes"]}
                    editable
                  />
                  <EditableField
                    label="Edition"
                    value={edition}
                    onChange={setEdition}
                    noneClass
                    editable
                  />
                  <EditableField
                    label="Format"
                    value={format}
                    onChange={setFormat}
                    options={formatOptions}
                    noneClass
                    editable
                  />
                  <EditableField
                    label="Autographs"
                    value={autographs}
                    onChange={setAutographs}
                    noneClass
                    editable
                  />
                  {linkedAutographs.some((a) => a.image?.url) ? (
                    <div className="physical-collection-modal__autograph-links">
                      {linkedAutographs.map((entry) =>
                        entry.image?.url ? (
                          <button
                            key={entry.label}
                            type="button"
                            className="physical-collection-modal__autograph-chip"
                            title={`View ${entry.image.canonical || entry.label}`}
                            onClick={() => setPreviewArt(entry.image)}
                          >
                            <img
                              src={withMediaAccess(entry.image.url)}
                              alt=""
                              className="physical-collection-modal__autograph-thumb"
                              loading="lazy"
                              decoding="async"
                            />
                            <span>{entry.label}</span>
                          </button>
                        ) : null
                      )}
                    </div>
                  ) : null}
                  <EditableField
                    label="Notes"
                    value={notes}
                    onChange={setNotes}
                    multiline
                    noneClass
                    editable
                  />
                </section>
              </div>

              <div className="collection-modal__artwork">
                <h4 className="collection-modal__section-title">
                  Artwork{totalImages > 0 ? ` (${totalImages})` : ""}
                </h4>
                {artworkGroups.length > 0 ? (
                  <div className="collection-modal__artwork-cols">
                    {artworkGroups.map(([group, items]) => (
                      <div key={group}>
                        <h5 className="collection-modal__artwork-group">
                          {group}
                        </h5>
                        <ul>
                          {items.map((it) => (
                            <li
                              key={`${group}-${it.folder_path || it.canonical || it.label}`}
                            >
                              {it.url ? (
                                <button
                                  type="button"
                                  className="physical-collection-modal__art-link"
                                  title={it.folder_path || it.canonical || it.label}
                                  onClick={() => setPreviewArt(it)}
                                >
                                  {it.label}
                                </button>
                              ) : (
                                it.label
                              )}
                              {it.source ? (
                                <span className="collection-modal__art-source">
                                  {" "}
                                  ({it.source})
                                </span>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted collection-modal__hint">
                    No local images found in this folder yet. Add images under{" "}
                    <code>Gallery/Covers</code>, <code>Gallery/Branding</code>, or{" "}
                    <code>[Artwork]</code> (use <code>Autograph - Name</code> for
                    autographs), then click Sync local files.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <footer className="modal__footer collection-modal__footer">
          <button
            type="button"
            className="btn btn--danger collection-modal__remove"
            onClick={() => setConfirmRemove(true)}
            disabled={saving || syncing}
          >
            <IconTrash className="collection-modal__btn-icon" />
            Remove from collection
          </button>
          <div className="collection-modal__footer-right">
            {folderPath ? (
              <button
                type="button"
                className="btn collection-modal__sync"
                onClick={() => void handleSyncLocal()}
                disabled={saving || syncing}
              >
                <IconSync className="collection-modal__btn-icon" />
                {syncing ? "Syncing…" : "Sync local files"}
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn--primary collection-modal__add"
              onClick={() => void handleSave()}
              disabled={saving || syncing || !title.trim()}
            >
              <IconPlus className="collection-modal__btn-icon" />
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </footer>

        {confirmRemove ? (
          <div className="collection-modal__confirm" role="alertdialog">
            <p>Remove this {unitNoun} from your collection?</p>
            <div className="collection-modal__confirm-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setConfirmRemove(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => void handleRemoveConfirmed()}
                disabled={saving}
              >
                Remove
              </button>
            </div>
          </div>
        ) : null}

        {previewArt?.url ? (
          <div
            className="physical-collection-modal__preview"
            role="dialog"
            aria-label={previewArt.canonical || previewArt.label}
            onClick={() => setPreviewArt(null)}
          >
            <div
              className="physical-collection-modal__preview-card"
              onClick={(e) => e.stopPropagation()}
            >
              <header className="physical-collection-modal__preview-head">
                <span className="physical-collection-modal__preview-title">
                  {previewArt.canonical || previewArt.label}
                </span>
                <div className="physical-collection-modal__preview-actions">
                  <a
                    href={withMediaAccess(previewArt.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                  >
                    Open
                  </a>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setPreviewArt(null)}
                  >
                    Close
                  </button>
                </div>
              </header>
              <div className="physical-collection-modal__preview-img-wrap">
                <img
                  src={withMediaAccess(previewArt.url)}
                  alt={previewArt.canonical || previewArt.label}
                  className="physical-collection-modal__preview-img"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </ModalPortal>
  );
}

type EditableFieldProps = {
  label: string;
  value: string;
  displayValue?: string;
  onChange: (next: string) => void;
  options?: readonly string[];
  multiline?: boolean;
  noneClass?: boolean;
  editable?: boolean;
};

function EditableField({
  label,
  value,
  displayValue,
  onChange,
  options,
  multiline,
  noneClass,
  editable = false,
}: EditableFieldProps) {
  const [editing, setEditing] = useState(false);
  const shown = (displayValue ?? value).trim();
  const isEmpty = !shown;
  const text = isEmpty ? "None" : shown;

  if (editable && editing) {
    if (options) {
      return (
        <div className="collection-modal__row collection-modal__row--editing">
          <span className="collection-modal__row-label">{label}:</span>
          <select
            autoFocus
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setEditing(false);
            }}
            onBlur={() => setEditing(false)}
          >
            {options.map((opt) => (
              <option key={opt || "__none__"} value={opt}>
                {opt || "None"}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (multiline) {
      return (
        <div className="collection-modal__row collection-modal__row--editing">
          <span className="collection-modal__row-label">{label}:</span>
          <textarea
            autoFocus
            rows={2}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setEditing(false)}
          />
        </div>
      );
    }
    return (
      <div className="collection-modal__row collection-modal__row--editing">
        <span className="collection-modal__row-label">{label}:</span>
        <input
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setEditing(false);
          }}
        />
      </div>
    );
  }

  const valueInner = (
    <>
      <span
        className={
          isEmpty || (noneClass && sourceClass(value))
            ? "collection-modal__none"
            : undefined
        }
      >
        {text}
      </span>
      {editable ? (
        <span className="collection-modal__edit-icon" aria-hidden>
          ✎
        </span>
      ) : null}
    </>
  );

  return (
    <div className="collection-modal__row">
      <span className="collection-modal__row-label">{label}:</span>
      {editable ? (
        <button
          type="button"
          className="collection-modal__row-value"
          onClick={() => setEditing(true)}
        >
          {valueInner}
        </button>
      ) : (
        <span className="collection-modal__row-value collection-modal__row-value--static">
          {valueInner}
        </span>
      )}
    </div>
  );
}
