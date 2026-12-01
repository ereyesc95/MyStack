import { useEffect, useState } from "react";
import {
  createMediaLibrary,
  fetchAppSettings,
  pickCreateLibrary,
  pickMediaRoot,
  setMediaRoot,
} from "../api";
import { getStoredProfile } from "../auth";

type Props = {
  required?: boolean;
  canConfigure?: boolean;
  title?: string;
  onDone: (path: string) => void;
  onClose?: () => void;
  onSwitchProfile?: () => void;
  /** When true, open directly on the create-library tab. */
  initialMode?: "choose" | "create";
};

export default function MediaSourceModal({
  required = false,
  canConfigure = true,
  title,
  onDone,
  onClose,
  onSwitchProfile,
  initialMode = "choose",
}: Props) {
  const switchProfileLabel = (() => {
    const name = (getStoredProfile()?.username ?? "").trim();
    return name ? `Close ${name}` : "Close";
  })();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualPath, setManualPath] = useState("");
  const [mode, setMode] = useState<"choose" | "create">(initialMode);
  const [suggestedParent, setSuggestedParent] = useState("");

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let cancelled = false;
    void fetchAppSettings()
      .then((s) => {
        if (!cancelled) {
          setSuggestedParent(s.suggested_library_parent || "");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const heading = title ?? (required ? "Welcome to MyStack" : "Media folder");

  async function handlePickExisting() {
    setError(null);
    setBusy(true);
    try {
      const res = await pickMediaRoot();
      onDone(res.media_root);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleManualExisting() {
    const path = manualPath.trim();
    if (!path) return;
    setError(null);
    setBusy(true);
    try {
      const res = await setMediaRoot(path);
      onDone(res.media_root);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handlePickCreate() {
    setError(null);
    setBusy(true);
    try {
      const res = await pickCreateLibrary();
      onDone(res.media_root);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAtParent(parent: string) {
    const path = parent.trim();
    if (!path) return;
    setError(null);
    setBusy(true);
    try {
      const res = await createMediaLibrary(path);
      onDone(res.media_root);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function switchTab(next: "choose" | "create") {
    if (busy || next === mode) return;
    setError(null);
    setManualPath("");
    setMode(next);
  }

  return (
    <div
      className="modal-backdrop"
      onClick={required ? undefined : onClose}
    >
      <div
        className="modal-panel modal-panel--welcome modal-panel--media-folder"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-panel-header">
          <h3>{heading}</h3>
          {!required && onClose && (
            <button
              type="button"
              className="modal-close-x"
              aria-label="Close"
              onClick={onClose}
              disabled={busy}
            >
              ×
            </button>
          )}
        </div>
        {!canConfigure ? (
          <>
            <p className="muted media-folder__lead">
              The media library has not been configured yet. Switch to the{" "}
              <strong>Admin</strong> profile and use Setup → Media folder.
            </p>
            {onSwitchProfile && (
              <button
                type="button"
                className="btn btn--primary welcome-pick-btn"
                onClick={onSwitchProfile}
              >
                {switchProfileLabel}
              </button>
            )}
          </>
        ) : (
          <>
            <div className="media-folder__tabs" role="tablist" aria-label="Media folder">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "choose"}
                className={mode === "choose" ? "active" : undefined}
                onClick={() => switchTab("choose")}
                disabled={busy}
              >
                Existing
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "create"}
                className={mode === "create" ? "active" : undefined}
                onClick={() => switchTab("create")}
                disabled={busy}
              >
                Create
              </button>
            </div>
            {mode === "create" ? (
              <>
                <p className="muted media-folder__lead">
                  Pick a parent folder. MyStack creates <code>Media</code> and
                  the module folders inside it.
                </p>
                {suggestedParent ? (
                  <button
                    type="button"
                    className="btn btn--primary welcome-pick-btn"
                    onClick={() => void handleCreateAtParent(suggestedParent)}
                    disabled={busy}
                  >
                    {busy ? "Creating…" : "Create in Documents"}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`btn welcome-pick-btn${
                    suggestedParent ? "" : " btn--primary"
                  }`}
                  onClick={() => void handlePickCreate()}
                  disabled={busy}
                >
                  {busy ? "Waiting for folder…" : "Browse for parent folder…"}
                </button>
                <p className="muted welcome-or">or paste a parent path</p>
                <div className="modal-search-row">
                  <input
                    value={manualPath}
                    onChange={(e) => setManualPath(e.target.value)}
                    placeholder={suggestedParent || "C:\\Users\\you\\Documents"}
                    disabled={busy}
                    onKeyDown={(e) =>
                      e.key === "Enter" && void handleCreateAtParent(manualPath)
                    }
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleCreateAtParent(manualPath)}
                    disabled={busy || !manualPath.trim()}
                  >
                    Create
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="muted media-folder__lead">
                  {required
                    ? "Choose an existing library, or create a new one."
                    : "Point MyStack at your media library folder."}
                </p>
                <button
                  type="button"
                  className="btn btn--primary welcome-pick-btn"
                  onClick={() => void handlePickExisting()}
                  disabled={busy}
                >
                  {busy ? "Waiting for folder…" : "Browse existing…"}
                </button>
                <p className="muted welcome-or">or paste an existing Media path</p>
                <div className="modal-search-row">
                  <input
                    value={manualPath}
                    onChange={(e) => setManualPath(e.target.value)}
                    placeholder="C:\Media"
                    disabled={busy}
                    onKeyDown={(e) =>
                      e.key === "Enter" && void handleManualExisting()
                    }
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleManualExisting()}
                    disabled={busy || !manualPath.trim()}
                  >
                    Use path
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {error && <p className="error-inline">{error}</p>}
      </div>
    </div>
  );
}
