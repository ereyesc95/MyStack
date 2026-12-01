/** Physical (owned leaves) browse for Movies/Series/Books/Games Collections. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject, ReactNode } from "react";
import {
  commitOwnershipImport,
  exportOwnershipXlsx,
  previewOwnershipImport,
  setLeafOwnership,
  type LeafOwnershipModule,
  type PhysicalOwnershipItem,
} from "../api";
import { getStoredProfile } from "../auth";
import {
  getCachedPhysicalOwnership,
  prefetchPhysicalOwnership,
} from "../mediaCollectionsCache";
import ExpandableFilterSearch from "./ExpandableFilterSearch";
import { IconImport } from "./MenuIcons";

export type PhysicalCollectionBrowseApi = {
  importExcel: () => void;
  exportExcel: () => void;
};

type Props = {
  module: LeafOwnershipModule;
  unitNoun?: string;
  showSigned?: boolean;
  manageApiRef?: MutableRefObject<PhysicalCollectionBrowseApi | null>;
  onOpenItem: (item: PhysicalOwnershipItem) => void;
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

export default function PhysicalCollectionBrowse({
  module,
  unitNoun = "item",
  showSigned = false,
  manageApiRef,
  onOpenItem,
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
  const [importPreview, setImportPreview] = useState<{
    counts: Record<string, number>;
    rows: Record<string, unknown>[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => {
      const hay = [it.title, it.franchise, it.year, it.folder_path]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, search]);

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

  const clearOwned = async (item: PhysicalOwnershipItem) => {
    if (!item.folder_path) return;
    try {
      await setLeafOwnership({
        module,
        folder_path: item.folder_path,
        leaf_id: item.leaf_id,
        owned: false,
        signed: false,
      });
      window.dispatchEvent(
        new CustomEvent("leaf-ownership-changed", { detail: { module } })
      );
    } catch {
      /* ignore */
    }
  };

  const empty = !loading && items.length === 0;
  const emptyFiltered = !loading && items.length > 0 && filtered.length === 0;

  return (
    <div className="collection-browse physical-collection-browse">
      <div className="artist-browse-sticky">
        <div className="filter-subbar filter-subbar--single">
          <ExpandableFilterSearch
            value={search}
            onChange={setSearch}
            placeholder={`Search ${unitNoun}s…`}
          />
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
      ) : (
        <div className="collection-table-wrap">
          <table className="collection-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Franchise</th>
                <th>Year</th>
                {showSigned ? <th>Signed</th> : null}
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => (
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
                  <td>{it.franchise || "—"}</td>
                  <td>{it.year || "—"}</td>
                  {showSigned ? <td>{it.signed ? "Yes" : "—"}</td> : null}
                  <td>
                    <button
                      type="button"
                      className="btn"
                      title="Remove from Physical"
                      onClick={() => void clearOwned(it)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
