"""SQLAlchemy models aligned with MediaBinger databinger schema."""
from __future__ import annotations

from sqlalchemy import Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class AppSetting(Base):
    __tablename__ = "app_settings"

    aps_key: Mapped[str] = mapped_column("apsKey", Text, primary_key=True)
    aps_value: Mapped[str | None] = mapped_column("apsValue", Text)


class ContentType(Base):
    __tablename__ = "contenttype"

    cnt_id: Mapped[int] = mapped_column("cntID", Integer, primary_key=True)
    cnt_name: Mapped[str | None] = mapped_column("cntName", Text)
    cnt_sort_id: Mapped[str | None] = mapped_column("cntSortID", Text)


class MenuItem(Base):
    __tablename__ = "menuitems"

    mei_id: Mapped[int] = mapped_column("meiID", Integer, primary_key=True)
    mei_name: Mapped[str | None] = mapped_column("meiName", Text)
    mei_fk_contenttype: Mapped[str | None] = mapped_column("meiFKcontenttype", Text)
    mei_order: Mapped[int | None] = mapped_column("meiOrder", Integer)


class Filter(Base):
    __tablename__ = "filters"

    fil_id: Mapped[int] = mapped_column("filID", Integer, primary_key=True)
    fil_name: Mapped[str | None] = mapped_column("filName", String(255))
    fil_data_type: Mapped[str | None] = mapped_column("filDataType", Text)
    fil_fk_contenttype: Mapped[int | None] = mapped_column("filFKcontenttype", Integer)
    fil_fk_menuitems: Mapped[int | None] = mapped_column("filFKmenuitems", Integer)
    fil_parent_table: Mapped[str | None] = mapped_column("filParentTable", Text)
    fil_parent_field: Mapped[str | None] = mapped_column("filParentField", Text)
    fil_order: Mapped[int | None] = mapped_column("filOrder", Integer)


class Band(Base):
    __tablename__ = "bands"

    bnd_id: Mapped[int] = mapped_column("bndID", Integer, primary_key=True)
    bnd_name: Mapped[str | None] = mapped_column("bndName", Text)
    bnd_code: Mapped[str | None] = mapped_column("bndCode", Text)
    bnd_other_names: Mapped[str | None] = mapped_column("bndOtherNames", Text)
    bnd_origin_place: Mapped[str | None] = mapped_column("bndOriginPlace", Text)
    bnd_fk_countries: Mapped[str | None] = mapped_column("bndFKcountries", Text)
    bnd_starting_dates: Mapped[str | None] = mapped_column("bndStartingDates", Text)
    bnd_ending_dates: Mapped[str | None] = mapped_column("bndEndingDates", Text)
    bnd_fk_artists: Mapped[str | None] = mapped_column("bndFKartists", Text)
    bnd_fk_genres: Mapped[str | None] = mapped_column("bndFKgenres", Text)
    bnd_fk_subgenres: Mapped[str | None] = mapped_column("bndFKsubgenres", Text)
    bnd_fk_artisttypes: Mapped[str | None] = mapped_column("bndFKartisttypes", Text)
    bnd_websites: Mapped[str | None] = mapped_column("bndWebsites", Text)
    bnd_fk_images: Mapped[str | None] = mapped_column("bndFKimages", Text)
    bnd_top_tracks: Mapped[str | None] = mapped_column("bndtoptracks", Text)
    bnd_top_100: Mapped[str | None] = mapped_column("bndtop100", Text)
    bnd_bio_manual: Mapped[int | None] = mapped_column("bndBioManual", Integer, default=0)
    bnd_bio_source: Mapped[str | None] = mapped_column("bndBioSource", Text)
    bnd_metadata_refreshed_at: Mapped[str | None] = mapped_column(
        "bndMetadataRefreshedAt", Text
    )
    bnd_library_scanned_at: Mapped[str | None] = mapped_column("bndLibraryScannedAt", Text)
    bnd_lineup_imported_at: Mapped[str | None] = mapped_column("bndLineupImportedAt", Text)
    bnd_lineup_source: Mapped[str | None] = mapped_column("bndLineupSource", Text)
    bnd_related_similar_at: Mapped[str | None] = mapped_column("bndRelatedSimilarAt", Text)
    bnd_related_participations_at: Mapped[str | None] = mapped_column(
        "bndRelatedParticipationsAt", Text
    )
    bnd_related_legacy_imported: Mapped[int | None] = mapped_column(
        "bndRelatedLegacyImported", Integer, default=0
    )


class Release(Base):
    __tablename__ = "releases"

    rel_id: Mapped[int] = mapped_column("relID", Integer, primary_key=True)
    rel_title: Mapped[str | None] = mapped_column("relTitle", Text)
    rel_alt_title: Mapped[str | None] = mapped_column("relAltTitle", Text)
    rel_fk_bands: Mapped[str | None] = mapped_column("relFKbands", Text)
    rel_date: Mapped[str | None] = mapped_column("relDate", Text)
    rel_fk_companies: Mapped[str | None] = mapped_column("relFKcompanies", Text)
    rel_fk_subgenres: Mapped[str | None] = mapped_column("relFKsubgenres", Text)
    rel_fk_desc: Mapped[str | None] = mapped_column("relFKdesc", Text)
    rel_fk_instruments: Mapped[str | None] = mapped_column("relFKinstruments", Text)
    rel_duration: Mapped[str | None] = mapped_column("relDuration", Text)
    rel_fk_artists: Mapped[str | None] = mapped_column("relFKartists", Text)
    rel_fk_lineup: Mapped[str | None] = mapped_column("relFKlineup", Text)
    rel_release_code: Mapped[str | None] = mapped_column("relReleaseCode", Text)
    rel_fk_writers: Mapped[str | None] = mapped_column("relFKwriters", Text)
    rel_fk_features: Mapped[str | None] = mapped_column("relFKfeatures", Text)
    rel_fk_covers: Mapped[str | None] = mapped_column("relFKcovers", Text)


class Track(Base):
    __tablename__ = "tracks"

    tra_id: Mapped[int] = mapped_column("traID", Integer, primary_key=True)
    tra_name: Mapped[str | None] = mapped_column("traName", Text)
    tra_alt_name: Mapped[str | None] = mapped_column("traAltName", Text)
    tra_track_type: Mapped[str | None] = mapped_column("traTrackType", Text)
    tra_duration: Mapped[str | None] = mapped_column("traDuration", Text)
    tra_author_id: Mapped[str | None] = mapped_column("traAuthorID", Text)
    tra_band_id: Mapped[str | None] = mapped_column("traBandID", Text)
    tra_bpm: Mapped[str | None] = mapped_column("traBPM", Text)
    tra_video: Mapped[str | None] = mapped_column("traVideo", Text)


class TrackOverride(Base):
    __tablename__ = "track_overrides"

    tro_play_path: Mapped[str] = mapped_column("troPlayPath", Text, primary_key=True)
    tro_band_id: Mapped[int | None] = mapped_column("troBandID", Integer)
    tro_title: Mapped[str | None] = mapped_column("troTitle", Text)
    tro_lyrics_lrc: Mapped[str | None] = mapped_column("troLyricsLrc", Text)
    tro_lyrics_plain: Mapped[str | None] = mapped_column("troLyricsPlain", Text)
    tro_youtube_url: Mapped[str | None] = mapped_column("troYoutubeUrl", Text)
    tro_youtube_videos: Mapped[str | None] = mapped_column("troYoutubeVideos", Text)
    tro_updated_at: Mapped[str | None] = mapped_column("troUpdatedAt", Text)


