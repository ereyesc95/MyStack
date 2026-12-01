import { useCallback, useEffect, useState } from "react";
import {
  fetchAdminSecurity,
  saveAdminPasswords,
  saveAppUrls,
  setGuestAdminAccess,
  type AdminSecurityPayload,
} from "../api";
import { IconCheck } from "./MenuIcons";
import ModalPortal, { useModalClose } from "./ModalPortal";

type Props = {
  onClose: () => void;
};

export default function AdminAppSettingsModal({ onClose }: Props) {
  return (
    <ModalPortal onClose={onClose} layer={2}>
      <AdminAppSettingsPanel onClose={onClose} />
    </ModalPortal>
  );
}

function CheckSaveButton({
  disabled,
  onClick,
  label,
}: {
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className="admin-app__check-btn"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <IconCheck className="admin-app__check-icon" />
    </button>
  );
}

function AdminAppSettingsPanel({ onClose }: Props) {
  const requestClose = useModalClose(onClose);
  const [data, setData] = useState<AdminSecurityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [adminPw, setAdminPw] = useState("");
  const [publicUrl, setPublicUrl] = useState("");
  const [mediaServerUrl, setMediaServerUrl] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminSecurity();
      setData(res);
      setPublicUrl(res.public_url || "");
      setMediaServerUrl(res.media_server_url || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function handleSavePassword() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      if (!adminPw.trim()) {
        setError("Enter a new password to save.");
        return;
      }
      await saveAdminPasswords({ admin_password: adminPw.trim() });
      setAdminPw("");
      setStatus("Password updated.");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePublicUrl() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await saveAppUrls({ public_url: publicUrl });
      setStatus("Public URL saved.");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveServerUrl() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await saveAppUrls({ media_server_url: mediaServerUrl });
      setStatus("Server URL saved.");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAdmin(userId: number, enabled: boolean) {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await setGuestAdminAccess(userId, enabled);
      setStatus(enabled ? "Admin access granted." : "Admin access removed.");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const canEditPassword = Boolean(data?.can_edit_admin_password);
  const canGrantAdmin = Boolean(data?.can_grant_admin);

  return (
    <div
      className="modal-panel modal-panel--admin-app"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="modal-panel-header">
        <h3>Profiles and URLs</h3>
        <button
          type="button"
          className="modal-close-x"
          aria-label="Close"
          onClick={() => requestClose()}
        >
          ×
        </button>
      </div>

      {loading ? <p className="muted">Loading…</p> : null}
      {error ? <p className="error-inline">{error}</p> : null}
      {status ? <p className="muted admin-app__status">{status}</p> : null}

      <section className="admin-app__section">
        <h4>Profiles</h4>
        <p className="muted admin-app__lead">
          {canGrantAdmin
            ? "Grant Setup admin to guests (never NSFW)."
            : "Guest Setup access."}
        </p>
        <ul className="admin-app__profiles admin-app__profiles--grid">
          {(data?.profiles || []).map((p) => (
            <li key={p.user_id} className="admin-app__profile-cell">
              <strong className="admin-app__profile-name">{p.username}</strong>
              {canGrantAdmin ? (
                <label className="admin-app__grant">
                  <input
                    type="checkbox"
                    checked={Boolean(p.is_admin)}
                    disabled={busy}
                    onChange={(e) =>
                      void handleToggleAdmin(p.user_id, e.target.checked)
                    }
                  />
                  <span>Admin access</span>
                </label>
              ) : p.is_admin ? (
                <span className="muted admin-app__grant-hint">Admin access</span>
              ) : (
                <span className="muted admin-app__grant-hint">Guest</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {canEditPassword ? (
        <section className="admin-app__section">
          <h4>Admin password</h4>
          <div className="admin-app__inline-row">
            <input
              type="password"
              className="admin-app__password-input"
              autoComplete="new-password"
              value={adminPw}
              onChange={(e) => setAdminPw(e.target.value)}
              disabled={busy}
              placeholder="New mystack password"
              onKeyDown={(e) =>
                e.key === "Enter" && void handleSavePassword()
              }
            />
            <CheckSaveButton
              disabled={busy}
              label="Save password"
              onClick={() => void handleSavePassword()}
            />
          </div>
        </section>
      ) : null}

      <section className="admin-app__section">
        <h4>App URLs</h4>
        <label className="admin-app__field admin-app__field--row">
          <span>Public URL</span>
          <div className="admin-app__inline-row">
            <input
              type="url"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              disabled={busy}
              placeholder="https://mystack.example.com"
              onKeyDown={(e) =>
                e.key === "Enter" && void handleSavePublicUrl()
              }
            />
            <CheckSaveButton
              disabled={busy}
              label="Save Public URL"
              onClick={() => void handleSavePublicUrl()}
            />
          </div>
        </label>
        <label className="admin-app__field admin-app__field--row">
          <span>Server URL</span>
          <div className="admin-app__inline-row">
            <input
              type="url"
              value={mediaServerUrl}
              onChange={(e) => setMediaServerUrl(e.target.value)}
              disabled={busy}
              placeholder="http://127.0.0.1:8887"
              onKeyDown={(e) =>
                e.key === "Enter" && void handleSaveServerUrl()
              }
            />
            <CheckSaveButton
              disabled={busy}
              label="Save Server URL"
              onClick={() => void handleSaveServerUrl()}
            />
          </div>
        </label>
      </section>
    </div>
  );
}
