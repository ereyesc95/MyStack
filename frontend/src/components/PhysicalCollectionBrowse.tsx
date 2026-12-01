/** Physical (owned leaves) browse for Movies/Series/Books/Games Collections. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  commitOwnershipImport,
  exportOwnershipXlsx,
  fetchLeafOwnership,
  previewOwnershipImport,
  setLeafOwnership,
  type LeafOwnershipModule,
  type PhysicalOwnershipItem,
} from "../api";
import ExpandableFilterSearch from "./ExpandableFilterSearch";
import { IconImport, IconPage } from "./MenuIcons";

type Props = {
  module: LeafOwnershipModule;
  unitNoun?: string;
  showSigned?: boolean;
  onOpenItem: (item: PhysicalOwnershipItem) => void;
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
  onOpenItem,
}: Props) {
  const [items, setItems] = useState<PhysicalOwnershipItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [importPreview, setImportPreview] = useState<{
    counts: Record<string, number>;
    rows: Record<string, unknown>[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    return fetchLeafOwnership(module, { enriched: true })
      .then((data) => setItems(data.items || []))
      .catch((e) => {
        setError(e instanceof Error ? e.message : String(e));
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, [module]);

  useEffect(() => {
    void reload();
    const onChanged = (e: Event) => {
      const mod = (e as CustomEvent<{ module?: string }>).detail?.module;
      if (mod && mod !== module) return;
      void reload();
    };
    window.addEventListener("leaf-ownership-changed", onChanged);
    return () => window.removeEventListener("leaf-ownership-changed", onChanged);
  }, [module, reload]);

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

  const onExport = async () => {
    setBusy("Exporting…");
    try {
      const blob = await exportOwnershipXlsx(module);
      downloadBlob(blob, `${module}-physical.xlsx`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(null);
    }
  };

  const onPickImport = async (file: File | null) => {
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
  };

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
      <div className="collection-browse__sticky artist-browse-sticky">
        <div className="collection-browse__toolbar">
          <div className="collection-browse__actions">
            <button type="button" className="btn" onClick={() => void onExport()}>
              <IconPage className="collection-browse__empty-icon" />
              Export Excel
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => fileRef.current?.click()}
            >
              <IconImport className="collection-browse__empty-icon" />
              Import Excel
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              hidden
              onChange={(e) => void onPickImport(e.target.files?.[0] ?? null)}
            />
          </div>
          <ExpandableFilterSearch
            value={search}
            onChange={setSearch}
            placeholder={`Search ${unitNoun}s…`}
          />
        </div>
        {busy ? <p className="muted collection-browse__status">{busy}</p> : null}
        {error ? <p className="error collection-browse__status">{error}</p> : null}
      </div>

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
            Mark a leaf as Owned on its page, or import an Excel file of folder
            paths.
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