class Playlist(Base):
    __tablename__ = "playlists"

    pla_id: Mapped[int] = mapped_column("plaID", Integer, primary_key=True)
    pla_name: Mapped[str | None] = mapped_column("plaName", Text)
    pla_type: Mapped[int] = mapped_column("plaType", Integer)
    pla_description: Mapped[str | None] = mapped_column("plaDescription", Text)
    pla_cover_path: Mapped[str | None] = mapped_column("plaCoverPath", Text)
    pla_spotify_id: Mapped[str | None] = mapped_column("plaSpotifyId", Text)
    pla_source: Mapped[str | None] = mapped_column("plaSource", Text)
    pla_kind: Mapped[str | None] = mapped_column("plaKind", Text)


class PlaylistTrackSnapshot(Base):
    __tablename__ = "playlist_track_snapshots"

    pts_entry_id: Mapped[int] = mapped_column("ptsEntryID", Integer, primary_key=True)
    pts_spotify_uri: Mapped[str | None] = mapped_column("ptsSpotifyUri", Text)
    pts_snapshot_title: Mapped[str | None] = mapped_column("ptsSnapshotTitle", Text)
    pts_snapshot_artist: Mapped[str | None] = mapped_column("ptsSnapshotArtist", Text)
    pts_snapshot_album: Mapped[str | None] = mapped_column("ptsSnapshotAlbum", Text)
    pts_release_date: Mapped[str | None] = mapped_column("ptsReleaseDate", Text)
    pts_duration_ms: Mapped[int | None] = mapped_column("ptsDurationMs", Integer)
    pts_popularity: Mapped[int | None] = mapped_column("ptsPopularity", Integer)
    pts_explicit: Mapped[int | None] = mapped_column("ptsExplicit", Integer)
    pts_genres: Mapped[str | None] = mapped_column("ptsGenres", Text)
    pts_record_label: Mapped[str | None] = mapped_column("ptsRecordLabel", Text)
    pts_danceability: Mapped[float | None] = mapped_column("ptsDanceability", Text)
    pts_energy: Mapped[float | None] = mapped_column("ptsEnergy", Text)
    pts_tempo: Mapped[float | None] = mapped_column("ptsTempo", Text)
    pts_valence: Mapped[float | None] = mapped_column("ptsValence", Text)
    pts_acousticness: Mapped[float | None] = mapped_column("ptsAcousticness", Text)
    pts_instrumentalness: Mapped[float | None] = mapped_column("ptsInstrumentalness", Text)
    pts_key: Mapped[int | None] = mapped_column("ptsKey", Integer)
    pts_mode: Mapped[int | None] = mapped_column("ptsMode", Integer)
    pts_loudness: Mapped[float | None] = mapped_column("ptsLoudness", Text)
    pts_speechiness: Mapped[float | None] = mapped_column("ptsSpeechiness", Text)
    pts_liveness: Mapped[float | None] = mapped_column("ptsLiveness", Text)
    pts_time_signature: Mapped[int | None] = mapped_column("ptsTimeSignature", Integer)


class SpotifyProfileAuth(Base):
    __tablename__ = "spotify_profile_auth"

    spa_user_id: Mapped[int] = mapped_column("spaUserID", Integer, primary_key=True)
    spa_access_token: Mapped[str | None] = mapped_column("spaAccessToken", Text)
    spa_refresh_token: Mapped[str | None] = mapped_column("spaRefreshToken", Text)
    spa_expires_at: Mapped[str | None] = mapped_column("spaExpiresAt", Text)
    spa_updated_at: Mapped[str | None] = mapped_column("spaUpdatedAt", Text)


class Series(Base):
    __tablename__ = "series"

    ser_id: Mapped[int] = mapped_column("serID", Integer, primary_key=True)
    ser_name: Mapped[str | None] = mapped_column("serName", Text)
    ser_code: Mapped[str | None] = mapped_column("serCode", Text)
    ser_other_names: Mapped[str | None] = mapped_column("serOtherNames", Text)
    ser_genre_id: Mapped[str | None] = mapped_column("serGenreID", Text)
    ser_sub_genre_id: Mapped[str | None] = mapped_column("serSubGenreID", Text)
    ser_starting_date: Mapped[str | None] = mapped_column("serStartingDate", Text)
    ser_ending_date: Mapped[str | None] = mapped_column("serEndingDate", Text)
    ser_studio: Mapped[str | None] = mapped_column("serStudio", Text)
    # TMDb-enriched fields (migrated onto legacy DBs via schema_migrate)
    ser_bio: Mapped[str | None] = mapped_column("serBio", Text)
    ser_bio_manual: Mapped[int | None] = mapped_column("serBioManual", Integer, default=0)
    ser_bio_source: Mapped[str | None] = mapped_column("serBioSource", Text)
    ser_origin_place: Mapped[str | None] = mapped_column("serOriginPlace", Text)
    ser_country_iso: Mapped[str | None] = mapped_column("serCountryIso", Text)
    ser_writers: Mapped[str | None] = mapped_column("serWriters", Text)
    ser_publishers: Mapped[str | None] = mapped_column("serPublishers", Text)
    ser_genres_json: Mapped[str | None] = mapped_column("serGenresJson", Text)
    ser_cast_json: Mapped[str | None] = mapped_column("serCastJson", Text)
    ser_links_json: Mapped[str | None] = mapped_column("serLinksJson", Text)
    ser_status: Mapped[str | None] = mapped_column("serStatus", Text)
    ser_type: Mapped[str | None] = mapped_column("serType", Text)
    ser_is_animated: Mapped[int | None] = mapped_column("serIsAnimated", Integer, default=0)
    ser_poster_url: Mapped[str | None] = mapped_column("serPosterUrl", Text)
    ser_backdrop_url: Mapped[str | None] = mapped_column("serBackdropUrl", Text)
    ser_images_json: Mapped[str | None] = mapped_column("serImagesJson", Text)
    ser_metadata_refreshed_at: Mapped[str | None] = mapped_column(
        "serMetadataRefreshedAt", Text
    )


class Season(Base):
    __tablename__ = "seasons"

    ssn_id: Mapped[int] = mapped_column("ssnID", Integer, primary_key=True)
    ssn_serie_id: Mapped[int | None] = mapped_column("ssnSerieID", Integer)
    ssn_subserie_id: Mapped[int | None] = mapped_column("ssnSubserieID", Integer)
    ssn_name: Mapped[str | None] = mapped_column("ssnName", Text)
    ssn_number: Mapped[int | None] = mapped_column("ssnNumber", Integer)


class Episode(Base):
    __tablename__ = "episodes"

    epi_id: Mapped[int] = mapped_column("epiID", Integer, primary_key=True)
    epi_number: Mapped[str | None] = mapped_column("epiNumber", Text)
    epi_name: Mapped[str | None] = mapped_column("epiName", Text)
    epi_season_id: Mapped[int | None] = mapped_column("epiSeasonID", Integer)


class User(Base):
    __tablename__ = "user"

    usr_id: Mapped[int] = mapped_column("usrID", Integer, primary_key=True)
    usr_machine_id: Mapped[str | None] = mapped_column("usrMachineID", String(50))
    usr_name: Mapped[str | None] = mapped_column("usrName", Text)
    usr_birth_date: Mapped[str | None] = mapped_column("usrBirthDate", Text)
    usr_password: Mapped[str | None] = mapped_column("usrPassword", Text)
    usr_mail: Mapped[str | None] = mapped_column("usrMail", Text)
    usr_first_name: Mapped[str | None] = mapped_column("usrFirstName", Text)
    usr_middle_name: Mapped[str | None] = mapped_column("usrMiddleName", Text)
    usr_last_name: Mapped[str | None] = mapped_column("usrLastName", Text)
    usr_image: Mapped[str | None] = mapped_column("usrImage", Text)
    usr_gender_id: Mapped[str | None] = mapped_column("usrGenderID", Text)
    usr_registration_date: Mapped[str | None] = mapped_column("usrRegistrationDate", Text)
    usr_last_login_date: Mapped[str | None] = mapped_column("usrLastLoginDate", Text)
    usr_role_id: Mapped[int | None] = mapped_column("usrRoleID", Integer)


