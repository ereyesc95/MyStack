import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import {
  adminGate,
  fetchProfiles,
  selectProfile,
  wipeProfileMgmtProfile,
} from "../api";
import { type ProfileUser } from "../auth";
import AdminPasswordModal from "./AdminPasswordModal";
import ConfirmDialog from "./ConfirmDialog";
import { IconPencil, IconReset } from "./MenuIcons";
import MyStackWordmark from "./MyStackWordmark";
import PlaylistBoot from "./PlaylistBoot";
import ProfileAvatar, { ProfileWelcomeLogo } from "./ProfileAvatar";
import ProfileEditModal from "./ProfileEditModal";
import WelcomeAmbient from "./WelcomeAmbient";

const WELCOME_PULSE_MS = 2600;

type Props = {
  onSelected: (user: ProfileUser, token: string) => void;
  highlightUserId?: number | null;
  /** Shown after “Close …” so the user can cancel without picking. */
  onBack?: () => void;
  /** Active profile name for the switch-flow back control. */
  backProfileName?: string | null;
};

function clearGuestLocalPrefs(userId: number) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (
        key.includes(`:${userId}`) ||
        key.endsWith(`-${userId}`) ||
        key.includes(`user:${userId}`) ||
        key.startsWith(`${userId}:`)
      ) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    /* ignore */
  }
}

