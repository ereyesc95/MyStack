import { useEffect, useMemo, useRef, useState } from "react";
import { fetchArtistDetails, uploadArtistPhoto } from "../../../api";
import type { ArtistDetails } from "../../../types";
import { IconEditProfile } from "../../MenuIcons";
import ModalPortal from "../../ModalPortal";
import PlaylistBoot from "../../PlaylistBoot";
import MemberFormModal from "./MemberFormModal";
import NotInLibraryDialog from "./NotInLibraryDialog";

type Props = {
  artistId: number;
  bandId: number;
  bandName: string;
  isAdmin?: boolean;
  memberIds?: number[];
  onSelectMember?: (artistId: number) => void;
  onClose: () => void;
  onOpenArtist: (bandId: number) => void;
  onDataChanged: () => void;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function formatYears(start: string | null, end: string | null): string | null {
  const s = (start || "").trim();
  const e = (end || "").trim();
  if (!s && !e) return null;
  const sy = s.length >= 4 ? s.slice(0, 4) : s || "?";
  const ey = e.length >= 4 ? e.slice(0, 4) : e ? e : "present";
  return `${sy}–${ey}`;
}

const LINK_LABELS: Record<string, string> = {
  wikipedia: "Wikipedia",
  musicbrainz: "MusicBrainz",
  wikidata: "Wikidata",
};

export default function ArtistMemberModal({
  artistId,
  bandId,
  bandName,
  isAdmin = false,
  memberIds,
  onSelectMember,
  onClose,
  onOpenArtist,
  onDataChanged,
}: Props) {
  const [data, setData] = useState<ArtistDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [external, setExternal] = useState<{
    name: string;
    urls: Record<string, string>;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const navIds = useMemo(() => {
    if (!memberIds?.length) return [];
    const seen = new Set<number>();
    const out: number[] = [];
    for (const id of memberIds) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }, [memberIds]);
  const currentIdx = navIds.indexOf(artistId);
  const canNavigate =
    !editing && Boolean(onSelectMember) && navIds.length > 1 && currentIdx >= 0;

  const goPrev = () => {
    if (!canNavigate || !onSelectMember) return;
    onSelectMember(navIds[(currentIdx - 1 + navIds.length) % navIds.length]!);
  };

  const goNext = () => {
    if (!canNavigate || !onSelectMember) return;
    onSelectMember(navIds[(currentIdx + 1) % navIds.length]!);
  };

  useEffect(() => {
    if (!canNavigate || external) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onSelectMember?.(
          navIds[(currentIdx - 1 + navIds.length) % navIds.length]!
        );
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onSelectMember?.(navIds[(currentIdx + 1) % navIds.length]!);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canNavigate, external, currentIdx, navIds, onSelectMember]);

  const reload = () => {
    setLoading(true);
    setError(null);
    fetchArtistDetails(artistId, bandId)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, [artistId, bandId]);

  useEffect(() => {
    setPhotoFailed(false);
  }, [data?.photo_url]);

  const handlePhotoPick = async (file: File | undefined) => {
    if (!file || !isAdmin) return;
    setUploading(true);
    setError(null);
    try {
      const result = await uploadArtistPhoto(artistId, file);
      setPhotoFailed(false);
      setData((d) => (d ? { ...d, photo_url: result.photo_url } : d));
      onDataChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const originText = [
    data?.origin.city,
    data?.origin.country?.name,
  ]
    .filter(Boolean)
    .join(", ");

  const linkEntries = data
    ? (["wikipedia", "musicbrainz", "wikidata"] as const).filter(
        (k) => data.urls[k]
      )
    : [];

  return (
    <>
      <ModalPortal onClose={onClose}>
        <div
          className={`modal-panel artist-member-modal${
            canNavigate ? " artist-member-modal--nav" : ""
          }`}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {canNavigate && (
            <>
              <button
                type="button"
                className="artist-member-modal__nav artist-member-modal__nav--prev"
                aria-label="Previous member"
                title="Previous member"
                onClick={goPrev}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M15 6l-6 6 6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="artist-member-modal__nav artist-member-modal__nav--next"
                aria-label="Next member"
                title="Next member"
                onClick={goNext}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M9 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </>
          )}
          <div className="modal-panel-header artist-member-modal__header">
            <div className="artist-member-modal__header-actions">
              {isAdmin && data && (
                <button
                  type="button"
                  className="artist-member-modal__edit-icon"
                  aria-label="Edit member"
                  onClick={() => setEditing(true)}
                >
                  <IconEditProfile />
                </button>
              )}
              <button
                type="button"
                className="modal-close-x"
                aria-label="Close"
                onClick={onClose}
              >
                ×
              </button>
            </div>
          </div>

          {loading && (
            <PlaylistBoot className="playlist-boot--compact" label="Loading…" />
          )}
          {error && <p className="error">{error}</p>}

          {data && !loading && (
            <div className="artist-member-modal__body">
              <div className="artist-member-modal__hero">
                <div className="artist-member-modal__portrait">
                  <button
                    type="button"
                    className={`artist-member-modal__photo-btn${
                      isAdmin ? " artist-member-modal__photo-btn--admin" : ""
                    }`}
                    onClick={() => isAdmin && fileRef.current?.click()}
                    title={isAdmin ? "Choose photo" : undefined}
                    disabled={uploading}
                  >
                    {data.photo_url && !photoFailed ? (
                      <img
                        src={data.photo_url}
                        alt=""
                        className={
                          data.is_deceased
                            ? "artist-member-modal__photo--deceased"
                            : ""
                        }
                        onError={() => setPhotoFailed(true)}
                      />
                    ) : (
                      <span className="artist-member-modal__ph">
                        {initials(data.name)}
                      </span>
                    )}
                    {isAdmin && (
                      <span className="artist-member-modal__photo-hint">
                        {uploading ? "…" : "📷"}
                      </span>
                    )}
                  </button>
                  {data.signature_url && (
                    <img
                      src={data.signature_url}
                      alt={`${data.name} signature`}
                      className="artist-member-modal__signature"
                    />
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(e) => void handlePhotoPick(e.target.files?.[0])}
                />

                <div className="artist-member-modal__info">
                  <p className="artist-member-modal__title">
                    {data.name}
                    {data.is_deceased && (
                      <span
                        className="artist-member-modal__deceased"
                        title="Deceased"
                      >
                        †
                      </span>
                    )}
                  </p>

                  {data.birth_name && data.birth_name !== data.name && (
                    <p className="artist-member-modal__row">
                      <span className="artist-member-modal__label">
                        Birth name:
                      </span>
                      <span className="artist-member-modal__value">
                        {data.birth_name}
                      </span>
                    </p>
                  )}

                  {data.aliases.length > 0 && (
                    <p className="artist-member-modal__row">
                      <span className="artist-member-modal__label">
                        Other names:
                      </span>
                      <span className="artist-member-modal__value">
                        {data.aliases.join(" • ")}
                      </span>
                    </p>
                  )}

                  {originText && (
                    <p className="artist-member-modal__row">
                      <span className="artist-member-modal__label">Origin:</span>
                      <span className="artist-member-modal__value artist-member-modal__origin">
                        {data.origin.country?.iso && (
                          <span
                            className={`fi fi-${data.origin.country.iso} artist-member-modal__flag`}
                            aria-hidden
                          />
                        )}
                        {originText}
                      </span>
                    </p>
                  )}

                  {data.age_text && (
                    <p className="artist-member-modal__row">
                      <span className="artist-member-modal__label">Age:</span>
                      <span className="artist-member-modal__value">
                        {data.age_text}
                      </span>
                    </p>
                  )}

                  {data.death_date && (
                    <p className="artist-member-modal__row">
                      <span className="artist-member-modal__label">Died:</span>
                      <span className="artist-member-modal__value">
                        {data.death_date.slice(0, 10)}
                      </span>
                    </p>
                  )}

                  {data.participations.length > 0 && (
                    <div className="artist-member-modal__row artist-member-modal__row--projects">
                      <span className="artist-member-modal__label">
                        Related Projects:
                      </span>
                      <ul className="artist-member-modal__projects">
                        {data.participations.map((p) => {
                          const years = formatYears(p.start, p.end);
                          return (
                            <li key={`arp-${p.participation_id ?? p.band_db_id ?? p.name}`}>
                              {p.in_library && p.band_id ? (
                                <button
                                  type="button"
                                  className="artist-member-modal__project-name"
                                  onClick={() => {
                                    onClose();
                                    onOpenArtist(p.band_id!);
                                  }}
                                >
                                  {p.name}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="artist-member-modal__project-name"
                                  onClick={() =>
                                    setExternal({ name: p.name, urls: p.urls })
                                  }
                                >
                                  {p.name}
                                </button>
                              )}
                              {years && (
                                <span className="artist-member-modal__years">
                                  ({years})
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {linkEntries.length > 0 && (
                    <p className="artist-member-modal__row artist-member-modal__row--links">
                      <span className="artist-member-modal__label">Links:</span>
                      <span className="artist-member-modal__links-inline">
                        {linkEntries.map((key, i) => (
                          <span key={key}>
                            {i > 0 && (
                              <span className="artist-member-modal__sep">
                                {" "}
                                •{" "}
                              </span>
                            )}
                            <a
                              href={data.urls[key]}
                              target="_blank"
                              rel="noreferrer"
                              className="artist-member-modal__link-name"
                            >
                              {LINK_LABELS[key]}
                            </a>
                          </span>
                        ))}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </ModalPortal>

      {editing && (
        <MemberFormModal
          mode="edit"
          bandId={bandId}
          bandName={bandName}
          artistId={artistId}
          stackLayer={2}
          onClose={() => setEditing(false)}
          onSaved={() => {
            reload();
            onDataChanged();
          }}
        />
      )}

      {external && (
        <NotInLibraryDialog
          name={external.name}
          urls={external.urls}
          onClose={() => setExternal(null)}
        />
      )}
    </>
  );
}