class SystemDevice(Base):
    __tablename__ = "system"

    sys_id: Mapped[int] = mapped_column("sysID", Integer, primary_key=True)
    sys_device: Mapped[str | None] = mapped_column("sysDevice", Text)
    sys_login_date: Mapped[str | None] = mapped_column("sysLoginDate", Text)
    sys_dark_mode: Mapped[int | None] = mapped_column("sysDarkMode", Integer)


class PlaylistData(Base):
    __tablename__ = "playlistdata"

    pld_id: Mapped[int] = mapped_column("pldID", Integer, primary_key=True)
    pld_title: Mapped[str] = mapped_column("pldTitle", Text)
    pld_artist: Mapped[str] = mapped_column("pldArtist", Text)
    pld_release: Mapped[str] = mapped_column("pldRelease", Text)
    pld_path: Mapped[str] = mapped_column("pldPath", Text)
    pld_playlist: Mapped[int] = mapped_column("pldPlaylist", Integer)
    pld_album: Mapped[str | None] = mapped_column("pldAlbum", Text)
    pld_year: Mapped[str | None] = mapped_column("pldYear", Text)
    pld_sort_order: Mapped[int | None] = mapped_column("pldSortOrder", Integer)
    pld_unavailable: Mapped[int | None] = mapped_column("pldUnavailable", Integer)
    # Listening Wrapped module bucket: music (default) / series / movies / books / games
    pld_module: Mapped[str | None] = mapped_column("pldModule", Text)


class Reproduction(Base):
    __tablename__ = "reproductions"

    rep_id: Mapped[int] = mapped_column("repID", Integer, primary_key=True)
    rep_title: Mapped[str | None] = mapped_column("repTitle", Text)
    rep_artist_id: Mapped[int | None] = mapped_column("repArtistID", Integer)
    rep_release: Mapped[str | None] = mapped_column("repRelease", Text)
    rep_media_type: Mapped[int | None] = mapped_column("repMediaType", Integer)
    rep_reproductions: Mapped[str | None] = mapped_column("repReproductions", Text)
    rep_path: Mapped[str | None] = mapped_column("repPath", Text)
    rep_user_id: Mapped[int | None] = mapped_column("repUserID", Integer)


class ListeningDayPlay(Base):
    """Per-profile, per-day track plays for streaks and year Wrapped."""

    __tablename__ = "listening_day_plays"

    ldp_id: Mapped[int] = mapped_column(
        "ldpID", Integer, primary_key=True, autoincrement=True
    )
    ldp_user_id: Mapped[int] = mapped_column("ldpUserID", Integer, index=True)
    ldp_date: Mapped[str] = mapped_column("ldpDate", String(10), index=True)
    ldp_path: Mapped[str] = mapped_column("ldpPath", Text)
    ldp_artist_id: Mapped[int | None] = mapped_column("ldpArtistID", Integer)
    ldp_title: Mapped[str | None] = mapped_column("ldpTitle", Text)
    ldp_release: Mapped[str | None] = mapped_column("ldpRelease", Text)
    ldp_count: Mapped[int] = mapped_column("ldpCount", Integer, default=1)


class ModuleActivityDay(Base):
    """Per-profile, per-day activity for non-music module Wrapped."""

    __tablename__ = "module_activity_days"

    mad_id: Mapped[int] = mapped_column(
        "madID", Integer, primary_key=True, autoincrement=True
    )
    mad_user_id: Mapped[int] = mapped_column("madUserID", Integer, index=True)
    mad_date: Mapped[str] = mapped_column("madDate", String(10), index=True)
    mad_module: Mapped[str] = mapped_column("madModule", String(32), index=True)
    mad_entity_kind: Mapped[str] = mapped_column("madEntityKind", String(32))
    mad_entity_id: Mapped[str] = mapped_column("madEntityID", Text)
    mad_path: Mapped[str | None] = mapped_column("madPath", Text)
    mad_title: Mapped[str | None] = mapped_column("madTitle", Text)
    mad_franchise_id: Mapped[str | None] = mapped_column("madFranchiseID", Text)
    mad_franchise_title: Mapped[str | None] = mapped_column(
        "madFranchiseTitle", Text
    )
    mad_cover_url: Mapped[str | None] = mapped_column("madCoverUrl", Text)
    mad_group_id: Mapped[str | None] = mapped_column("madGroupID", Text)
    mad_group_title: Mapped[str | None] = mapped_column("madGroupTitle", Text)
    mad_vibe_key: Mapped[str | None] = mapped_column("madVibeKey", Text)
    mad_vibe_label: Mapped[str | None] = mapped_column("madVibeLabel", Text)
    mad_count: Mapped[int] = mapped_column("madCount", Integer, default=1)


class Movie(Base):
    __tablename__ = "movies"

    mov_id: Mapped[int] = mapped_column("movID", Integer, primary_key=True)
    mov_title: Mapped[str | None] = mapped_column("movTitle", Text)
    mov_genre_id: Mapped[str | None] = mapped_column("movGenreID", Text)
    mov_subgenre_id: Mapped[str | None] = mapped_column("mobSubgenreID", Text)
    mov_release_date: Mapped[str | None] = mapped_column("movReleaseDate", Text)
    mov_studio_id: Mapped[str | None] = mapped_column("movStudioID", Text)
    mov_director_id: Mapped[str | None] = mapped_column("movDirectorID", Text)
    mov_cover_id: Mapped[str | None] = mapped_column("movCoverID", Text)


class MovieWork(Base):
    """Disk franchise/work under Movies/{Letter}/{Work}/ — metadata + TMDb link."""

    __tablename__ = "movie_works"

    mwk_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    mwk_slug: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    mwk_name: Mapped[str | None] = mapped_column(Text)
    mwk_folder_path: Mapped[str | None] = mapped_column(Text)
    mwk_tmdb_collection_id: Mapped[int | None] = mapped_column(Integer)
    mwk_tmdb_movie_id: Mapped[int | None] = mapped_column(Integer)
    mwk_bio: Mapped[str | None] = mapped_column(Text)
    mwk_metadata_json: Mapped[str | None] = mapped_column(Text)
    mwk_refreshed_at: Mapped[str | None] = mapped_column(Text)


class Universe(Base):
    """Shared soft grouping across Movies and Series franchises.

    Art columns store media-root-relative paths to existing files under Media/
    (no dedicated Universes copy folder).
    """

    __tablename__ = "universes"

    uni_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    uni_name: Mapped[str] = mapped_column(Text)
    uni_slug: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    uni_overview: Mapped[str | None] = mapped_column(Text)
    uni_portrait_path: Mapped[str | None] = mapped_column(Text)
    uni_landscape_path: Mapped[str | None] = mapped_column(Text)
    uni_banner_path: Mapped[str | None] = mapped_column(Text)
    uni_logo_path: Mapped[str | None] = mapped_column(Text)
    uni_created_at: Mapped[str | None] = mapped_column(Text)
    uni_updated_at: Mapped[str | None] = mapped_column(Text)


