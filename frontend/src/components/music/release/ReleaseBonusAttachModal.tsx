import { useEffect, useState } from "react";
import {
  createReleaseBonusLink,
  deleteReleaseBonusLink,
  fetchReleaseBonusCandidates,
  type BonusCandidate,
  type BonusCandidatesPayload,
  type BonusDirection,
} from "../../../api";
import { clearReleaseTracklistCache } from "../../../releaseTracklistCache";
import ModalPortal from "../../ModalPortal";

type Props = {
  bandId: number;
  releaseId: string;
  direction: BonusDirection;
  onClose: () => void;
  onSaved: () => void;
};

const TITLES: Record<BonusDirection, string> = {
  "add-bonus": "Add bonus release",
  "attach-to-release": "Attach to release",
};

const HINTS: Record<BonusDirection, string> = {
  "add-bonus":
    "Pick a Single or Extended Play whose tracks should appear as bonus tracks on this release.",
  "attach-to-release":
    "Pick the release these tracks should appear on as bonus tracks.",
};

type RowState = {
  disabled: boolean;
  badge: string | null;
  title?: string;
};

function rowState(
  c: BonusCandidate,
  direction: BonusDirection,
  payload: BonusCandidatesPayload
): RowState {
  if (c.linked_to_this) {
    return {
      disabled: true,
      badge: "Already attached",
      title:
        direction === "add-bonus"
          ? "Already a bonus release of this release"
          : "This release is already attached here",
    };
  }
  if (c.linked_elsewhere) {
    const host = c.linked_host?.title;
    return {
      disabled: true,
      badge: host ? `Bonus of ${host}` : "Attached elsewhere",
      title: "Already attached as bonus tracks to another release",
    };
  }
  if (direction === "attach-to-release" && payload.current_host) {
    return {
      disabled: true,
      badge: null,
      title: "Remove the current link first",
    };
  }
  return { disabled: false, badge: null };
}

export default function ReleaseBonusAttachModal({
  bandId,
  releaseId,
  direction,
  onClose,
  onSaved,
}: Props) {
  const [payload, setPayload] = useState<BonusCandidatesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchReleaseBonusCandidates(bandId, releaseId, direction)
      .then((res) => {
        if (!cancelled) setPayload(res);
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
  }, [bandId, releaseId, direction]);

  function finish() {
    clearReleaseTracklistCache(bandId, releaseId);
    onSaved();
    onClose();
  }

  async function handlePick(c: BonusCandidate) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await createReleaseBonusLink(bandId, releaseId, {
        direction,
        otherReleaseId: c.release_id,
        otherBandId: c.band_id,
      });
      // The other side's tracklist changes too.
      clearReleaseTracklistCache(c.band_id, c.release_id);
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function handleRemoveCurrent() {
    const link = payload?.current_host;
    if (!link || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteReleaseBonusLink(bandId, releaseId, link.id);
      clearReleaseTracklistCache(link.host_band_id, link.host_release_id);
      finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const groups = payload?.groups ?? [];
  const currentHost = payload?.current_host ?? null;
  const currentHostTitle =
    currentHost?.host?.title ?? currentHost?.host_release_id ?? "another release";

  return (
    <ModalPortal onClose={onClose}>
      <div
        className="artist-word-cloud-modal__panel release-bonus-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="artist-word-cloud-modal__head">
          <h3>{TITLES[direction]}</h3>
          <button
            type="button"
            className="artist-word-cloud-modal__close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        <p className="release-bonus-modal__hint">{HINTS[direction]}</p>

        {error && <p className="error">{error}</p>}

        {direction === "attach-to-release" && currentHost ? (
          <p className="release-bonus-modal__notice">
            Currently attached to <strong>{currentHostTitle}</strong>.{" "}
            <button
              type="button"
              className="release-bonus-modal__link"
              disabled={busy}
              onClick={() => void handleRemoveCurrent()}
            >
              Remove link
            </button>
          </p>
        ) : null}

        {loading ? (
          <p className="release-bonus-modal__empty">Loading…</p>
        ) : !groups.length && !error ? (
          <p className="release-bonus-modal__empty">
            {direction === "add-bonus"
              ? "No Singles or Extended Plays available to add."
              : "No Albums, Extended Plays or Compilations available."}
          </p>
        ) : (
          <div
            className="release-bonus-modal__columns"
            style={{
              gridTemplateColumns: `repeat(${Math.max(groups.length, 1)}, minmax(0, 1fr))`,
            }}
          >
            {groups.map((g) => (
              <section key={g.category} className="release-bonus-modal__col">
                <h4 className="release-bonus-modal__col-title">
                  {g.label}
                  <span className="release-bonus-modal__count">
                    {g.releases.length}
                  </span>
                </h4>
                <ul className="release-bonus-modal__list ms-scrollbar">
                  {g.releases.map((c) => {
                    const st = rowState(c, direction, payload!);
                    return (
                      <li key={`${c.band_id}:${c.release_id}`}>
                        <button
                          type="button"
                          className={`release-bonus-modal__row${
                            st.disabled ? " is-disabled" : ""
                          }${c.linked_to_this ? " is-linked" : ""}`}
                          disabled={st.disabled || busy}
                          title={st.title}
                          onClick={() => void handlePick(c)}
                        >
                          <span className="release-bonus-modal__thumb">
                            {c.cover_url ? (
                              <img src={c.cover_url} alt="" loading="lazy" />
                            ) : null}
                          </span>
                          <span className="release-bonus-modal__meta">
                            <span className="release-bonus-modal__title">
                              {c.title || c.release_id}
                            </span>
                            {c.display_date || c.date_iso ? (
                              <span className="release-bonus-modal__date">
                                {c.display_date || c.date_iso}
                              </span>
                            ) : null}
                            {st.badge ? (
                              <span className="release-bonus-modal__badge">
                                {st.badge}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </ModalPortal>
  );
}
