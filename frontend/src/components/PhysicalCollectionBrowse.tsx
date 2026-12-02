/** Physical (owned leaves) browse for Movies/Series/Books/Games Collections. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject, ReactNode } from "react";
import {
  commitOwnershipImport,
  exportOwnershipXlsx,
  previewOwnershipImport,
  type LeafOwnershipModule,
  type PhysicalOwnershipItem,
} from "../api";
import { getStoredProfile } from "../auth";
import {
  getCachedPhysicalOwnership,
  prefetchPhysicalOwnership,
} from "../mediaCollectionsCache";
import { withMediaAccess } from "../mediaFileUrl";
import CollectionLayoutPicker, {
  type CollectionLayout,
} from "./CollectionLayoutPicker";
import ExpandableFilterSearch from "./ExpandableFilterSearch";
import { IconImport } from "./MenuIcons";
import PhysicalCollectionModal from "./PhysicalCollectionModal";
import { HoverBubble } from "./music/collectionHover";

export type PhysicalCollectionBrowseApi = {
  importExcel: () => void;
  exportExcel: () => void;
};

type SortCol = "title" | "franchise" | "genres" | "year" | "autographs";

const COLUMNS: { key: SortCol; label: string }[] = [
  { key: "title", label: "TITLE" },
  { key: "franchise", label: "FRANCHISE" },
  { key: "genres", label: "GENRES" },
  { key: "year", label: "YEAR" },
  { key: "autographs", label: "AUTOGRAPHS" },
];

type Props = {
  module: LeafOwnershipModule;
  unitNoun?: string;
  showSigned?: boolean;
  isAdmin?: boolean;
  view?: CollectionLayout;
  onViewChange?: (next: CollectionLayout) => void;
  manageApiRef?: MutableRefObject<PhysicalCollectionBrowseApi | null>;
  onOpenItem: (item: PhysicalOwnershipItem) => void;
  onOpenFranchise?: (item: PhysicalOwnershipItem) => void;
  onInventoryChange?: (count: number) => void;
  belowFilters?: ReactNode;
};

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function PillList({ items }: { items: string[] }) {
  if (!items.length) return <>—</>;
  const shown = items.slice(0, 2);
  const rest = items.slice(2);
  return (
    <span className="collection-pills">
      {shown.map((label) => (
        <span key={label} className="collection-pill">
          {label}
        </span>
      ))}
      {rest.length > 0 ? (
        <span
          className="collection-pill collection-pill--more"
          title={rest.join(", ")}
        >
          +{rest.length}
        </span>
      ) : null}
    </span>
  );
}

function itemAutographs(item: PhysicalOwnershipItem): string[] {
  const list = (item.autographs || []).filter(Boolean);
  if (list.length > 0) return list;
  if (item.signed) return ["Signed"];
  return [];
}

function itemSortKey(item: PhysicalOwnershipItem, col: SortCol): string {
  switch (col) {
    case "title":
      return (item.title || item.folder_path || "").toLowerCase();
    case "franchise":
      return (item.franchise || "").toLowerCase();
    case "genres":
      return (item.genres || []).join(", ").toLowerCase();
    case "year":
      return String(item.year || "");
    case "autographs":
      return itemAutographs(item).join(", ").toLowerCase();
  }
}

export default function PhysicalCollectionBrowse({
  module,
  unitNoun = "item",
  showSigned: _showSigned = false,
  isAdmin = false,
  view,
  onViewChange,
  manageApiRef,
  onOpenItem,
  onOpenFranchise,
  onInventoryChange,
  belowFilters,
}: Props) {
  const userId = getStoredProfile()?.user_id;
  const cached = getCachedPhysicalOwnership(module, userId);
  const [items, setItems] = useState<PhysicalOwnershipItem[]>(
    () => cached?.items ?? []
  );
  const [loading, setLoading] = useState(() => !cached);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [localView, setLocalView] = useState<CollectionLayout>("list");
  const [sortCol, setSortCol] = useState<SortCol>("franchise");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [editingItem, setEditingItem] = useState<PhysicalOwnershipItem | null>(
    null
  );
  const [importPreview, setImportPreview] = useState<{
    counts: Record<string, number>;
    rows: Record<string, unknown>[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeView: CollectionLayout = view ?? localView;
  const handleViewChange = onViewChange ?? setLocalView;
  const showInlineLayoutPicker = view === undefined;

  const reload = useCallback(
    (force = true) => {
      const hit = !force ? getCachedPhysicalOwnership(module, userId) : null;
      if (!hit) setLoading(true);
      setError(null);
      return prefetchPhysicalOwnership(module, { force, userId })
        .then((data) => {
          const next = data.items || [];
          setItems(next);
          onInventoryChange?.(next.length);
        })
        .catch((e) => {
          setError(e instanceof Error ? e.message : String(e));
          if (!hit) setItems([]);
        })
        .finally(() => setLoading(false));
    },
    [module, userId, onInventoryChange]
  );

  useEffect(() => {
    void reload(!cached);
    const onChanged = (e: Event) => {
      const mod = (e as CustomEvent<{ module?: string }>).detail?.module;
      if (mod && mod !== module) return;
      void reload(true);
    };
    window.addEventListener("leaf-ownership-changed", onChanged);
    return () => window.removeEventListener("leaf-ownership-changed", onChanged);
    // Mount / module switch: cache hydrates first paint; force on ownership events.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module]);

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? items
      : items.filter((it) => {
          const hay = [
            it.title,
            it.franchise,
            it.year,
            it.platform,
            it.edition,
            it.format,
            it.notes,
            it.folder_path,
            ...(it.genres || []),
            ...itemAutographs(it),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = itemSortKey(a, sortCol);
      const bv = itemSortKey(b, sortCol);
      if (av !== bv) return av.localeCompare(bv, undefined, { numeric: true }) * dir;
      return (a.title || "").localeCompare(b.title || "", undefined, {
        sensitivity: "base",
        numeric: true,
      });
    });
  }, [items, search, sortCol, sortDir]);

  const onExport = useCallback(async () => {
    setBusy("Exporting…");
    try {
      const blob = await exportOwnershipXlsx(module);
      downloadBlob(blob, `${module}-physical.xlsx`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }, [module]);

  const onPickImport = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setBusy("Reading Excel…");
      try {
        const preview = await previewOwnershipImport(module, file);
        setImportPreview({ counts: preview.counts, rows: preview.rows });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Import preview failed");
      } finally {
        setBusy(null);
        if (fileRef.current) fileRef.current.value = "";
      }
    },
    [module]
  );

  useEffect(() => {
    if (!manageApiRef) return;
    manageApiRef.current = {
      importExcel: () => fileRef.current?.click(),
      exportExcel: () => void onExport(),
    };
    return () => {
      manageApiRef.current = null;
    };
  }, [manageApiRef, onExport]);

  const confirmImport = async () => {
    if (!importPreview) return;
    setBusy("Saving import…");
    try {
      await commitOwnershipImport(module, importPreview.rows);
      setImportPreview(null);
      window.dispatchEvent(
        new CustomEvent("leaf-ownership-changed", { detail: { module } })
      );
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(null);
    }
  };

  const empty = !loading && items.length === 0;
  const emptyFiltered = !loading && items.length > 0 && filtered.length === 0;
  const isCardView = activeView === "cover" || activeView === "banner";
  const isBannerView = activeView === "banner";
  const portraitCover =
    module === "movies" || module === "series" || module === "books";

  return (
    <div className="collection-browse physical-collection-browse">
      <div className="artist-browse-sticky">
        <div
          className={`filter-subbar${
            showInlineLayoutPicker
              ? " physical-collection-browse__subbar"
              : " filter-subbar--single"
          }`}
        >
          <ExpandableFilterSearch
            value={search}
            onChange={setSearch}
            placeholder={`Search ${unitNoun}s…`}
          />
          {showInlineLayoutPicker ? (
            <div className="physical-collection-browse__view-toggle">
              <CollectionLayoutPicker
                value={activeView}
                onChange={handleViewChange}
              />
            </div>
          ) : null}
        </div>
        {busy ? <p className="muted collection-browse__status">{busy}</p> : null}
        {error ? <p className="error collection-browse__status">{error}</p> : null}
      </div>

      {belowFilters}

      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        hidden
        onChange={(e) => void onPickImport(e.target.files?.[0] ?? null)}
      />

      {importPreview ? (
        <div className="collection-import-preview">
          <p>
            Import preview: add {importPreview.counts.add ?? 0}, update{" "}
            {importPreview.counts.update ?? 0}, skip{" "}
            {importPreview.counts.skip ?? 0} ({importPreview.rows.length} rows)
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void confirmImport()}
          >
            Confirm import
          </button>
          <button type="button" className="btn" onClick={() => setImportPreview(null)}>
            Cancel
          </button>
        </div>
      ) : null}

      {empty ? (
        <div className="collection-browse__empty">
          <p>No owned {unitNoun}s yet.</p>
          <p className="muted">
            Mark a leaf as Owned on its page, or use Import Excel in the menu.
          </p>
          <div className="collection-browse__empty-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => fileRef.current?.click()}
            >
              <IconImport className="collection-browse__empty-icon" />
              Import Excel
            </button>
          </div>
        </div>
      ) : emptyFiltered ? (
        <div className="collection-browse__empty">
          <p>No items match these filters.</p>
        </div>
      ) : isCardView ? (
        <div
          className={`media-release-grid collection-cards physical-collection-browse__cards${
            isBannerView
              ? " media-release-grid--banner collection-cards--banner"
              : ` collection-cards--cover${
                  portraitCover ? " physical-collection-browse__cards--portrait" : ""
                }`
          }`}
        >
          {filtered.map((it) => {
            const title = it.title || it.folder_path || unitNoun;
            const artUrl = isBannerView
              ? it.banner_url || it.cover_url
              : it.cover_url || it.banner_url;
            const logoUrl = it.logo_url;
            return (
              <article
                key={String(it.id ?? it.folder_path)}
                className={`media-release-card media-release-card--clickable collection-card${
                  isBannerView ? " media-release-card--banner" : ""
                }`}
                role="button"
                tabIndex={0}
                onClick={() => onOpenItem(it)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenItem(it);
                  }
                }}
              >
                <button
                  type="button"
                  className="physical-collection-browse__card-edit"
                  title="Edit in my collection"
                  aria-label={`Edit ${title} in collection`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingItem(it);
                  }}
                >
                  ✎
                </button>
                <span className="media-release-card__cover">
                  {artUrl ? (
                    <img
                      src={withMediaAccess(artUrl)}
                      alt=""
                      className="media-release-card__cover-img"
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                    />
                  ) : (
                    <span className="physical-collection-browse__card-ph">
                      {title.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
                <span className="media-release-card__dim" aria-hidden />
                <span className="media-release-card__hover">
                  {logoUrl ? (
                    <img
                      src={withMediaAccess(logoUrl)}
                      alt=""
                      className="media-release-card__logo"
                      draggable={false}
                    />
                  ) : (
                    <span className="media-release-card__title-hover">
                      {title}
                    </span>
                  )}
                </span>
                <span className="media-release-card__date">
                  {it.franchise ? (
                    onOpenFranchise ? (
                      <button
                        type="button"
                        className="media-release-card__source-artist physical-collection-browse__card-franchise"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFranchise(it);
                        }}
                      >
                        {it.franchise}
                      </button>
                    ) : (
                      <span className="media-release-card__source-artist">
                        {it.franchise}
                      </span>
                    )
                  ) : null}
                  {it.year ? (
                    <span className="media-release-card__date-label">
                      {it.year}
                    </span>
                  ) : null}
                </span>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="collection-table-wrap">
          <table className="collection-table">
            <thead>
              <tr>
                {COLUMNS.map((col) => (
                  <th key={col.key}>
                    <button type="button" onClick={() => toggleSort(col.key)}>
                      {col.label}
                      {sortCol === col.key
                        ? sortDir === "asc"
                          ? " ↑"
                          : " ↓"
                        : ""}
                    </button>
                  </th>
                ))}
                <th aria-label="ACTIONS" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => {
                const autographs = itemAutographs(it);
                return (
                  <tr key={String(it.id ?? it.folder_path)}>
                    <td>
                      <button
                        type="button"
                        className="linkish"
                        onClick={() => onOpenItem(it)}
                      >
                        {it.title || it.folder_path || unitNoun}
                      </button>
                    </td>
                    <td>
                      {it.franchise ? (
                        onOpenFranchise ? (
                          <button
                            type="button"
                            className="linkish"
                            onClick={() => onOpenFranchise(it)}
                          >
                            {it.franchise}
                          </button>
                        ) : (
                          it.franchise
                        )
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <PillList items={it.genres || []} />
                    </td>
                    <td>{it.year || "—"}</td>
                    <td>
                      <HoverBubble
                        content={
                          it.autograph_images && it.autograph_images.length > 0 ? (
                            <div className="collection-hover__photos">
                              {it.autograph_images.map((a) =>
                                a.url ? (
                                  <img
                                    key={a.folder_path || a.label}
                                    src={withMediaAccess(a.url)}
                                    alt={a.label}
                                  />
                                ) : null
                              )}
                            </div>
                          ) : null
                        }
                      >
                        <PillList items={autographs} />
                      </HoverBubble>
                    </td>
                    <td className="collection-table__edit">
                      <button
                        type="button"
                        className="btn physical-collection-browse__edit-btn"
                        title="Edit in my collection"
                        onClick={() => setEditingItem(it)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editingItem ? (
        <PhysicalCollectionModal
          open
          module={module}
          item={editingItem}
          unitNoun={unitNoun}
          isAdmin={isAdmin}
          onClose={() => setEditingItem(null)}
          onSaved={() => void reload(true)}
        />
      ) : null}
    </div>
  );
}