class UniverseMember(Base):
    """Leaf membership (film / subseries / show) in a universe.

    ume_slug is the parent franchise/work id. ume_leaf_id is the film or
    subseries id (equals ume_slug for a series with no subseries).
    """

    __tablename__ = "universe_members"
    __table_args__ = (
        UniqueConstraint(
            "ume_universe_id",
            "ume_module",
            "ume_slug",
            "ume_leaf_id",
            name="uq_universe_member_leaf",
        ),
    )

    ume_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ume_universe_id: Mapped[int] = mapped_column(Integer, index=True)
    ume_module: Mapped[str] = mapped_column(String(32), index=True)  # movies | series
    ume_slug: Mapped[str] = mapped_column(String(255), index=True)  # franchise / work
    ume_leaf_id: Mapped[str] = mapped_column(String(512), index=True, default="")
    ume_source: Mapped[str | None] = mapped_column(String(64))  # manual | sync | tmdb


class UniverseFranchiseSync(Base):
    """Hidden sync rule: keep a franchise's current leaves in a universe."""

    __tablename__ = "universe_franchise_syncs"
    __table_args__ = (
        UniqueConstraint(
            "ufs_universe_id",
            "ufs_module",
            "ufs_franchise_slug",
            name="uq_universe_franchise_sync",
        ),
    )

    ufs_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ufs_universe_id: Mapped[int] = mapped_column(Integer, index=True)
    ufs_module: Mapped[str] = mapped_column(String(32), index=True)
    ufs_franchise_slug: Mapped[str] = mapped_column(String(255), index=True)


class Book(Base):
    __tablename__ = "books"

    boo_id: Mapped[int] = mapped_column("booID", Integer, primary_key=True)
    boo_title: Mapped[str | None] = mapped_column("booTitle", Text)
    boo_author_id: Mapped[str | None] = mapped_column("booAuthorID", Text)
    boo_release_date: Mapped[str | None] = mapped_column("booReleaseDate", Text)
    boo_series_id: Mapped[int | None] = mapped_column("booSeriesID", Integer)
    boo_number: Mapped[int | None] = mapped_column("booNumber", Integer)
    boo_isbn: Mapped[str | None] = mapped_column("bookISBN", Text)


class BookSeries(Base):
    __tablename__ = "bookseries"

    bos_id: Mapped[int] = mapped_column("bosID", Integer, primary_key=True)
    bos_name: Mapped[str | None] = mapped_column("bosName", Text)
    bos_creator_id: Mapped[str | None] = mapped_column("botCreatorID", Text)


class BookWork(Base):
    """Disk franchise/work under Books/{Letter}/{Work}/ — about metadata in DB."""

    __tablename__ = "book_works"

    bwk_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    bwk_slug: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    bwk_name: Mapped[str | None] = mapped_column(Text)
    bwk_folder_path: Mapped[str | None] = mapped_column(Text)
    bwk_bio: Mapped[str | None] = mapped_column(Text)
    bwk_metadata_json: Mapped[str | None] = mapped_column(Text)
    bwk_refreshed_at: Mapped[str | None] = mapped_column(Text)


class BookLeaf(Base):
    """Disk book leaf (PDF volume folder) about / cast / links / related."""

    __tablename__ = "book_leaves"

    blk_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    blk_book_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    blk_work_slug: Mapped[str | None] = mapped_column(String(255), index=True)
    blk_folder_path: Mapped[str | None] = mapped_column(Text)
    blk_title: Mapped[str | None] = mapped_column(Text)
    blk_metadata_json: Mapped[str | None] = mapped_column(Text)
    blk_refreshed_at: Mapped[str | None] = mapped_column(Text)


class Game(Base):
    """Games module (legacy expected gamName; table added for MyStack)."""

    __tablename__ = "games"

    gam_id: Mapped[int] = mapped_column("gamID", Integer, primary_key=True)
    gam_name: Mapped[str | None] = mapped_column("gamName", Text)
    gam_code: Mapped[str | None] = mapped_column("gamCode", Text)
    gam_release_date: Mapped[str | None] = mapped_column("gamReleaseDate", Text)
    gam_studio: Mapped[str | None] = mapped_column("gamStudio", Text)


class GameWork(Base):
    """Disk franchise/work under Games/{Platform}/{Letter}/{Work}/ — about in DB."""

    __tablename__ = "game_works"

    gwk_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    gwk_slug: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    gwk_name: Mapped[str | None] = mapped_column(Text)
    gwk_folder_path: Mapped[str | None] = mapped_column(Text)
    gwk_bio: Mapped[str | None] = mapped_column(Text)
    gwk_metadata_json: Mapped[str | None] = mapped_column(Text)
    gwk_refreshed_at: Mapped[str | None] = mapped_column(Text)


class GameLeaf(Base):
    """Disk game leaf (platform title folder) about / IGDB metadata in DB."""

    __tablename__ = "game_leaves"

    glk_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    glk_game_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    glk_work_slug: Mapped[str | None] = mapped_column(String(255), index=True)
    glk_folder_path: Mapped[str | None] = mapped_column(Text)
    glk_title: Mapped[str | None] = mapped_column(Text)
    glk_platform: Mapped[str | None] = mapped_column(Text)
    glk_metadata_json: Mapped[str | None] = mapped_column(Text)
    glk_refreshed_at: Mapped[str | None] = mapped_column(Text)


class Genre(Base):
    __tablename__ = "genres"

    gen_id: Mapped[int] = mapped_column("genID", Integer, primary_key=True)
    gen_name: Mapped[str | None] = mapped_column("genName", Text)
    gen_media_type_id: Mapped[int | None] = mapped_column("genMediaTypeID", Integer)


class Subgenre(Base):
    __tablename__ = "subgenres"

    sgn_id: Mapped[int] = mapped_column("sgnID", Integer, primary_key=True)
    sgn_name: Mapped[str | None] = mapped_column("sgnName", Text)
    sgn_genre_id: Mapped[int | None] = mapped_column("sgnGenreID", Integer)
    sgn_media_type_id: Mapped[int | None] = mapped_column("sgnMediaTypeID", Integer)


class Continent(Base):
    __tablename__ = "continents"

    con_id: Mapped[int] = mapped_column("conID", Integer, primary_key=True)
    con_name: Mapped[str | None] = mapped_column("conName", Text)
    con_iso: Mapped[str | None] = mapped_column("conISO", String(8))
    con_media_type_id: Mapped[int | None] = mapped_column("conMediaTypeID", Integer)


class Country(Base):
    __tablename__ = "countries"

    cou_id: Mapped[int] = mapped_column("couID", Integer, primary_key=True)
    cou_continent_id: Mapped[int | None] = mapped_column("couContinentID", Integer)
    cou_name: Mapped[str | None] = mapped_column("couName", Text)
    cou_iso: Mapped[str | None] = mapped_column("couISO", String(8))
    cou_media_type_id: Mapped[int | None] = mapped_column("couMediaTypeID", Integer)


class ArtistType(Base):
    __tablename__ = "artisttypes"

    aty_id: Mapped[int] = mapped_column("atyID", Integer, primary_key=True)
    aty_name: Mapped[str | None] = mapped_column("atyName", Text)


class ArtistParticipation(Base):
    __tablename__ = "artistparticipations"

    arp_id: Mapped[int] = mapped_column("arpID", Integer, primary_key=True)
    arp_fk_bands: Mapped[int | None] = mapped_column("arpFKbands", Integer)
    arp_fk_artists: Mapped[int | None] = mapped_column("arpFKartists", Integer)
    arp_start_dates: Mapped[str | None] = mapped_column("arpStartDates", Text)
    arp_end_dates: Mapped[str | None] = mapped_column("arpEndDates", Text)
    arp_fk_participation_types: Mapped[str | None] = mapped_column(
        "arpFKparticipationtypes", Text
    )
    arp_fk_instruments: Mapped[str | None] = mapped_column("artFKinstruments", Text)
    arp_manual: Mapped[int | None] = mapped_column("arpManual", Integer, default=0)


