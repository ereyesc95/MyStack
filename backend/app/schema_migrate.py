"""Lightweight SQLite schema patches for legacy DB files."""
from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def migrate_schema(eng: Engine) -> None:
    if eng.dialect.name != "sqlite":
        return
    with eng.begin() as conn:
        tables = set(inspect(eng).get_table_names())
        if "app_settings" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE app_settings (
                        "apsKey" TEXT NOT NULL PRIMARY KEY,
                        "apsValue" TEXT
                    )
                    """
                )
            )
        if "countries" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("countries")}
            if "couContinentID" not in cols:
                conn.execute(
                    text('ALTER TABLE countries ADD COLUMN "couContinentID" INTEGER')
                )
            if "couMediaTypeID" not in cols:
                conn.execute(
                    text('ALTER TABLE countries ADD COLUMN "couMediaTypeID" INTEGER')
                )
        if "genres" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("genres")}
            if "genMediaTypeID" not in cols:
                conn.execute(
                    text('ALTER TABLE genres ADD COLUMN "genMediaTypeID" INTEGER')
                )
        if "artists" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("artists")}
            for col, typ in (
                ("artBirthDate", "TEXT"),
                ("artBirthPlace", "TEXT"),
                ("artBirthFKcountries", "TEXT"),
                ("artDeathDate", "TEXT"),
                ("artDeathPlace", "TEXT"),
                ("artDeathFKcountries", "TEXT"),
                ("artFKvoicetypes", "TEXT"),
                ("artFKinstruments", "TEXT"),
                ("artFKoccupations", "TEXT"),
                ("artFKimages", "TEXT"),
            ):
                if col not in cols:
                    conn.execute(text(f'ALTER TABLE artists ADD COLUMN "{col}" {typ}'))
        if "reproductions" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("reproductions")}
            if "repUserID" not in cols:
                conn.execute(
                    text('ALTER TABLE reproductions ADD COLUMN "repUserID" INTEGER')
                )
        if "bands" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("bands")}
            for col, typ in (
                ("bndBioManual", "INTEGER"),
                ("bndBioSource", "TEXT"),
                ("bndMetadataRefreshedAt", "TEXT"),
                ("bndLibraryScannedAt", "TEXT"),
                ("bndLineupImportedAt", "TEXT"),
                ("bndLineupSource", "TEXT"),
                ("bndRelatedSimilarAt", "TEXT"),
                ("bndRelatedParticipationsAt", "TEXT"),
                ("bndRelatedLegacyImported", "INTEGER"),
            ):
                if col not in cols:
                    conn.execute(text(f'ALTER TABLE bands ADD COLUMN "{col}" {typ}'))
        if "artistparticipations" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("artistparticipations")}
            for col, typ in (
                ("arpStartDates", "TEXT"),
                ("arpEndDates", "TEXT"),
                ("arpFKparticipationtypes", "TEXT"),
                ("artFKinstruments", "TEXT"),
                ("arpManual", "INTEGER"),
            ):
                if col not in cols:
                    conn.execute(
                        text(f'ALTER TABLE artistparticipations ADD COLUMN "{col}" {typ}')
                    )
        if "track_overrides" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE track_overrides (
                        "troPlayPath" TEXT NOT NULL PRIMARY KEY,
                        "troBandID" INTEGER,
                        "troTitle" TEXT,
                        "troLyricsLrc" TEXT,
                        "troLyricsPlain" TEXT,
                        "troYoutubeUrl" TEXT,
                        "troYoutubeVideos" TEXT,
                        "troUpdatedAt" TEXT
                    )
                    """
                )
            )
        if "track_overrides" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("track_overrides")}
            if "troYoutubeVideos" not in cols:
                conn.execute(
                    text('ALTER TABLE track_overrides ADD COLUMN "troYoutubeVideos" TEXT')
                )
        if "artists" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("artists")}
            for col, typ in (
                ("artPhotoUrl", "TEXT"),
                ("artPhotoSource", "TEXT"),
                ("artPhotoFetchedAt", "TEXT"),
                ("artPhotoManual", "INTEGER"),
                ("artFieldsManual", "TEXT"),
                ("artSource", "TEXT"),
                ("artExternalUrls", "TEXT"),
                ("artRelatedSimilarAt", "TEXT"),
                ("artRelatedParticipationsAt", "TEXT"),
            ):
                if col not in cols:
                    conn.execute(text(f'ALTER TABLE artists ADD COLUMN "{col}" {typ}'))
        if "playlists" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("playlists")}
            for col, typ in (
                ("plaCoverPath", "TEXT"),
                ("plaSpotifyId", "TEXT"),
                ("plaSource", "TEXT"),
                ("plaKind", "TEXT"),
            ):
                if col not in cols:
                    conn.execute(text(f'ALTER TABLE playlists ADD COLUMN "{col}" {typ}'))
            conn.execute(
                text(
                    """
                    UPDATE playlists
                    SET "plaKind" = 'snapshot'
                    WHERE "plaKind" IS NULL
                      AND "plaSource" IN ('spotify', 'file')
                    """
                )
            )
            conn.execute(
                text(
                    """
                    UPDATE playlists
                    SET "plaKind" = 'local'
                    WHERE "plaKind" IS NULL
                    """
                )
            )
        if "playlist_track_snapshots" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE playlist_track_snapshots (
                        "ptsEntryID" INTEGER NOT NULL PRIMARY KEY,
                        "ptsSpotifyUri" TEXT,
                        "ptsSnapshotTitle" TEXT,
                        "ptsSnapshotArtist" TEXT,
                        "ptsSnapshotAlbum" TEXT,
                        "ptsReleaseDate" TEXT,
                        "ptsDurationMs" INTEGER,
                        "ptsPopularity" INTEGER,
                        "ptsExplicit" INTEGER,
                        "ptsGenres" TEXT,
                        "ptsRecordLabel" TEXT,
                        "ptsDanceability" TEXT,
                        "ptsEnergy" TEXT,
                        "ptsTempo" TEXT,
                        "ptsValence" TEXT,
                        "ptsAcousticness" TEXT,
                        "ptsInstrumentalness" TEXT,
                        "ptsKey" INTEGER,
                        "ptsMode" INTEGER,
                        "ptsLoudness" TEXT,
                        "ptsSpeechiness" TEXT,
                        "ptsLiveness" TEXT,
                        "ptsTimeSignature" INTEGER
                    )
                    """
                )
            )
        if "playlistdata" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("playlistdata")}
            for col, typ in (
                ("pldAlbum", "TEXT"),
                ("pldYear", "TEXT"),
                ("pldSortOrder", "INTEGER"),
                ("pldUnavailable", "INTEGER"),
                ("pldModule", "TEXT"),
            ):
                if col not in cols:
                    conn.execute(text(f'ALTER TABLE playlistdata ADD COLUMN "{col}" {typ}'))
        if "spotify_profile_auth" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE spotify_profile_auth (
                        "spaUserID" INTEGER NOT NULL PRIMARY KEY,
                        "spaAccessToken" TEXT,
                        "spaRefreshToken" TEXT,
                        "spaExpiresAt" TEXT,
                        "spaUpdatedAt" TEXT
                    )
                    """
                )
            )
        if "spotify_oauth_state" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE spotify_oauth_state (
                        "sosState" TEXT NOT NULL PRIMARY KEY,
                        "sosUserID" INTEGER NOT NULL,
                        "sosExpiresAt" REAL NOT NULL,
                        "sosReturnPath" TEXT NOT NULL,
                        "sosFrontendOrigin" TEXT NOT NULL
                    )
                    """
                )
            )
        if "media_item_meta" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE media_item_meta (
                        "mimID" INTEGER NOT NULL PRIMARY KEY,
                        "mimBandID" INTEGER NOT NULL,
                        "mimKind" TEXT NOT NULL,
                        "mimItemID" TEXT NOT NULL,
                        "mimDescription" TEXT,
                        "mimDirector" TEXT,
                        "mimAuthor" TEXT,
                        "mimPublisher" TEXT,
                        "mimGenres" TEXT,
                        "mimContentCategory" TEXT,
                        "mimUpdatedAt" TEXT,
                        UNIQUE ("mimBandID", "mimKind", "mimItemID")
                    )
                    """
                )
            )
        else:
            mim_cols = {c["name"] for c in inspect(eng).get_columns("media_item_meta")}
            if "mimContentCategory" not in mim_cols:
                conn.execute(
                    text(
                        'ALTER TABLE media_item_meta ADD COLUMN "mimContentCategory" TEXT'
                    )
                )
            if "mimCountryIso" not in mim_cols:
                conn.execute(
                    text(
                        'ALTER TABLE media_item_meta ADD COLUMN "mimCountryIso" TEXT'
                    )
                )
            if "mimLanguages" not in mim_cols:
                conn.execute(
                    text(
                        'ALTER TABLE media_item_meta ADD COLUMN "mimLanguages" TEXT'
                    )
                )
        if "staff_roles" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE staff_roles (
                        "sroID" INTEGER NOT NULL PRIMARY KEY,
                        "sroName" TEXT NOT NULL UNIQUE,
                        "sroType" TEXT NOT NULL DEFAULT 'hybrid'
                    )
                    """
                )
            )
        if "release_staff_members" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE release_staff_members (
                        "rsmID" INTEGER NOT NULL PRIMARY KEY,
                        "rsmBandID" INTEGER NOT NULL,
                        "rsmReleaseID" TEXT NOT NULL,
                        "rsmMemberKey" TEXT NOT NULL,
                        "rsmName" TEXT NOT NULL,
                        "rsmPhotoUrl" TEXT,
                        "rsmRolesJson" TEXT,
                        "rsmSortOrder" INTEGER DEFAULT 0
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_release_staff_band_release" '
                    'ON release_staff_members ("rsmBandID", "rsmReleaseID")'
                )
            )
        if "series" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("series")}
            for col, typ in (
                ("serBio", "TEXT"),
                ("serBioManual", "INTEGER"),
                ("serBioSource", "TEXT"),
                ("serOriginPlace", "TEXT"),
                ("serCountryIso", "TEXT"),
                ("serWriters", "TEXT"),
                ("serPublishers", "TEXT"),
                ("serGenresJson", "TEXT"),
                ("serCastJson", "TEXT"),
                ("serLinksJson", "TEXT"),
                ("serStatus", "TEXT"),
                ("serType", "TEXT"),
                ("serIsAnimated", "INTEGER"),
                ("serPosterUrl", "TEXT"),
                ("serBackdropUrl", "TEXT"),
                ("serImagesJson", "TEXT"),
                ("serMetadataRefreshedAt", "TEXT"),
            ):
                if col not in cols:
                    conn.execute(text(f'ALTER TABLE series ADD COLUMN "{col}" {typ}'))

        # Start clean: drop legacy movie-only universe tables (replaced by shared universes)
        for legacy in ("movie_universe_members", "movie_universes"):
            if legacy in tables:
                conn.execute(text(f'DROP TABLE IF EXISTS "{legacy}"'))
        # Drop obsolete FK column on movie_works if present
        if "movie_works" in tables:
            mwk_cols = {c["name"] for c in inspect(eng).get_columns("movie_works")}
            if "mwk_universe_id" in mwk_cols:
                try:
                    conn.execute(text("ALTER TABLE movie_works DROP COLUMN mwk_universe_id"))
                except Exception:
                    pass

        # Universe art = media-relative paths stored on the universe row
        if "universes" in tables:
            uni_cols = {c["name"] for c in inspect(eng).get_columns("universes")}
            for col in (
                "uni_portrait_path",
                "uni_landscape_path",
                "uni_banner_path",
                "uni_logo_path",
            ):
                if col not in uni_cols:
                    conn.execute(text(f'ALTER TABLE universes ADD COLUMN "{col}" TEXT'))

        # Universe leaf members + franchise sync rules
        if "universe_members" in tables:
            ume_cols = {c["name"] for c in inspect(eng).get_columns("universe_members")}
            if "ume_leaf_id" not in ume_cols:
                conn.execute(
                    text(
                        'ALTER TABLE universe_members '
                        'ADD COLUMN "ume_leaf_id" VARCHAR(512) DEFAULT \'\''
                    )
                )
            # Drop legacy franchise-only unique index (replaced by leaf unique)
            conn.execute(text("DROP INDEX IF EXISTS uq_universe_member"))
            conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_universe_member_leaf "
                    "ON universe_members "
                    "(ume_universe_id, ume_module, ume_slug, ume_leaf_id)"
                )
            )
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_universe_members_leaf "
                    "ON universe_members (ume_module, ume_slug, ume_leaf_id)"
                )
            )

        if "universe_franchise_syncs" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE universe_franchise_syncs (
                        ufs_id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                        ufs_universe_id INTEGER NOT NULL,
                        ufs_module VARCHAR(32) NOT NULL,
                        ufs_franchise_slug VARCHAR(255) NOT NULL,
                        CONSTRAINT uq_universe_franchise_sync
                            UNIQUE (ufs_universe_id, ufs_module, ufs_franchise_slug)
                    )
                    """
                )
            )
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_universe_franchise_syncs_lookup "
                    "ON universe_franchise_syncs "
                    "(ufs_module, ufs_franchise_slug)"
                )
            )

        if "remote_media_seasons" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE remote_media_seasons (
                        "rmsID" INTEGER NOT NULL PRIMARY KEY,
                        "rmsModule" VARCHAR(16) NOT NULL,
                        "rmsFolderPath" VARCHAR(512) NOT NULL,
                        "rmsTitle" TEXT NOT NULL,
                        "rmsDateIso" VARCHAR(32),
                        "rmsIsSpecials" INTEGER DEFAULT 0,
                        "rmsSortOrder" INTEGER DEFAULT 0,
                        "rmsUpdatedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_remote_media_seasons_path" '
                    'ON remote_media_seasons ("rmsModule", "rmsFolderPath")'
                )
            )

        if "remote_media_episodes" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE remote_media_episodes (
                        "rmeID" INTEGER NOT NULL PRIMARY KEY,
                        "rmeModule" VARCHAR(16) NOT NULL,
                        "rmeFolderPath" VARCHAR(512) NOT NULL,
                        "rmeSeasonID" INTEGER NOT NULL,
                        "rmeNumber" INTEGER,
                        "rmeTitle" TEXT NOT NULL,
                        "rmeDateIso" VARCHAR(32),
                        "rmeUrl" TEXT NOT NULL,
                        "rmeSortOrder" INTEGER DEFAULT 0,
                        "rmeUpdatedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_remote_media_episodes_season" '
                    'ON remote_media_episodes ("rmeSeasonID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_remote_media_episodes_path" '
                    'ON remote_media_episodes ("rmeModule", "rmeFolderPath")'
                )
            )

        if "remote_media_links" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE remote_media_links (
                        "rmlID" INTEGER NOT NULL PRIMARY KEY,
                        "rmlModule" VARCHAR(16) NOT NULL,
                        "rmlFolderPath" VARCHAR(512) NOT NULL,
                        "rmlRole" VARCHAR(32) NOT NULL DEFAULT 'extra',
                        "rmlTitle" TEXT NOT NULL,
                        "rmlUrl" TEXT NOT NULL,
                        "rmlNumber" INTEGER,
                        "rmlDateIso" VARCHAR(32),
                        "rmlSortOrder" INTEGER DEFAULT 0,
                        "rmlUpdatedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_remote_media_links_path" '
                    'ON remote_media_links ("rmlModule", "rmlFolderPath")'
                )
            )

        if "tours" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE tours (
                        "turID" INTEGER NOT NULL PRIMARY KEY,
                        "turBandID" INTEGER NOT NULL,
                        "turFolderPath" VARCHAR(512) NOT NULL,
                        "turDateIso" VARCHAR(32),
                        "turTitle" TEXT NOT NULL,
                        "turIsSupport" INTEGER DEFAULT 0,
                        "turMainArtistName" TEXT,
                        "turOpenerLetter" VARCHAR(8),
                        "turPosterUrl" TEXT,
                        "turBannerUrl" TEXT,
                        "turLogoUrl" TEXT,
                        "turAlbumTitle" TEXT,
                        "turAlbumCoverUrl" TEXT,
                        "turSyncedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text('CREATE INDEX IF NOT EXISTS "ix_tours_band" ON tours ("turBandID")')
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tours_folder" ON tours ("turFolderPath")'
                )
            )

        if "tour_shows" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE tour_shows (
                        "tshID" INTEGER NOT NULL PRIMARY KEY,
                        "tshTourID" INTEGER NOT NULL,
                        "tshBandID" INTEGER NOT NULL,
                        "tshFolderPath" VARCHAR(512) NOT NULL,
                        "tshJoinKey" VARCHAR(512) NOT NULL,
                        "tshDateIso" VARCHAR(32),
                        "tshCountry" TEXT,
                        "tshCity" TEXT,
                        "tshVenue" TEXT,
                        "tshPosterUrl" TEXT,
                        "tshBannerUrl" TEXT,
                        "tshPromoter" TEXT,
                        "tshTicketer" TEXT,
                        "tshSetlistfmId" VARCHAR(64),
                        "tshHasPromo" INTEGER DEFAULT 0,
                        "tshHasGallery" INTEGER DEFAULT 0,
                        "tshHasSouvenirs" INTEGER DEFAULT 0,
                        "tshHasRecording" INTEGER DEFAULT 0,
                        "tshSyncedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_shows_tour" ON tour_shows ("tshTourID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_shows_band" ON tour_shows ("tshBandID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_shows_folder" ON tour_shows ("tshFolderPath")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_shows_join" ON tour_shows ("tshJoinKey")'
                )
            )

        if "tour_show_bills" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE tour_show_bills (
                        "tsbID" INTEGER NOT NULL PRIMARY KEY,
                        "tsbShowID" INTEGER NOT NULL,
                        "tsbBandID" INTEGER,
                        "tsbArtistName" TEXT NOT NULL,
                        "tsbRole" VARCHAR(16) NOT NULL DEFAULT 'main',
                        "tsbOpenerOrder" VARCHAR(8),
                        "tsbSyncedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_show_bills_show" '
                    'ON tour_show_bills ("tsbShowID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_show_bills_band" '
                    'ON tour_show_bills ("tsbBandID")'
                )
            )

        if "tour_show_setlists" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE tour_show_setlists (
                        "tssID" INTEGER NOT NULL PRIMARY KEY,
                        "tssShowID" INTEGER NOT NULL UNIQUE,
                        "tssSetlistfmId" VARCHAR(64),
                        "tssTracksJson" TEXT,
                        "tssFetchedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_tour_show_setlists_show" '
                    'ON tour_show_setlists ("tssShowID")'
                )
            )

        if "merch_categories" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE merch_categories (
                        "mrcID" INTEGER NOT NULL PRIMARY KEY,
                        "mrcPrefix" VARCHAR(64) NOT NULL UNIQUE,
                        "mrcLabel" TEXT NOT NULL,
                        "mrcOrientation" VARCHAR(16) DEFAULT 'square',
                        "mrcSort" INTEGER DEFAULT 0,
                        "mrcCreatedAt" TEXT
                    )
                    """
                )
            )
        else:
            cols = {c["name"] for c in inspect(eng).get_columns("merch_categories")}
            if "mrcOrientation" not in cols:
                conn.execute(
                    text(
                        'ALTER TABLE merch_categories '
                        'ADD COLUMN "mrcOrientation" VARCHAR(16) DEFAULT \'square\''
                    )
                )

        if "hobby_collections" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE hobby_collections (
                        "hbcID" INTEGER NOT NULL PRIMARY KEY,
                        "hbcUserID" INTEGER NOT NULL,
                        "hbcName" TEXT NOT NULL,
                        "hbcPreset" VARCHAR(32) NOT NULL DEFAULT 'generic',
                        "hbcIconPath" TEXT,
                        "hbcPrivate" INTEGER NOT NULL DEFAULT 0,
                        "hbcFieldsJson" TEXT,
                        "hbcCustomFieldsJson" TEXT,
                        "hbcLimited" INTEGER NOT NULL DEFAULT 0,
                        "hbcCollectionTotal" INTEGER,
                        "hbcMetaJson" TEXT,
                        "hbcCreatedAt" TEXT,
                        "hbcUpdatedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_hobby_collections_user" '
                    'ON hobby_collections ("hbcUserID")'
                )
            )
        else:
            hbc_cols = {
                c["name"] for c in inspect(eng).get_columns("hobby_collections")
            }
            if "hbcPrivate" not in hbc_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_collections '
                        'ADD COLUMN "hbcPrivate" INTEGER NOT NULL DEFAULT 0'
                    )
                )
            if "hbcFieldsJson" not in hbc_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_collections '
                        'ADD COLUMN "hbcFieldsJson" TEXT'
                    )
                )
            if "hbcCustomFieldsJson" not in hbc_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_collections '
                        'ADD COLUMN "hbcCustomFieldsJson" TEXT'
                    )
                )
            if "hbcCollectionTotal" not in hbc_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_collections '
                        'ADD COLUMN "hbcCollectionTotal" INTEGER'
                    )
                )
            if "hbcLimited" not in hbc_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_collections '
                        'ADD COLUMN "hbcLimited" INTEGER NOT NULL DEFAULT 0'
                    )
                )
            if "hbcMetaJson" not in hbc_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_collections '
                        'ADD COLUMN "hbcMetaJson" TEXT'
                    )
                )

        if "hobby_items" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE hobby_items (
                        "hbiID" INTEGER NOT NULL PRIMARY KEY,
                        "hbiCollectionID" INTEGER NOT NULL,
                        "hbiUserID" INTEGER NOT NULL,
                        "hbiTitle" TEXT,
                        "hbiBrand" TEXT,
                        "hbiTheme" TEXT,
                        "hbiType" TEXT,
                        "hbiCategory" TEXT,
                        "hbiSize" TEXT,
                        "hbiStyle" TEXT,
                        "hbiQuantity" INTEGER DEFAULT 1,
                        "hbiTotalSlots" INTEGER,
                        "hbiYear" INTEGER,
                        "hbiBoxSize" TEXT,
                        "hbiMissingJson" TEXT,
                        "hbiDuplicatesJson" TEXT,
                        "hbiImagePath" TEXT,
                        "hbiImageUrl" TEXT,
                        "hbiShopUrl" TEXT,
                        "hbiTutorialUrl" TEXT,
                        "hbiNotes" TEXT,
                        "hbiExtraJson" TEXT,
                        "hbiPrivate" INTEGER NOT NULL DEFAULT 0,
                        "hbiCreatedAt" TEXT,
                        "hbiUpdatedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_hobby_items_collection" '
                    'ON hobby_items ("hbiCollectionID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_hobby_items_user" '
                    'ON hobby_items ("hbiUserID")'
                )
            )
        else:
            hbi_cols = {
                c["name"] for c in inspect(eng).get_columns("hobby_items")
            }
            if "hbiYear" not in hbi_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_items '
                        'ADD COLUMN "hbiYear" INTEGER'
                    )
                )
            if "hbiExtraJson" not in hbi_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_items '
                        'ADD COLUMN "hbiExtraJson" TEXT'
                    )
                )
            if "hbiPrivate" not in hbi_cols:
                conn.execute(
                    text(
                        'ALTER TABLE hobby_items '
                        'ADD COLUMN "hbiPrivate" INTEGER NOT NULL DEFAULT 0'
                    )
                )

        if "hobby_field_options" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE hobby_field_options (
                        "hfoID" INTEGER NOT NULL PRIMARY KEY,
                        "hfoUserID" INTEGER NOT NULL,
                        "hfoCollectionID" INTEGER,
                        "hfoField" VARCHAR(32) NOT NULL,
                        "hfoValue" TEXT NOT NULL,
                        "hfoCreatedAt" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_hobby_field_options_user" '
                    'ON hobby_field_options ("hfoUserID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_hobby_field_options_collection" '
                    'ON hobby_field_options ("hfoCollectionID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_hobby_field_options_field" '
                    'ON hobby_field_options ("hfoField")'
                )
            )

        if "series_episode_tags" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE series_episode_tags (
                        "setID" INTEGER NOT NULL PRIMARY KEY,
                        "setLeafPath" TEXT NOT NULL,
                        "setEpisodeID" TEXT NOT NULL,
                        "setTagsJson" TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_series_episode_tags_leaf" '
                    'ON series_episode_tags ("setLeafPath")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_series_episode_tags_episode" '
                    'ON series_episode_tags ("setEpisodeID")'
                )
            )
            conn.execute(
                text(
                    'CREATE UNIQUE INDEX IF NOT EXISTS '
                    '"ux_series_episode_tags_leaf_episode" '
                    'ON series_episode_tags ("setLeafPath", "setEpisodeID")'
                )
            )

        if "listening_day_plays" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE listening_day_plays (
                        "ldpID" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                        "ldpUserID" INTEGER NOT NULL,
                        "ldpDate" TEXT NOT NULL,
                        "ldpPath" TEXT NOT NULL,
                        "ldpArtistID" INTEGER,
                        "ldpTitle" TEXT,
                        "ldpRelease" TEXT,
                        "ldpCount" INTEGER NOT NULL DEFAULT 1
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_listening_day_plays_user" '
                    'ON listening_day_plays ("ldpUserID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_listening_day_plays_date" '
                    'ON listening_day_plays ("ldpDate")'
                )
            )
            conn.execute(
                text(
                    'CREATE UNIQUE INDEX IF NOT EXISTS '
                    '"ux_listening_day_plays_user_date_path" '
                    'ON listening_day_plays ("ldpUserID", "ldpDate", "ldpPath")'
                )
            )

        if "module_activity_days" not in tables:
            conn.execute(
                text(
                    """
                    CREATE TABLE module_activity_days (
                        "madID" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                        "madUserID" INTEGER NOT NULL,
                        "madDate" TEXT NOT NULL,
                        "madModule" TEXT NOT NULL,
                        "madEntityKind" TEXT NOT NULL,
                        "madEntityID" TEXT NOT NULL,
                        "madPath" TEXT,
                        "madTitle" TEXT,
                        "madFranchiseID" TEXT,
                        "madFranchiseTitle" TEXT,
                        "madCoverUrl" TEXT,
                        "madGroupID" TEXT,
                        "madGroupTitle" TEXT,
                        "madVibeKey" TEXT,
                        "madVibeLabel" TEXT,
                        "madCount" INTEGER NOT NULL DEFAULT 1
                    )
                    """
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_module_activity_days_user" '
                    'ON module_activity_days ("madUserID")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_module_activity_days_date" '
                    'ON module_activity_days ("madDate")'
                )
            )
            conn.execute(
                text(
                    'CREATE INDEX IF NOT EXISTS "ix_module_activity_days_module" '
                    'ON module_activity_days ("madModule")'
                )
            )
            conn.execute(
                text(
                    'CREATE UNIQUE INDEX IF NOT EXISTS '
                    '"ux_module_activity_days_user_date_mod_kind_id" '
                    'ON module_activity_days ('
                    '"madUserID", "madDate", "madModule", '
                    '"madEntityKind", "madEntityID")'
                )
            )

        if "subgenres" in tables:
            # Hentai belongs under Anime (not Adult); still NSFW via adult_content.py.
            conn.execute(
                text(
                    'UPDATE subgenres SET "sgnGenreID" = 300005 '
                    'WHERE "sgnID" = 3000047 AND "sgnGenreID" = 300003'
                )
            )

        if "leaf_ownership" in tables:
            cols = {c["name"] for c in inspect(eng).get_columns("leaf_ownership")}
            for col, typ in (
                ("lfoTitle", "TEXT"),
                ("lfoFranchise", "TEXT"),
                ("lfoYear", "TEXT"),
                ("lfoEdition", "TEXT"),
                ("lfoFormat", "TEXT"),
                ("lfoGenresJson", "TEXT"),
                ("lfoAutographsJson", "TEXT"),
                ("lfoNotes", "TEXT"),
            ):
                if col not in cols:
                    conn.execute(
                        text(
                            f'ALTER TABLE leaf_ownership ADD COLUMN "{col}" {typ}'
                        )
                    )