export default function ProfilePickerModal({
  onSelected,
  highlightUserId = null,
  onBack,
  backProfileName = null,
}: Props) {
  const [profiles, setProfiles] = useState<ProfileUser[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adminPwOpen, setAdminPwOpen] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [mgmtToken, setMgmtToken] = useState<string | null>(null);
  const [wipeBusy, setWipeBusy] = useState(false);
  const [wipeError, setWipeError] = useState<string | null>(null);
  const [wipeTarget, setWipeTarget] = useState<ProfileUser | null>(null);
  const [editProfile, setEditProfile] = useState<ProfileUser | null>(null);
  // Negative delay locks logo + bg pulses to the same wall-clock phase.
  const [pulseDelay] = useState(() => {
    const t =
      typeof performance !== "undefined" ? performance.now() : 0;
    return `${-(t % WELCOME_PULSE_MS)}ms`;
  });

  const profileAdminMode = Boolean(mgmtToken);

  function loadProfiles() {
    setError(null);
    fetchProfiles()
      .then((items) => setProfiles(items))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  useEffect(() => {
    loadProfiles();
  }, []);

  // If Chrome opened before the API was listening, retry a few times.
  useEffect(() => {
    if (!error || profiles.length) return;
    if (!/cannot reach the api/i.test(error)) return;
    let cancelled = false;
    let tries = 0;
    const id = window.setInterval(() => {
      if (cancelled) return;
      tries += 1;
      if (tries > 8) {
        window.clearInterval(id);
        return;
      }
      fetchProfiles()
        .then((items) => {
          if (cancelled) return;
          setProfiles(items);
          setError(null);
          window.clearInterval(id);
        })
        .catch(() => {
          /* keep waiting */
        });
    }, 400);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [error, profiles.length]);

  async function pick(userId: number, password?: string) {
    setBusy(userId);
    setError(null);
    try {
      const res = await selectProfile(userId, password);
      if (!res.token) throw new Error("No session token returned");
      setAdminPwOpen(false);
      setMgmtToken(null);
      onSelected(res, res.token);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (password && msg.toLowerCase().includes("password")) {
        setError("Incorrect admin password");
      } else {
        setError(msg);
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleAdminPassword(password: string) {
    setAdminBusy(true);
    setError(null);
    try {
      const res = await adminGate(password);
      setAdminPwOpen(false);
      if (res.mode === "manage") {
        setMgmtToken(res.token);
        return;
      }
      if (!res.user?.token && !res.token) {
        throw new Error("No session token returned");
      }
      const user = res.user
        ? { ...res.user, nsfw_unlocked: res.nsfw_unlocked, token: res.token }
        : null;
      if (!user) throw new Error("No admin profile returned");
      setMgmtToken(null);
      onSelected(user, res.token);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(
        msg.toLowerCase().includes("password")
          ? "Incorrect admin password"
          : msg
      );
    } finally {
      setAdminBusy(false);
    }
  }

  function handlePick(p: ProfileUser) {
    if (busy !== null || adminBusy || wipeBusy) return;
    pick(p.user_id);
  }

  function handleAdminLogoClick() {
    if (busy !== null || adminBusy || profileAdminMode) return;
    setError(null);
    setAdminPwOpen(true);
  }

  function exitProfileAdminMode() {
    setMgmtToken(null);
    setWipeTarget(null);
    setWipeError(null);
    setError(null);
  }

  function handleTileKey(e: KeyboardEvent, p: ProfileUser) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handlePick(p);
    }
  }

  function handleProfileSaved(user: ProfileUser) {
    setProfiles((prev) =>
      prev.map((p) => (p.user_id === user.user_id ? { ...p, ...user } : p))
    );
    if (editProfile?.user_id === user.user_id) {
      setEditProfile({ ...editProfile, ...user });
    }
  }

  async function confirmWipe() {
    if (!wipeTarget || !mgmtToken) return;
    setWipeBusy(true);
    setWipeError(null);
    try {
      const wiped = await wipeProfileMgmtProfile(mgmtToken, wipeTarget.user_id);
      clearGuestLocalPrefs(wipeTarget.user_id);
      setProfiles((prev) =>
        prev.map((p) =>
          p.user_id === wiped.user_id
            ? {
                ...p,
                username: wiped.username,
                avatar: wiped.avatar ?? null,
                is_admin: false,
              }
            : p
        )
      );
      if (editProfile?.user_id === wipeTarget.user_id) {
        setEditProfile(null);
      }
      setWipeTarget(null);
    } catch (e) {
      setWipeError(e instanceof Error ? e.message : String(e));
    } finally {
      setWipeBusy(false);
    }
  }

  return (
    <>
      <div
        className={`modal-backdrop modal-backdrop--profiles${
          onBack ? " modal-backdrop--profiles-switch" : ""
        }${profileAdminMode ? " is-profile-admin" : ""}`}
        style={
          {
            ["--welcome-pulse-delay" as string]: pulseDelay,
          } as CSSProperties
        }
      >
        <WelcomeAmbient />

        <header
          className={`profile-picker-brand${
            onBack ? " profile-picker-brand--switch" : ""
          }`}
        >
          {profileAdminMode ? (
            <button
              type="button"
              className="profile-picker-exit-admin"
              onClick={exitProfileAdminMode}
              disabled={busy !== null || wipeBusy}
            >
              Exit Admin
            </button>
          ) : (
            <button
              type="button"
              className="profile-picker-brand__admin-hit"
              onClick={handleAdminLogoClick}
              disabled={busy !== null || adminBusy}
              aria-label="Admin sign-in"
              title="Admin sign-in"
            >
              <ProfileWelcomeLogo />
              <MyStackWordmark
                className="profile-picker-brand__wordmark"
                height={26}
              />
            </button>
          )}
        </header>

        {onBack ? (
          <button
            type="button"
            className="artist-page__catalog-back profile-picker-back"
            onClick={onBack}
            aria-label={
              backProfileName?.trim()
                ? `Back to ${backProfileName.trim()}`
                : "Back"
            }
          >
            <svg
              className="artist-page__catalog-chevron"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                d="M15 18l-6-6 6-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="artist-page__catalog-label">
              {backProfileName?.trim()
                ? `Back to ${backProfileName.trim()}`
                : "Back"}
            </span>
          </button>
        ) : null}

        <div className="profile-picker-stage">
          <ul className="profile-picker-list">
            {profiles.map((p, i) => {
              const label = p.username;
              return (
                <li
                  key={p.user_id}
                  className="profile-picker-item"
                  style={{ ["--profile-i" as string]: i }}
                >
                  <div
                    role="button"
                    tabIndex={busy !== null ? -1 : 0}
                    className={`profile-picker-tile${
                      highlightUserId === p.user_id
                        ? " profile-picker-tile--active"
                        : ""
                    }${busy !== null ? " profile-picker-tile--disabled" : ""}`}
                    onClick={() => handlePick(p)}
                    onKeyDown={(e) => handleTileKey(e, p)}
                    aria-label={label}
                  >
                    <div className="profile-picker-avatar-wrap">
                      <ProfileAvatar
                        userId={p.user_id}
                        name={label}
                        avatar={p.avatar}
                        isAdmin={false}
                        className="profile-picker-avatar"
                      />
                    </div>
                    <span className="profile-picker-name-row">
                      <span className="profile-picker-name">{label}</span>
                      <span className="profile-picker-actions">
                        {profileAdminMode ? (
                          <button
                            type="button"
                            className="profile-picker-reset"
                            aria-label={`Reset ${label}`}
                            title="Reset profile"
                            disabled={busy !== null || wipeBusy}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setWipeError(null);
                              setWipeTarget(p);
                            }}
                          >
                            <IconReset className="profile-picker-reset__icon" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="profile-picker-edit"
                          aria-label={`Edit ${label}`}
                          disabled={busy !== null || wipeBusy}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditProfile(p);
                          }}
                        >
                          <IconPencil className="profile-picker-edit__icon" />
                        </button>
                      </span>
                    </span>
                    {busy === p.user_id ? (
                      <span className="profile-picker-busy">…</span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {error && !adminPwOpen && <p className="error-inline">{error}</p>}
          {!profiles.length && !error && (
            <PlaylistBoot
              className="playlist-boot--compact"
              label="Loading profiles…"
            />
          )}
        </div>
      </div>

      {adminPwOpen && (
        <AdminPasswordModal
          busy={adminBusy}
          error={error}
          layer={2}
          onCancel={() => {
            setAdminPwOpen(false);
            setError(null);
          }}
          onSubmit={(password) => void handleAdminPassword(password)}
        />
      )}

      {wipeTarget ? (
        <ConfirmDialog
          title="Reset profile?"
          message={`Reset ${wipeTarget.username} and its activity? This action cannot be undone.`}
          confirmLabel="Reset"
          destructive
          hideCancel
          busy={wipeBusy}
          error={wipeError}
          layer={2}
          onConfirm={() => void confirmWipe()}
          onClose={() => !wipeBusy && setWipeTarget(null)}
        />
      ) : null}

      {editProfile && (
        <ProfileEditModal
          profile={editProfile}
          lockName={false}
          onClose={() => setEditProfile(null)}
          onSaved={handleProfileSaved}
        />
      )}
    </>
  );
}