class Instrument(Base):
    __tablename__ = "instruments"

    ins_id: Mapped[int] = mapped_column("insID", Integer, primary_key=True)
    ins_name: Mapped[str | None] = mapped_column("insName", Text)
    ins_fk_instrumenttypes: Mapped[str | None] = mapped_column("insFKinstrumenttypes", Text)


class Artist(Base):
    __tablename__ = "artists"

    art_id: Mapped[int] = mapped_column("artID", Integer, primary_key=True)
    art_code: Mapped[str | None] = mapped_column("artCode", Text)
    art_name: Mapped[str | None] = mapped_column("artName", Text)
    art_stage_name: Mapped[str | None] = mapped_column("artStageName", Text)
    art_aliases: Mapped[str | None] = mapped_column("artAliases", Text)
    art_birth_date: Mapped[str | None] = mapped_column("artBirthDate", Text)
    art_birth_place: Mapped[str | None] = mapped_column("artBirthPlace", Text)
    art_birth_fk_countries: Mapped[str | None] = mapped_column("artBirthFKcountries", Text)
    art_death_date: Mapped[str | None] = mapped_column("artDeathDate", Text)
    art_death_place: Mapped[str | None] = mapped_column("artDeathPlace", Text)
    art_death_fk_countries: Mapped[str | None] = mapped_column("artDeathFKcountries", Text)
    art_fk_voicetypes: Mapped[str | None] = mapped_column("artFKvoicetypes", Text)
    art_fk_instruments: Mapped[str | None] = mapped_column("artFKinstruments", Text)
    art_fk_genders: Mapped[str | None] = mapped_column("artFKgenders", Text)
    art_fk_occupations: Mapped[str | None] = mapped_column("artFKoccupations", Text)
    art_fk_images: Mapped[str | None] = mapped_column("artFKimages", Text)
    art_photo_url: Mapped[str | None] = mapped_column("artPhotoUrl", Text)
    art_photo_source: Mapped[str | None] = mapped_column("artPhotoSource", Text)
    art_photo_fetched_at: Mapped[str | None] = mapped_column("artPhotoFetchedAt", Text)
    art_photo_manual: Mapped[int | None] = mapped_column("artPhotoManual", Integer, default=0)
    art_fields_manual: Mapped[str | None] = mapped_column("artFieldsManual", Text)
    art_source: Mapped[str | None] = mapped_column("artSource", Text)
    art_external_urls: Mapped[str | None] = mapped_column("artExternalUrls", Text)
    art_related_similar_at: Mapped[str | None] = mapped_column("artRelatedSimilarAt", Text)
    art_related_participations_at: Mapped[str | None] = mapped_column(
        "artRelatedParticipationsAt", Text
    )


class EntityLink(Base):
    __tablename__ = "entity_links"

    lnk_id: Mapped[int] = mapped_column("lnkID", Integer, primary_key=True)
    lnk_fk_bands: Mapped[int | None] = mapped_column("lnkFKbands", Integer)
    lnk_fk_artists: Mapped[int | None] = mapped_column("lnkFKartists", Integer)
    lnk_category: Mapped[str | None] = mapped_column("lnkCategory", Text)
    lnk_label: Mapped[str | None] = mapped_column("lnkLabel", Text)
    lnk_url: Mapped[str | None] = mapped_column("lnkURL", Text)
    lnk_logo_key: Mapped[str | None] = mapped_column("lnkLogoKey", Text)
    lnk_logo_path: Mapped[str | None] = mapped_column("lnkLogoPath", Text)
    lnk_source: Mapped[str | None] = mapped_column("lnkSource", Text)
    lnk_manual: Mapped[int | None] = mapped_column("lnkManual", Integer, default=0)
    lnk_hidden: Mapped[int | None] = mapped_column("lnkHidden", Integer, default=0)
    lnk_mb_type: Mapped[str | None] = mapped_column("lnkMBType", Text)


class EntityRelated(Base):
    __tablename__ = "entity_related"

    erl_id: Mapped[int] = mapped_column("erlID", Integer, primary_key=True)
    erl_kind: Mapped[str | None] = mapped_column("erlKind", Text)
    erl_fk_bands: Mapped[int | None] = mapped_column("erlFKbands", Integer)
    erl_fk_artists: Mapped[int | None] = mapped_column("erlFKartists", Integer)
    erl_target_band_id: Mapped[int | None] = mapped_column("erlTargetBandID", Integer)
    erl_name: Mapped[str | None] = mapped_column("erlName", Text)
    erl_code: Mapped[str | None] = mapped_column("erlCode", Text)
    erl_photo_url: Mapped[str | None] = mapped_column("erlPhotoUrl", Text)
    erl_external_urls: Mapped[str | None] = mapped_column("erlExternalUrls", Text)
    erl_source: Mapped[str | None] = mapped_column("erlSource", Text)
    erl_manual: Mapped[int | None] = mapped_column("erlManual", Integer, default=0)
    erl_hidden: Mapped[int | None] = mapped_column("erlHidden", Integer, default=0)
    erl_sort_order: Mapped[int | None] = mapped_column("erlSortOrder", Integer, default=0)


class MediaItemMeta(Base):
    """Per-band Video/Library folder metadata (DB-only; no sidecar files)."""

    __tablename__ = "media_item_meta"

    mim_id: Mapped[int] = mapped_column("mimID", Integer, primary_key=True)
    mim_band_id: Mapped[int] = mapped_column("mimBandID", Integer, index=True)
    mim_kind: Mapped[str] = mapped_column("mimKind", String(16), index=True)
    mim_item_id: Mapped[str] = mapped_column("mimItemID", String(64), index=True)
    mim_description: Mapped[str | None] = mapped_column("mimDescription", Text)
    mim_director: Mapped[str | None] = mapped_column("mimDirector", Text)
    mim_author: Mapped[str | None] = mapped_column("mimAuthor", Text)
    mim_publisher: Mapped[str | None] = mapped_column("mimPublisher", Text)
    mim_genres: Mapped[str | None] = mapped_column("mimGenres", Text)
    mim_content_category: Mapped[str | None] = mapped_column(
        "mimContentCategory", Text
    )
    mim_country_iso: Mapped[str | None] = mapped_column("mimCountryIso", Text)
    mim_languages: Mapped[str | None] = mapped_column("mimLanguages", Text)
    mim_updated_at: Mapped[str | None] = mapped_column("mimUpdatedAt", Text)


class StaffRole(Base):
    """Canonical staff credit roles with language visibility type."""

    __tablename__ = "staff_roles"

    sro_id: Mapped[int] = mapped_column("sroID", Integer, primary_key=True)
    sro_name: Mapped[str] = mapped_column("sroName", String(128), unique=True)
    # original | dub | hybrid
    sro_type: Mapped[str] = mapped_column("sroType", String(16), default="hybrid")


class ReleaseStaffMember(Base):
    """Per-release staff credits (DB-backed; no JSON override files)."""

    __tablename__ = "release_staff_members"

    rsm_id: Mapped[int] = mapped_column("rsmID", Integer, primary_key=True)
    rsm_band_id: Mapped[int] = mapped_column("rsmBandID", Integer, index=True)
    rsm_release_id: Mapped[str] = mapped_column("rsmReleaseID", String(64), index=True)
    rsm_member_key: Mapped[str] = mapped_column("rsmMemberKey", String(64), index=True)
    rsm_name: Mapped[str] = mapped_column("rsmName", Text)
    rsm_photo_url: Mapped[str | None] = mapped_column("rsmPhotoUrl", Text)
    rsm_roles_json: Mapped[str | None] = mapped_column("rsmRolesJson", Text)
    rsm_sort_order: Mapped[int | None] = mapped_column("rsmSortOrder", Integer, default=0)


