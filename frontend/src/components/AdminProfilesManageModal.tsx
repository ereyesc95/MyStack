import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchProfileMgmtProfiles,
  updateProfileMgmtProfile,
  uploadProfileMgmtAvatar,
  wipeProfileMgmtProfile,
} from "../api";
import type { ProfileUser } from "../auth";
import ConfirmDialog from "./ConfirmDialog";
import { IconCheck, IconPencil } from "./MenuIcons";
import ModalPortal, { useModalClose } from "./ModalPortal";
import ProfileAvatar, { profileIconOptions } from "./ProfileAvatar";

type Props = {
  token: string;
  onClose: () => void;
  onProfilesChanged?: () => void;
};

const COLOR_OPTIONS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#f43f5e",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#0ea5e9",
];

export default function AdminProfilesManageModal({
  token,
  onClose,
  onProfilesChanged,
}: Props) {
  return (
    <ModalPortal onClose={onClose} layer={2}>
      <AdminProfilesManagePanel
        token={token}
        onClose={onClose}
        onProfilesChanged={onProfilesChanged}
      />
    </ModalPortal>
  );
}

function AdminProfilesManagePanel({
  token,
  onClose,
  onProfilesChanged,
}: Props) {
  const requestClose = useModalClose(onClose);
  const [profiles, setProfiles] = useState<ProfileUser[]>([]);
  const [names, setNames] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [wipeTarget, setWipeTarget] = useState<ProfileUser | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchProfileMgmtProfiles(token);
      setProfiles(list);
      const next: Record<number, string> = {};
      for (const p of list) next[p.user_id] = p.username;
      setNames(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function saveName(userId: number) {
    const name = (names[userId] || "").trim();
    if (!name) {
      setError("Name cannot be empty.");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await updateProfileMgmtProfile(token, userId, { display_name: name });
      setStatus("Name saved.");
      await reload();
      onProfilesChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveAvatar(userId: number, avatar: string | null) {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await updateProfileMgmtProfile(token, userId, { avatar });
      setStatus("Avatar saved.");
      await reload();
      onProfilesChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handlePhoto(userId: number, file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await uploadProfileMgmtAvatar(token, userId, file);
      setStatus("Photo uploaded.");
      await reload();
      onProfilesChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function confirmWipe() {
    if (!wipeTarget) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await wipeProfileMgmtProfile(token, wipeTarget.user_id);
      setWipeTarget(null);
      setEditId(null);
      setStatus("Profile reset.");
      // Clear client theme prefs for this slot.
      try {
        const id = wipeTarget.user_id;
        for (const key of Object.keys(localStorage)) {
          if (
            key.includes(`:${id}`) ||
            key.endsWith(`-${id}`) ||
            key.includes(`user:${id}`) ||
            key.startsWith(`${id}:`)
          ) {
            localStorage.removeItem(key);
          }
        }
      } catch {
        /* ignore */
      }
      await reload();
      onProfilesChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const editing = profiles.find((p) => p.user_id === editId) || null;
  const iconOptions = profileIconOptions(false);

  return (
    <>
      <div
        className="modal-panel modal-panel--admin-app modal-panel--profile-mgmt"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-panel-header">
          <h3>Manage profiles</h3>
          <button
            type="button"
            className="modal-close-x"
            aria-label="Close"
            onClick={() => requestClose()}
          >
            ×
          </button>
        </div>
        <p className="muted admin-app__lead">
          Rename guests, change avatars, or reset a profile’s activity.
        </p>
        {loading ? <p className="muted">Loading…</p> : null}
        {error ? <p className="error-inline">{error}</p> : null}
        {status ? <p className="muted admin-app__status">{status}</p> : null}

        <ul className="admin-app__profiles admin-app__profiles--grid">
          {profiles.map((p) => (
            <li key={p.user_id} className="admin-app__profile-cell">
              <div className="profile-mgmt__avatar-row">
                <ProfileAvatar
                  userId={p.user_id}
                  name={p.username}
                  avatar={p.avatar}
                  isAdmin={false}
                  className="profile-mgmt__avatar"
                />
                <button
                  type="button"
                  className="admin-app__check-btn"
                  disabled={busy}
                  aria-label={`Edit ${p.username}`}
                  title="Edit avatar"
                  onClick={() =>
                    setEditId((id) => (id === p.user_id ? null : p.user_id))
                  }
                >
                  <IconPencil className="admin-app__check-icon" />
                </button>
              </div>
              <div className="admin-app__profile-row">
                <input
                  type="text"
                  value={names[p.user_id] ?? p.username}
                  onChange={(e) =>
                    setNames((prev) => ({
                      ...prev,
                      [p.user_id]: e.target.value,
                    }))
                  }
                  disabled={busy}
                  maxLength={40}
                  onKeyDown={(e) =>
                    e.key === "Enter" && void saveName(p.user_id)
                  }
                />
                <button
                  type="button"
                  className="admin-app__check-btn"
                  disabled={busy}
                  aria-label={`Save ${p.username}`}
                  title="Save name"
                  onClick={() => void saveName(p.user_id)}
                >
                  <IconCheck className="admin-app__check-icon" />
                </button>
              </div>
              <button
                type="button"
                className="btn profile-mgmt__wipe"
                disabled={busy}
                onClick={() => setWipeTarget(p)}
              >
                Reset
              </button>
            </li>
          ))}
        </ul>

        {editing ? (
          <section className="admin-app__section profile-mgmt__edit">
            <h4>Avatar — {editing.username}</h4>
            <div className="profile-edit-emoji-grid" role="group" aria-label="Avatar icons">
              {iconOptions.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`profile-edit-pick${
                    editing.avatar === id ? " active" : ""
                  }`}
                  disabled={busy}
                  onClick={() => void saveAvatar(editing.user_id, id)}
                  aria-label={label}
                  title={label}
                >
                  <Icon className="profile-edit-pick__icon" />
                </button>
              ))}
            </div>
            <div className="profile-edit-color-grid">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`profile-edit-color${
                    editing.avatar?.toLowerCase() === c.toLowerCase()
                      ? " active"
                      : ""
                  }`}
                  style={{ background: c }}
                  disabled={busy}
                  aria-label={c}
                  onClick={() => void saveAvatar(editing.user_id, c)}
                />
              ))}
            </div>
            <div className="profile-mgmt__photo-row">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) =>
                  void handlePhoto(
                    editing.user_id,
                    e.target.files?.[0] ?? null
                  )
                }
              />
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                Upload photo
              </button>
              {editing.avatar ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void saveAvatar(editing.user_id, null)}
                >
                  Clear avatar
                </button>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>

      {wipeTarget ? (
        <ConfirmDialog
          title="Reset profile?"
          message={`Reset ${wipeTarget.username} and its activity? This action cannot be undone.`}
          confirmLabel="Reset"
          destructive
          busy={busy}
          error={error}
          layer={3}
          onConfirm={() => void confirmWipe()}
          onClose={() => !busy && setWipeTarget(null)}
        />
      ) : null}
    </>
  );
}