class RemoteMediaSeason(Base):
    """Virtual seasons for a Series leaf folder (link-based / hybrid)."""

    __tablename__ = "remote_media_seasons"

    rms_id: Mapped[int] = mapped_column("rmsID", Integer, primary_key=True)
    rms_module: Mapped[str] = mapped_column("rmsModule", String(16), index=True)
    rms_folder_path: Mapped[str] = mapped_column("rmsFolderPath", String(512), index=True)
    rms_title: Mapped[str] = mapped_column("rmsTitle", Text)
    rms_date_iso: Mapped[str | None] = mapped_column("rmsDateIso", String(32))
    rms_is_specials: Mapped[int | None] = mapped_column("rmsIsSpecials", Integer, default=0)
    rms_sort_order: Mapped[int | None] = mapped_column("rmsSortOrder", Integer, default=0)
    rms_updated_at: Mapped[str | None] = mapped_column("rmsUpdatedAt", Text)


class RemoteMediaEpisode(Base):
    """Episode URL rows under a remote season."""

    __tablename__ = "remote_media_episodes"

    rme_id: Mapped[int] = mapped_column("rmeID", Integer, primary_key=True)
    rme_module: Mapped[str] = mapped_column("rmeModule", String(16), index=True)
    rme_folder_path: Mapped[str] = mapped_column("rmeFolderPath", String(512), index=True)
    rme_season_id: Mapped[int] = mapped_column("rmeSeasonID", Integer, index=True)
    rme_number: Mapped[int | None] = mapped_column("rmeNumber", Integer)
    rme_title: Mapped[str] = mapped_column("rmeTitle", Text)
    rme_date_iso: Mapped[str | None] = mapped_column("rmeDateIso", String(32))
    rme_url: Mapped[str] = mapped_column("rmeUrl", Text)
    rme_sort_order: Mapped[int | None] = mapped_column("rmeSortOrder", Integer, default=0)
    rme_updated_at: Mapped[str | None] = mapped_column("rmeUpdatedAt", Text)


class RemoteMediaLink(Base):
    """Movie links (movie/trailer/extra) or book volume URLs for a leaf folder."""

    __tablename__ = "remote_media_links"

    rml_id: Mapped[int] = mapped_column("rmlID", Integer, primary_key=True)
    rml_module: Mapped[str] = mapped_column("rmlModule", String(16), index=True)
    rml_folder_path: Mapped[str] = mapped_column("rmlFolderPath", String(512), index=True)
    rml_role: Mapped[str] = mapped_column("rmlRole", String(32), default="extra")
    rml_title: Mapped[str] = mapped_column("rmlTitle", Text)
    rml_url: Mapped[str] = mapped_column("rmlUrl", Text)
    rml_number: Mapped[int | None] = mapped_column("rmlNumber", Integer)
    rml_date_iso: Mapped[str | None] = mapped_column("rmlDateIso", String(32))
    rml_sort_order: Mapped[int | None] = mapped_column("rmlSortOrder", Integer, default=0)
    rml_updated_at: Mapped[str | None] = mapped_column("rmlUpdatedAt", Text)


class ApiAuth(Base):
    __tablename__ = "apiauth"

    api_id: Mapped[int] = mapped_column("apiID", Integer, primary_key=True)
    api_name: Mapped[str | None] = mapped_column("apiName", Text)
    api_key_encrypted: Mapped[str | None] = mapped_column("apiKeyEncrypted", Text)
    api_secret_encrypted: Mapped[str | None] = mapped_column("apiSecretEncrypted", Text)
    api_url: Mapped[str | None] = mapped_column("apiURL", Text)
    api_doc: Mapped[str | None] = mapped_column("apiDoc", Text)
    api_token: Mapped[str | None] = mapped_column("apiToken", Text)


class CollectionItem(Base):
    """Per-profile physical music collection leaf (edition × media)."""

    __tablename__ = "collection_items"

    col_id: Mapped[int] = mapped_column("colID", Integer, primary_key=True)
    col_user_id: Mapped[int] = mapped_column("colUserID", Integer, index=True)
    col_match_key: Mapped[str] = mapped_column("colMatchKey", String(512), index=True)
    col_artist: Mapped[str] = mapped_column("colArtist", Text)
    col_title: Mapped[str] = mapped_column("colTitle", Text)
    col_edition: Mapped[str | None] = mapped_column("colEdition", Text)
    col_release_type: Mapped[str | None] = mapped_column("colReleaseType", Text)
    col_original_date: Mapped[str | None] = mapped_column("colOriginalDate", String(32))
    col_edition_date: Mapped[str | None] = mapped_column("colEditionDate", String(32))
    col_media_type: Mapped[str | None] = mapped_column("colMediaType", Text)
    col_version: Mapped[str | None] = mapped_column("colVersion", Text)
    col_genres_json: Mapped[str | None] = mapped_column("colGenresJson", Text)
    col_country: Mapped[str | None] = mapped_column("colCountry", Text)
    col_country_iso: Mapped[str | None] = mapped_column("colCountryIso", String(8))
    col_animation_json: Mapped[str | None] = mapped_column("colAnimationJson", Text)
    col_canvas_json: Mapped[str | None] = mapped_column("colCanvasJson", Text)
    col_autographs_json: Mapped[str | None] = mapped_column("colAutographsJson", Text)
    col_pending_extra_json: Mapped[str | None] = mapped_column("colPendingExtraJson", Text)
    col_pending_cleared_json: Mapped[str | None] = mapped_column(
        "colPendingClearedJson", Text
    )
    col_folder_path: Mapped[str | None] = mapped_column("colFolderPath", Text)
    col_release_folder_path: Mapped[str | None] = mapped_column(
        "colReleaseFolderPath", Text
    )
    col_band_id: Mapped[int | None] = mapped_column("colBandID", Integer)
    col_release_id: Mapped[str | None] = mapped_column("colReleaseID", String(64))
    col_notes: Mapped[str | None] = mapped_column("colNotes", Text)
    col_created_at: Mapped[str | None] = mapped_column("colCreatedAt", Text)
    col_updated_at: Mapped[str | None] = mapped_column("colUpdatedAt", Text)


class Tour(Base):
    """Artist concert tour folder under Music/{Letter}/{Artist}/Tours/."""

    __tablename__ = "tours"

    tur_id: Mapped[int] = mapped_column("turID", Integer, primary_key=True)
    tur_band_id: Mapped[int] = mapped_column("turBandID", Integer, index=True)
    tur_folder_path: Mapped[str] = mapped_column("turFolderPath", String(512), index=True)
    tur_date_iso: Mapped[str | None] = mapped_column("turDateIso", String(32))
    tur_title: Mapped[str] = mapped_column("turTitle", Text)
    tur_is_support: Mapped[int] = mapped_column("turIsSupport", Integer, default=0)
    tur_main_artist_name: Mapped[str | None] = mapped_column("turMainArtistName", Text)
    tur_opener_letter: Mapped[str | None] = mapped_column("turOpenerLetter", String(8))
    tur_poster_url: Mapped[str | None] = mapped_column("turPosterUrl", Text)
    tur_banner_url: Mapped[str | None] = mapped_column("turBannerUrl", Text)
    tur_logo_url: Mapped[str | None] = mapped_column("turLogoUrl", Text)
    tur_album_title: Mapped[str | None] = mapped_column("turAlbumTitle", Text)
    tur_album_cover_url: Mapped[str | None] = mapped_column("turAlbumCoverUrl", Text)
    tur_synced_at: Mapped[str | None] = mapped_column("turSyncedAt", Text)


class TourShow(Base):
    """One attended show folder under a tour."""

    __tablename__ = "tour_shows"

    tsh_id: Mapped[int] = mapped_column("tshID", Integer, primary_key=True)
    tsh_tour_id: Mapped[int] = mapped_column("tshTourID", Integer, index=True)
    tsh_band_id: Mapped[int] = mapped_column("tshBandID", Integer, index=True)
    tsh_folder_path: Mapped[str] = mapped_column("tshFolderPath", String(512), index=True)
    tsh_join_key: Mapped[str] = mapped_column("tshJoinKey", String(512), index=True)
    tsh_date_iso: Mapped[str | None] = mapped_column("tshDateIso", String(32))
    tsh_country: Mapped[str | None] = mapped_column("tshCountry", Text)
    tsh_city: Mapped[str | None] = mapped_column("tshCity", Text)
    tsh_venue: Mapped[str | None] = mapped_column("tshVenue", Text)
    tsh_poster_url: Mapped[str | None] = mapped_column("tshPosterUrl", Text)
    tsh_banner_url: Mapped[str | None] = mapped_column("tshBannerUrl", Text)
    tsh_promoter: Mapped[str | None] = mapped_column("tshPromoter", Text)
    tsh_ticketer: Mapped[str | None] = mapped_column("tshTicketer", Text)
    tsh_setlistfm_id: Mapped[str | None] = mapped_column("tshSetlistfmId", String(64))
    tsh_has_promo: Mapped[int] = mapped_column("tshHasPromo", Integer, default=0)
    tsh_has_gallery: Mapped[int] = mapped_column("tshHasGallery", Integer, default=0)
    tsh_has_souvenirs: Mapped[int] = mapped_column("tshHasSouvenirs", Integer, default=0)
    tsh_has_recording: Mapped[int] = mapped_column("tshHasRecording", Integer, default=0)
    tsh_synced_at: Mapped[str | None] = mapped_column("tshSyncedAt", Text)


class TourShowBill(Base):
    """Main act / support artists for a show (resolved via Sync artists)."""

    __tablename__ = "tour_show_bills"

    tsb_id: Mapped[int] = mapped_column("tsbID", Integer, primary_key=True)
    tsb_show_id: Mapped[int] = mapped_column("tsbShowID", Integer, index=True)
    tsb_band_id: Mapped[int | None] = mapped_column("tsbBandID", Integer, index=True)
    tsb_artist_name: Mapped[str] = mapped_column("tsbArtistName", Text)
    # main | support
    tsb_role: Mapped[str] = mapped_column("tsbRole", String(16), default="main")
    tsb_opener_order: Mapped[str | None] = mapped_column("tsbOpenerOrder", String(8))
    tsb_synced_at: Mapped[str | None] = mapped_column("tsbSyncedAt", Text)


class TourShowSetlist(Base):
    """Cached setlist.fm tracklist for a show."""

    __tablename__ = "tour_show_setlists"

    tss_id: Mapped[int] = mapped_column("tssID", Integer, primary_key=True)
    tss_show_id: Mapped[int] = mapped_column("tssShowID", Integer, index=True, unique=True)
    tss_setlistfm_id: Mapped[str | None] = mapped_column("tssSetlistfmId", String(64))
    tss_tracks_json: Mapped[str | None] = mapped_column("tssTracksJson", Text)
    tss_fetched_at: Mapped[str | None] = mapped_column("tssFetchedAt", Text)


class ExclusiveLink(Base):
    """External Exclusive links (Photos hub + entity Gallery Exclusive grids)."""

    __tablename__ = "exclusive_links"

    exl_id: Mapped[int] = mapped_column("exlID", Integer, primary_key=True)
    # photos | music | movies | series | books | games
    exl_media_type: Mapped[str] = mapped_column("exlMediaType", String(16), index=True)
    # photo | video
    exl_content_type: Mapped[str] = mapped_column("exlContentType", String(16), index=True)
    exl_title: Mapped[str] = mapped_column("exlTitle", Text)
    exl_url: Mapped[str] = mapped_column("exlUrl", Text)
    # Soft identity: normalized name key; optional concrete id when known
    exl_entity_key: Mapped[str] = mapped_column("exlEntityKey", Text, index=True)
    exl_entity_name: Mapped[str] = mapped_column("exlEntityName", Text)
    exl_entity_id: Mapped[str | None] = mapped_column("exlEntityId", String(64), index=True)
    exl_franchise_key: Mapped[str | None] = mapped_column("exlFranchiseKey", Text)
    exl_franchise_name: Mapped[str | None] = mapped_column("exlFranchiseName", Text)
    exl_created_at: Mapped[str | None] = mapped_column("exlCreatedAt", Text)
    exl_updated_at: Mapped[str | None] = mapped_column("exlUpdatedAt", Text)


class MerchCategory(Base):
    """MERCH category: plural label; prefix = singular (label without trailing s)."""

    __tablename__ = "merch_categories"

    mrc_id: Mapped[int] = mapped_column("mrcID", Integer, primary_key=True)
    mrc_prefix: Mapped[str] = mapped_column("mrcPrefix", String(64), unique=True)
    mrc_label: Mapped[str] = mapped_column("mrcLabel", Text)
    # landscape | portrait | square
    mrc_orientation: Mapped[str] = mapped_column(
        "mrcOrientation", String(16), default="square"
    )
    mrc_sort: Mapped[int] = mapped_column("mrcSort", Integer, default=0)
    mrc_created_at: Mapped[str | None] = mapped_column("mrcCreatedAt", Text)


class HobbyCollection(Base):
    """Per-profile hobby collection (Marbles, Uno, Fillable album, …)."""

    __tablename__ = "hobby_collections"

    hbc_id: Mapped[int] = mapped_column("hbcID", Integer, primary_key=True)
    hbc_user_id: Mapped[int] = mapped_column("hbcUserID", Integer, index=True)
    hbc_name: Mapped[str] = mapped_column("hbcName", Text)
    hbc_preset: Mapped[str] = mapped_column("hbcPreset", String(32), default="generic")
    hbc_icon_path: Mapped[str | None] = mapped_column("hbcIconPath", Text)
    hbc_private: Mapped[bool] = mapped_column("hbcPrivate", Integer, default=0)
    # Ordered enabled field keys (builtins + custom_*); null → preset defaults.
    hbc_fields_json: Mapped[str | None] = mapped_column("hbcFieldsJson", Text)
    # [{ "key": "custom_…", "label": "…" }] user-defined text columns.
    hbc_custom_fields_json: Mapped[str | None] = mapped_column(
        "hbcCustomFieldsJson", Text
    )
    # Limited / finite set (vs evergrowing like marbles).
    hbc_limited: Mapped[bool] = mapped_column("hbcLimited", Integer, default=0)
    # Optional finite size for the whole collection (e.g. 6 cans in a set).
    hbc_collection_total: Mapped[int | None] = mapped_column(
        "hbcCollectionTotal", Integer
    )
    # Limited-set meta: year, brand, theme, missing, duplicates, shop_url, tutorial_url.
    hbc_meta_json: Mapped[str | None] = mapped_column("hbcMetaJson", Text)
    hbc_created_at: Mapped[str | None] = mapped_column("hbcCreatedAt", Text)
    hbc_updated_at: Mapped[str | None] = mapped_column("hbcUpdatedAt", Text)


class HobbyItem(Base):
    """Shared field-bag row inside a hobby collection."""

    __tablename__ = "hobby_items"

    hbi_id: Mapped[int] = mapped_column("hbiID", Integer, primary_key=True)
    hbi_collection_id: Mapped[int] = mapped_column("hbiCollectionID", Integer, index=True)
    hbi_user_id: Mapped[int] = mapped_column("hbiUserID", Integer, index=True)
    hbi_title: Mapped[str | None] = mapped_column("hbiTitle", Text)
    hbi_brand: Mapped[str | None] = mapped_column("hbiBrand", Text)
    hbi_theme: Mapped[str | None] = mapped_column("hbiTheme", Text)
    hbi_type: Mapped[str | None] = mapped_column("hbiType", Text)
    hbi_category: Mapped[str | None] = mapped_column("hbiCategory", Text)
    hbi_size: Mapped[str | None] = mapped_column("hbiSize", Text)
    hbi_style: Mapped[str | None] = mapped_column("hbiStyle", Text)
    hbi_quantity: Mapped[int] = mapped_column("hbiQuantity", Integer, default=1)
    hbi_total_slots: Mapped[int | None] = mapped_column("hbiTotalSlots", Integer)
    hbi_year: Mapped[int | None] = mapped_column("hbiYear", Integer)
    hbi_box_size: Mapped[str | None] = mapped_column("hbiBoxSize", Text)
    hbi_missing_json: Mapped[str | None] = mapped_column("hbiMissingJson", Text)
    hbi_duplicates_json: Mapped[str | None] = mapped_column("hbiDuplicatesJson", Text)
    hbi_image_path: Mapped[str | None] = mapped_column("hbiImagePath", Text)
    hbi_image_url: Mapped[str | None] = mapped_column("hbiImageUrl", Text)
    hbi_shop_url: Mapped[str | None] = mapped_column("hbiShopUrl", Text)
    hbi_tutorial_url: Mapped[str | None] = mapped_column("hbiTutorialUrl", Text)
    hbi_notes: Mapped[str | None] = mapped_column("hbiNotes", Text)
    # Values for custom_* columns: { "custom_abc": "text" }.
    hbi_extra_json: Mapped[str | None] = mapped_column("hbiExtraJson", Text)
    # Hidden unless session NSFW is unlocked (same gate as private collections).
    hbi_private: Mapped[bool] = mapped_column("hbiPrivate", Integer, default=0)
    hbi_created_at: Mapped[str | None] = mapped_column("hbiCreatedAt", Text)
    hbi_updated_at: Mapped[str | None] = mapped_column("hbiUpdatedAt", Text)


class HobbyFieldOption(Base):
    """Typable-dropdown values (style/theme/type/size/…) per collection or global seed."""

    __tablename__ = "hobby_field_options"

    hfo_id: Mapped[int] = mapped_column("hfoID", Integer, primary_key=True)
    hfo_user_id: Mapped[int] = mapped_column("hfoUserID", Integer, index=True)
    hfo_collection_id: Mapped[int | None] = mapped_column(
        "hfoCollectionID", Integer, index=True
    )
    hfo_field: Mapped[str] = mapped_column("hfoField", String(32), index=True)
    hfo_value: Mapped[str] = mapped_column("hfoValue", Text)
    hfo_created_at: Mapped[str | None] = mapped_column("hfoCreatedAt", Text)


class SeriesEpisodeTags(Base):
    """Admin tags on Series leaf episodes (disk + remote ids), up to 3 per episode."""

    __tablename__ = "series_episode_tags"

    set_id: Mapped[int] = mapped_column("setID", Integer, primary_key=True)
    set_leaf_path: Mapped[str] = mapped_column("setLeafPath", Text, index=True)
    set_episode_id: Mapped[str] = mapped_column("setEpisodeID", Text, index=True)
    set_tags_json: Mapped[str | None] = mapped_column("setTagsJson", Text)


class LeafOwnership(Base):
    """Per-profile owned/signed markers for Books/Movies/Series/Games leaves."""

    __tablename__ = "leaf_ownership"
    __table_args__ = (
        UniqueConstraint(
            "lfoUserID",
            "lfoModule",
            "lfoFolderPath",
            name="uq_leaf_ownership_user_mod_path",
        ),
    )

    lfo_id: Mapped[int] = mapped_column("lfoID", Integer, primary_key=True)
    lfo_user_id: Mapped[int] = mapped_column("lfoUserID", Integer, index=True)
    lfo_module: Mapped[str] = mapped_column("lfoModule", String(16), index=True)
    lfo_folder_path: Mapped[str] = mapped_column("lfoFolderPath", Text, index=True)
    lfo_leaf_id: Mapped[str | None] = mapped_column("lfoLeafID", String(64))
    lfo_owned: Mapped[int] = mapped_column("lfoOwned", Integer, default=0)
    lfo_signed: Mapped[int] = mapped_column("lfoSigned", Integer, default=0)
    lfo_title: Mapped[str | None] = mapped_column("lfoTitle", Text)
    lfo_franchise: Mapped[str | None] = mapped_column("lfoFranchise", Text)
    lfo_year: Mapped[str | None] = mapped_column("lfoYear", String(16))
    lfo_edition: Mapped[str | None] = mapped_column("lfoEdition", Text)
    lfo_format: Mapped[str | None] = mapped_column("lfoFormat", Text)
    lfo_genres_json: Mapped[str | None] = mapped_column("lfoGenresJson", Text)
    lfo_autographs_json: Mapped[str | None] = mapped_column("lfoAutographsJson", Text)
    lfo_notes: Mapped[str | None] = mapped_column("lfoNotes", Text)
    lfo_updated_at: Mapped[str | None] = mapped_column("lfoUpdatedAt", Text)


class SubjectMediaLink(Base):
    """Band ↔ cross-module media path (biopics / subject bridges).

    Complements franchise_overrides.json ``link`` edges when the artist folder
    name does not match the movie/series/book/game franchise slug.
    """

    __tablename__ = "subject_media_links"
    __table_args__ = (
        UniqueConstraint(
            "smlBandID",
            "smlFolderPath",
            name="uq_subject_media_band_path",
        ),
    )

    sml_id: Mapped[int] = mapped_column("smlID", Integer, primary_key=True)
    sml_band_id: Mapped[int] = mapped_column("smlBandID", Integer, index=True)
    sml_module: Mapped[str] = mapped_column("smlModule", String(16), index=True)
    sml_folder_path: Mapped[str] = mapped_column("smlFolderPath", Text)
    sml_reason: Mapped[str | None] = mapped_column("smlReason", Text)
    sml_created_at: Mapped[str | None] = mapped_column("smlCreatedAt", Text)


class ReleaseBonusLink(Base):
    """Host release <- bonus source release (DB-only; no sidecar files).

    Bonus sources are flat standalone Singles or Extended Plays. Each bonus
    source attaches to at most one host.
    """

    __tablename__ = "release_bonus_links"
    __table_args__ = (
        UniqueConstraint(
            "rblHostBandID",
            "rblHostReleaseID",
            "rblBonusReleaseID",
            name="uq_release_bonus_host_bonus",
        ),
        UniqueConstraint(
            "rblBonusBandID",
            "rblBonusReleaseID",
            name="uq_release_bonus_source",
        ),
    )

    rbl_id: Mapped[int] = mapped_column("rblID", Integer, primary_key=True)
    rbl_host_band_id: Mapped[int] = mapped_column("rblHostBandID", Integer, index=True)
    rbl_host_release_id: Mapped[str] = mapped_column(
        "rblHostReleaseID", String(64), index=True
    )
    rbl_bonus_band_id: Mapped[int] = mapped_column("rblBonusBandID", Integer, index=True)
    rbl_bonus_release_id: Mapped[str] = mapped_column(
        "rblBonusReleaseID", String(64), index=True
    )
    rbl_created_at: Mapped[str | None] = mapped_column("rblCreatedAt", Text)
