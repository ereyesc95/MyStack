export type ContentType = {
  id: number;
  name: string | null;
  sort_id?: string | null;
};

export type MenuItem = {
  id: number;
  name: string | null;
  content_type: string | null;
  order: number | null;
};

export type FilterDef = {
  id: number;
  name: string | null;
  data_type: string | null;
  content_type_id: number | null;
  menu_item_id: number | null;
  parent_table: string | null;
  parent_field: string | null;
  order: number | null;
};

export type ModuleNav = {
  content_type: ContentType;
  menu_items: MenuItem[];
  filters: FilterDef[];
};

export type Band = {
  id: number;
  name: string | null;
  code?: string | null;
  origin_place?: string | null;
  starting_dates?: string | null;
  genres?: string | null;
  bio_excerpt?: string | null;
};

export type ArtistCard = {
  id: number;
  code?: string | null;
  name: string | null;
  photo_url: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  square_url?: string | null;
  badge_url?: string | null;
  logo_url: string | null;
  logo_collapsed_url?: string | null;
  icon_url: string | null;
  era_year: number | null;
  show_name_on_hover: boolean;
  starting_dates?: string | null;
  play_count?: number | null;
};

export type ArtistFilterMode =
  | "name"
  | "group"
  | "members"
  | "continent"
  | "country"
  | "start"
  | "end"
  | "genre"
  | "gender"
  | "label"
  | "producer"
  | "most_played";

/** Album catalog filter modes (Artists/Albums scope). */
export type AlbumFilterMode =
  | "name"
  | "artists"
  | "continent"
  | "country"
  | "start"
  | "genre"
  | "label"
  | "producer"
  | "most_played";

export type MusicCatalogScope = "artists" | "albums" | "singles";

export type AlbumCard = {
  id: string;
  navigate_release_id: string;
  navigate_band_id: number;
  title: string;
  artist_id: number;
  artist_name: string | null;
  cover_url: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  logo_collapsed_url?: string | null;
  date_iso: string | null;
  display_date?: string | null;
  category: string;
  folder_path?: string | null;
  play_count?: number | null;
};

export type FilterOptions = {
  subgenre_groups: {
    genre: string;
    items: { id: number; name: string | null; genre_id: number | null }[];
  }[];
  all_subgenre_groups?: {
    genre: string;
    items: { id: number; name: string | null; genre_id: number | null }[];
  }[];
  country_groups: {
    continent: string;
    items: {
      id: number;
      name: string | null;
      iso: string | null;
      continent_id: number | null;
    }[];
  }[];
  all_country_groups?: {
    continent: string;
    items: {
      id: number;
      name: string | null;
      iso: string | null;
      continent_id: number | null;
    }[];
  }[];
  /** Release decades (album "release date" filter). */
  decades: number[];
  /** Decades in which artists started (artist "start date" filter). */
  start_decades?: number[];
  /** Decades in which artists ended (artist "end date" filter). */
  end_decades?: number[];
  continents: { id: number; name: string | null }[];
  /** Letters that have at least one artist/band on disk. */
  letters?: string[];
  labels: string[];
  producers: { id: string; name: string }[];
};

export type MbArtistMatch = {
  mbid: string;
  name: string;
  sort_name?: string;
  type?: string;
  country?: string;
  disambiguation?: string;
};

export type DashboardTrack = {
  id: number;
  title: string | null;
  title_full?: string | null;
  artist_id: number | null;
  artist_name: string | null;
  artist_name_full?: string | null;
  play_count: number;
  path: string | null;
  release: string | null;
  cover_url?: string | null;
  banner_url?: string | null;
  landscape_url?: string | null;
  logo_url?: string | null;
  logo_collapsed_url?: string | null;
  icon_url?: string | null;
  navigate_band_id?: number | null;
  navigate_release_id?: string | null;
};

export type DashboardRelease = {
  id: string;
  title: string;
  artist_id: number | null;
  artist_name: string | null;
  play_count: number;
  cover_url?: string | null;
  banner_url?: string | null;
  landscape_url?: string | null;
  logo_url?: string | null;
  logo_collapsed_url?: string | null;
  icon_url?: string | null;
  artist_logo_url?: string | null;
  artist_logo_collapsed_url?: string | null;
  artist_icon_url?: string | null;
  folder_path?: string | null;
};

export type MusicDashPreview = {
  media_kind: "video" | "audio" | null;
  media_url: string | null;
  title?: string | null;
  artwork_url?: string | null;
  path?: string | null;
  artist_name?: string | null;
  artist_logo_url?: string | null;
  artist_logo_collapsed_url?: string | null;
  artist_icon_url?: string | null;
  /** Series/game/film leaf title under franchise/universe/vibes previews. */
  series_title?: string | null;
  parent_title?: string | null;
};

export type MusicDashboard = {
  top_tracks: DashboardTrack[];
  top_artists: ArtistCard[];
  top_releases: DashboardRelease[];
  top_genres: {
    id: number | string;
    name: string;
    play_count: number;
    image_url?: string | null;
    logo_url?: string | null;
    parent_genre?: string | null;
  }[];
  top_countries: {
    id?: number;
    name: string;
    play_count: number;
    iso: string;
    banner_url?: string | null;
    landscape_url?: string | null;
    cover_url?: string | null;
  }[];
};

export const EMPTY_DASHBOARD: MusicDashboard = {
  top_tracks: [],
  top_artists: [],
  top_releases: [],
  top_genres: [],
  top_countries: [],
};

export type ListeningStreaks = {
  current_streak: number;
  longest_streak: number;
  last_play_date: string | null;
  active_days_30: number;
  active_days_year: number;
  plays_year: number;
  year: number;
};

export type ListeningWrapped = {
  year: number;
  total_plays: number;
  active_days: number;
  current_streak: number;
  longest_streak: number;
  top_tracks: DashboardTrack[];
  top_artists: ArtistCard[];
  top_releases: DashboardRelease[];
  top_genres: MusicDashboard["top_genres"];
  top_countries: MusicDashboard["top_countries"];
  empty: boolean;
};

/** Non-music module year Wrapped (series/movies/books/games/files/hobbies/photos). */
export type ModuleWrappedKind =
  | "series"
  | "movies"
  | "books"
  | "games"
  | "files"
  | "hobbies"
  | "photos";

export type ModuleWrappedItem = {
  id: string;
  title: string;
  name?: string;
  play_count: number;
  cover_url?: string | null;
  photo_url?: string | null;
  image_url?: string | null;
  subtitle?: string | null;
  franchise_id?: string | null;
  entity_kind?: string | null;
  path?: string | null;
  group_id?: string | null;
  leaf_id?: string | null;
  vibe_key?: string | null;
  /** Per-row override (e.g. photos views vs video plays). */
  count_label?: string | null;
};

export type ModuleWrappedTrack = {
  id: number | string;
  title: string;
  title_full?: string | null;
  artist_name?: string | null;
  artist_id?: number | null;
  play_count: number;
  path?: string | null;
  release?: string | null;
  cover_url?: string | null;
  navigate_band_id?: number | null;
  navigate_release_id?: string | null;
  /** Franchise / leaf that embeds this soundtrack release. */
  source_title?: string | null;
};

export type ModuleWrapped = {
  year: number;
  module: ModuleWrappedKind | string;
  empty: boolean;
  total_plays: number;
  active_days: number;
  current_streak: number;
  longest_streak: number;
  eyebrow: string;
  count_label: string;
  empty_hint: string;
  items_tab: string;
  groups_tab: string;
  franchises_tab?: string | null;
  videos_tab?: string | null;
  tracks_tab?: string;
  platforms_tab?: string | null;
  vibes_tab: string;
  items_rank: string;
  groups_rank: string;
  franchises_rank?: string | null;
  videos_rank?: string | null;
  browse_label: string;
  top_items: ModuleWrappedItem[];
  top_groups: ModuleWrappedItem[];
  top_franchises?: ModuleWrappedItem[];
  top_videos?: ModuleWrappedItem[];
  top_tracks?: ModuleWrappedTrack[];
  top_platforms?: ModuleWrappedItem[];
  top_vibes: ModuleWrappedItem[];
  hide_item_covers?: boolean;
  browse_top: {
    id: string;
    title: string;
    franchise_id?: string | null;
    group_id?: string | null;
    label: string;
  } | null;
};

export type UserPlaylist = {
  id: number;
  name: string | null;
  type_id: number;
  description: string | null;
  cover_url: string | null;
  track_count: number;
  source?: string | null;
  spotify_id?: string | null;
  kind?: "local" | "snapshot" | string | null;
};

export type PlaylistSnapshotMeta = {
  spotify_uri?: string | null;
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  release_date?: string | null;
  duration_ms?: number | null;
  popularity?: number | null;
  explicit?: boolean | null;
  genres?: string | null;
  record_label?: string | null;
  danceability?: number | null;
  energy?: number | null;
  tempo?: number | null;
  valence?: number | null;
  acousticness?: number | null;
  instrumentalness?: number | null;
  key?: number | null;
  mode?: number | null;
  loudness?: number | null;
  speechiness?: number | null;
  liveness?: number | null;
  time_signature?: number | null;
};

export type PlaylistTrack = {
  id: number;
  title: string;
  artist: string;
  release: string;
  path: string;
};

export type CardOrientation =
  | "landscape"
  | "portrait"
  | "banner"
  | "round"
  | "icons"
  | "badge"
  | "list";

/** Cover / banner / text list for Audio / Video / Library release cards on artist pages. */
export type ReleaseCardLayout = "cover" | "banner" | "list";

export type MusicTab =
  | "home"
  | "artists"
  | "collection"
  | "events"
  | "playlists"
  | "merch";

/** Events tab card layouts (Portrait default). Cover = square Playlist art. */
export type EventsCardLayout =
  | "portrait"
  | "landscape"
  | "banner"
  | "cover"
  | "logos"
  | "list";

export type EventCard = {
  id: number;
  slug: string;
  date_iso: string | null;
  year?: number | null;
  country: string | null;
  city: string | null;
  venue: string | null;
  poster_url: string | null;
  banner_url: string | null;
  thumbnail_url?: string | null;
  playlist_url?: string | null;
  tour_logo_url?: string | null;
  era_icon_url?: string | null;
  era_logo_url?: string | null;
  band_id: number;
  band_name: string | null;
  tour_id: number;
  tour_title: string;
  tour_slug: string;
  is_support: boolean;
  main_artist_name: string | null;
  /** Act on the card (folder owner) — openers use the opener name, not the headliner. */
  hover_artist_name?: string | null;
  promoter: string | null;
  ticketer: string | null;
  promoter_logo_url?: string | null;
  ticketer_logo_url?: string | null;
  subgenre_names?: string[];
  genre_names?: string[];
};

export type CollectionLeaf = {
  id?: number;
  row_kind?: "leaf" | "child" | "group";
  group_key?: string;
  artist: string;
  title: string;
  edition?: string;
  release_type?: string | null;
  original_date?: string | null;
  original_date_display?: string | null;
  edition_date?: string | null;
  edition_date_display?: string | null;
  display_date?: string | null;
  display_date_display?: string | null;
  year?: string | null;
  media_type?: string | null;
  version?: string | null;
  genres?: string[];
  country?: string | null;
  country_iso?: string | null;
  animation?: string[];
  canvas?: string[];
  visualizer?: string[];
  autographs?: string[];
  pending?: string[];
  has_pending?: boolean;
  folder_path?: string | null;
  release_folder_path?: string | null;
  band_id?: number | null;
  release_id?: string | null;
  local?: boolean;
  orphan?: boolean;
  notes?: string | null;
  cover_url?: string | null;
  logo_url?: string | null;
  cover_banner_url?: string | null;
  photo_square_url?: string | null;
  spotify_card_url?: string | null;
  spotify_code_url?: string | null;
  animation_url?: string | null;
  canvas_url?: string | null;
  visualizer_url?: string | null;
  disc_url?: string | null;
  disc_b_url?: string | null;
  spotify_icon_active?: boolean;
  version_count?: number;
  is_group_head?: boolean;
  group_span?: number;
  group_title?: string;
  group_artist?: string;
  group_release_type?: string | null;
  group_genres?: string[];
  group_country_iso?: string | null;
  group_versions?: CollectionLeaf[];
  versions?: CollectionLeaf[];
  photocards?: { label: string; url?: string | null }[] | null;
  photocard_pairs?: {
    id: string;
    label: string;
    front_url?: string | null;
    back_url?: string | null;
  }[] | null;
  autograph_images?: { label: string; url?: string | null }[] | null;
  artwork?: Record<
    string,
    {
      label: string;
      missing?: boolean;
      url?: string | null;
      source?: string | null;
      canonical?: string | null;
    }[]
  > | null;
  missing_mandatory?: string[];
};

export type CollectionPreview = {
  title: string;
  original_release_date?: string | null;
  original_release_date_display?: string | null;
  edition: string;
  release_date?: string | null;
  release_date_display?: string | null;
  artist?: string | null;
  band_id?: number | null;
  country?: string | null;
  country_iso?: string | null;
  release_type?: string | null;
  genres?: string[];
  media_type?: string | null;
  version?: string | null;
  animation?: string[];
  canvas?: string[];
  autographs?: string[];
  artwork?: Record<
    string,
    {
      label: string;
      missing?: boolean;
      url?: string | null;
      source?: string | null;
      canonical?: string | null;
    }[]
  >;
  missing_mandatory?: string[];
  urls?: Record<string, string | null>;
  folder_path?: string | null;
  release_folder_path?: string | null;
  release_id?: string | null;
  in_collection?: boolean;
  collection_id?: number | null;
};

export type ArtistSection =
  | "overview"
  | "audio"
  | "video"
  | "series"
  | "library"
  | "tours"
  | "gallery"
  | "quiz";
export type ArtistOverviewTab = "about" | "lineup" | "links" | "related" | "artists";
export type TourShowTab =
  | "overview"
  | "promo"
  | "setlist"
  | "gallery"
  | "souvenirs";

export type TourCard = {
  id: number;
  slug: string;
  title: string;
  date_iso: string | null;
  is_support: boolean;
  main_artist_name: string | null;
  opener_letter: string | null;
  poster_url: string | null;
  banner_url: string | null;
  logo_url: string | null;
  album_title: string | null;
  album_cover_url: string | null;
  show_count: number;
  folder_path: string;
};

export type TourShowBill = {
  artist_name: string;
  role: string;
  opener_order: string | null;
  band_id: number | null;
};

export type TourShowCard = {
  id: number;
  slug: string;
  date_iso: string | null;
  country: string | null;
  country_iso?: string | null;
  city: string | null;
  venue: string | null;
  join_key: string;
  poster_url: string | null;
  banner_url: string | null;
  promoter: string | null;
  ticketer: string | null;
  promoter_logo_url?: string | null;
  ticketer_logo_url?: string | null;
  venue_logo_url?: string | null;
  setlistfm_id: string | null;
  has_promo: boolean;
  has_gallery: boolean;
  has_souvenirs: boolean;
  has_recording: boolean;
  folder_path: string;
  bill?: TourShowBill[];
};

export type TourDetail = {
  id: number;
  slug: string;
  title: string;
  date_iso: string | null;
  is_support: boolean;
  main_artist_name: string | null;
  opener_letter: string | null;
  poster_url: string | null;
  banner_url: string | null;
  logo_url: string | null;
  album_title: string | null;
  album_cover_url: string | null;
  folder_path: string;
  shows: TourShowCard[];
  prev_tour: { id: number; slug: string; title: string } | null;
  next_tour: { id: number; slug: string; title: string } | null;
};

export type TourShowMediaItem = {
  id: string;
  label: string;
  kind: "image" | "video" | "file";
  url: string;
  back_url: string | null;
  has_back: boolean;
};

export type TourShowSetlistPayload = {
  setlistfm_id?: string | null;
  fetched_at?: string | null;
  tracks?: unknown[];
  groups?: unknown[];
  meta?: Record<string, unknown> | null;
  empty?: boolean;
};

export type TourShowRecordingLink = {
  label: string;
  url: string;
  kind: "full" | "recap" | string;
};

export type TourShowOverview = {
  tickets: TourShowMediaItem[];
  setlist_files: TourShowMediaItem[];
  playlist_code?: TourShowMediaItem | null;
  qr_code?: TourShowMediaItem | null;
  /** Tour [Artwork]/Photo.* — square crop left of album */
  photo_url?: string | null;
  recording_url: string | null;
  recordings?: TourShowRecordingLink[];
  lineup: LineupMember[];
  album: {
    title: string;
    cover_url: string | null;
    logo_url?: string | null;
    release_date?: string | null;
    label?: string | null;
    folder_path: string | null;
    release_id: string | null;
  } | null;
};

export type TourShowDetail = {
  tour: Omit<TourDetail, "shows" | "folder_path" | "opener_letter"> & {
    opener_letter?: string | null;
    album_release_id?: string | null;
    /** All [Artwork] Poster.* / Poster - * images for top/bottom hero scope */
    poster_urls?: string[];
    /** [Artwork] Photo.* — square crop beside album on overview */
    photo_url?: string | null;
  };
  show: TourShowCard;
  shows: TourShowCard[];
  prev_show: TourShowCard | null;
  next_show: TourShowCard | null;
  promo: TourShowMediaItem[];
  gallery: TourShowMediaItem[];
  souvenirs: TourShowMediaItem[];
  overview?: TourShowOverview;
  setlist: TourShowSetlistPayload | null;
};

export type LinkCategory =
  | "social"
  | "streaming"
  | "shopping"
  | "downloads"
  | "databases"
  | "lyrics";

export type LinkItem = {
  id: number;
  label: string;
  url: string;
  category: LinkCategory;
  logo_key: string | null;
  logo_url: string;
  show_label: boolean;
  famous: boolean;
  sort_tier: number;
  source: string | null;
  manual: boolean;
};

export type LinkCategoryTab = {
  id: LinkCategory;
  label: string;
  count: number;
};

export type EntityLinksPayload = {
  entity_type: "band" | "artist";
  entity_id: number;
  groups: Partial<Record<LinkCategory, LinkItem[]>>;
  categories: LinkCategoryTab[];
};

export type RelatedTab =
  | "similar"
  | "participations"
  | "movies"
  | "series"
  | "books"
  | "games";

export type SubjectMediaLink = {
  id: number;
  band_id: number;
  module: string;
  path: string;
  reason?: string | null;
  created_at?: string | null;
};

export type RelatedCardItem = {
  id: number;
  name: string;
  code: string | null;
  local_band_id: number | null;
  in_library: boolean;
  photo_url: string | null;
  logo_url: string | null;
  icon_url: string | null;
  era_year: number | null;
  show_name_on_hover: boolean;
  external_urls: Record<string, string>;
  via_members?: string[];
  manual: boolean;
  source: string | null;
};

export type EntityRelatedPayload = {
  entity_type: "band" | "artist";
  entity_id: number;
  similar: RelatedCardItem[];
  participations: RelatedCardItem[];
  similar_count: number;
  participations_count: number;
  similar_fetched_at: string | null;
  participations_fetched_at: string | null;
  needs_similar_fetch: boolean;
  needs_participations_fetch: boolean;
};

export type LinkCatalogEntry = {
  key: string;
  name: string;
  category: LinkCategory;
};

export type BandOverview = {
  id: number;
  name: string;
  code: string | null;
  bio: string | null;
  bio_manual: boolean;
  bio_source: string | null;
  city: string | null;
  country: { id: number; name: string | null; iso: string | null } | null;
  aliases: string[];
  activity_periods: { start: string | null; end: string | null; label: string }[];
  subgenres: { id: number; name: string }[];
  labels: string[];
  label_logos?: Record<string, string | null>;
  eras: {
    id?: string;
    year: number;
    orientation?: string;
    slide_url?: string | null;
    portrait_url: string | null;
    landscape_url: string | null;
    banner_url?: string | null;
    icon_url: string | null;
    logo_url: string | null;
  }[];
  branding?: {
    kind: "icon" | "logo";
    start: number;
    end: number;
    url: string;
  }[];
  top_tracks: {
    title: string;
    release_date: string | null;
    cover_url: string | null;
    play_path: string | null;
    album_folder: string | null;
    navigate_band_id?: number;
    navigate_release_id?: string;
  }[];
  links: EntityLinksPayload;
  lineup: {
    all: LineupMember[];
    current: LineupMember[];
    founding: LineupMember[];
    former: LineupMember[];
    touring?: LineupMember[];
    lineup_imported_at: string | null;
    importing: boolean;
  };
  show_lineup: boolean;
  is_solo: boolean;
  solo_performer: LineupMember | null;
  related: EntityRelatedPayload;
  /** Cross-module franchise + subject-link counts for Related MEDIA subtabs. */
  related_media?: {
    movies: number;
    series: number;
    books: number;
    games: number;
  };
  media: MediaFlags;
  metadata_refreshed_at: string | null;
  library_scanned_at: string | null;
  has_local_folder?: boolean;
  needs_lineup_import?: boolean;
  cached?: boolean;
  is_various_artists?: boolean;
  various_artists_hub?: VariousArtistsHub | null;
};

export type VariousArtistsHub = {
  stats: {
    compilation_count: number;
    track_count: number;
    artist_count: number;
  };
  cover_urls: string[];
  featured_compilations: (AudioReleaseCard & {
    themes?: { id: number | null; name: string }[];
  })[];
  featured_tracks: {
    title: string;
    artist_name: string;
    source_band_id: number | null;
    source_in_library?: boolean;
    play_path: string;
    cover_url: string | null;
    release_date: string | null;
    album_title: string;
    navigate_band_id: number;
    navigate_release_id: string | null;
  }[];
  contributing_artists: {
    band_id: number | null;
    name: string;
    code?: string | null;
    in_library?: boolean;
    external_urls?: Record<string, string>;
    photo_url: string | null;
    icon_url: string | null;
    logo_url: string | null;
    era_year?: number | null;
    show_name_on_hover?: boolean;
    track_count: number;
    compilation_count: number;
    compilation_titles: string[];
  }[];
  themes: {
    id: number | null;
    name: string;
    compilation_count: number;
  }[];
  timeline: {
    year: number;
    compilation_count: number;
    release_ids: string[];
  }[];
};

export type LineupMember = {
  id: number;
  participation_id?: number;
  name: string;
  photo_url: string | null;
  signature_url?: string | null;
  start: string | null;
  end: string | null;
  years?: string | null;
  roles?: string[];
  is_deceased?: boolean;
  is_active?: boolean;
  is_founding?: boolean;
  is_former?: boolean;
  is_touring?: boolean;
  is_official?: boolean;
};

export type ArtistParticipationRef = {
  participation_id: number | null;
  band_id: number | null;
  band_db_id?: number;
  name: string;
  mbid: string | null;
  in_library: boolean;
  start: string | null;
  end: string | null;
  roles?: string[];
  is_official?: boolean;
  is_founding?: boolean;
  is_touring?: boolean;
  is_former?: boolean;
  participation_types: string | null;
  urls: Record<string, string>;
};

export type BandMembership = {
  participation_id: number;
  start: string | null;
  end: string | null;
  roles: string[];
  is_official: boolean;
  is_founding: boolean;
  is_touring?: boolean;
  is_former: boolean;
};

export type ArtistDetails = {
  id: number;
  mbid: string | null;
  name: string;
  birth_name: string | null;
  aliases: string[];
  origin: {
    city: string | null;
    country: { id: number; name: string | null; iso: string | null } | null;
  };
  birth_date: string | null;
  death_date: string | null;
  age_text: string | null;
  is_deceased: boolean;
  photo_url: string | null;
  signature_url?: string | null;
  urls: Record<string, string>;
  participations: ArtistParticipationRef[];
  band_membership: BandMembership | null;
  band_memberships?: BandMembership[];
  source: string | null;
};

export type MediaFlags = {
  has_audio: boolean;
  has_video: boolean;
  /** Series franchise folder content for this artist (Music ↔ Series). */
  has_series?: boolean;
  has_library: boolean;
  /** Concert tours under Music/{Letter}/{Artist}/Tours/. */
  has_tours?: boolean;
  has_gallery: boolean;
  /** Exclusive gallery folder exists (content gated behind mystacknsfw). */
  has_exclusive_gallery?: boolean;
  has_playlists?: boolean;
  audio_categories: string[];
};

export type ArtistPlaylistCard = {
  slug: string;
  name: string;
  track_count?: number | null;
  cover_url: string | null;
  show_count?: number;
  years?: string[];
};

export type PlaylistIndexPayload = {
  playlists: ArtistPlaylistCard[];
  scanned_at: string | null;
  cached: boolean;
};

export type TrackYoutubeVideo = {
  url: string;
  label: string;
  primary?: boolean;
  director?: string | null;
  release_date?: string | null;
  /** @deprecated use release_date */
  release_year?: string | number | null;
  local_path?: string | null;
};

export type ArtistPlaylistTrack = {
  entry_id?: number;
  title: string;
  release_date: string | null;
  cover_url: string | null;
  play_path: string | null;
  /** `{year} Wrapped` module bucket (music/series/movies/books/games). */
  module?: string | null;
  /** Singles playlist: resolve cover/disc/bg from this path while play_path may be the album cut. */
  art_play_path?: string | null;
  art_navigate_release_id?: string | null;
  album_folder: string | null;
  album_title?: string | null;
  source_release_title?: string | null;
  source_release_date?: string | null;
  source_display_date?: string | null;
  artist_name?: string | null;
  year?: string | null;
  play_count?: number | null;
  navigate_release_id?: string | null;
  navigate_band_id?: number | null;
  disc_url?: string | null;
  background_layers?: string[] | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  duration?: string | null;
  duration_sec?: number | null;
  unavailable?: boolean;
  youtube_query?: string | null;
  youtube_url?: string | null;
  youtube_videos?: TrackYoutubeVideo[] | null;
  /** Music Videos playlist: one row per registered video. */
  video_url?: string | null;
  video_label?: string | null;
  video_director?: string | null;
  video_release_date?: string | null;
  video_release_year?: string | null;
  local_video_path?: string | null;
  track_number?: number | null;
  is_music_video?: boolean;
  snapshot?: PlaylistSnapshotMeta | null;
  show_date_iso?: string | null;
  show_label?: string | null;
  tour_title?: string | null;
  city?: string | null;
  venue?: string | null;
  show_key?: string | null;
  play_occurrences?: {
    date_iso?: string | null;
    display_date?: string | null;
    venue?: string | null;
    city?: string | null;
  }[];
  live_plays_count?: number | null;
};

export type ArtistPlaylistNeighbor = {
  slug: string;
  name: string;
};

export type ArtistPlaylistSection = {
  id: string;
  title: string;
  date_iso?: string | null;
  display_date?: string | null;
  tour_title?: string | null;
  tour_slug?: string | null;
  show_slug?: string | null;
  show_key?: string | null;
  show_id?: number | null;
  band_id?: number | null;
  band_name?: string | null;
  city?: string | null;
  venue?: string | null;
  tracks: ArtistPlaylistTrack[];
};

export type ArtistPlaylistDetail = {
  slug: string;
  name: string;
  editable?: boolean;
  tracks_editable?: boolean;
  /** Year for listening Wrapped playlists (name like "2026 Wrapped"). */
  listening_wrapped_year?: number | null;
  /** Module buckets present on a Wrapped playlist (music first). */
  wrapped_modules?: string[] | null;
  snapshot_filters?: boolean;
  kind?: "local" | "snapshot" | string | null;
  description?: string | null;
  cover_url?: string | null;
  has_custom_cover?: boolean;
  source?: string | null;
  spotify_id?: string | null;
  tracks: ArtistPlaylistTrack[];
  sections?: ArtistPlaylistSection[];
  years?: string[];
  career_start_year?: number;
  show_count?: number;
  prev?: ArtistPlaylistNeighbor | null;
  next?: ArtistPlaylistNeighbor | null;
};

export type SetlistShowSummary = {
  id: string;
  event_date: string;
  date_iso: string | null;
  display_date: string;
  year: string;
  venue: string;
  city: string;
  country: string;
  country_iso: string;
  tour_name?: string | null;
  label: string;
};

export type SetlistTrackItem = ReleaseTrackItem & {
  album_title?: string | null;
  is_tape?: boolean;
  unavailable?: boolean;
  youtube_query?: string;
  setlist_title?: string;
  /** Original artist when this setlist song is a cover (from setlist.fm). */
  cover_artist?: string | null;
};

export type SetlistTracklistPayload = {
  setlist_id: string;
  tour_name?: string | null;
  show_date?: string | null;
  display_date?: string | null;
  venue?: string;
  city?: string;
  country?: string;
  country_iso?: string;
  editions: ReleaseEdition[];
};

export type AudioReleaseCard = {
  id: string;
  category: string;
  title: string;
  date_iso: string | null;
  display_date: string | null;
  official: boolean;
  cover_url: string | null;
  logo_url: string | null;
  logo_collapsed_url?: string | null;
  banner_url?: string | null;
  era_logo_url?: string | null;
  era_logo_collapsed_url?: string | null;
  era_icon_url?: string | null;
  folder_path: string;
  navigate_band_id: number;
  navigate_release_id: string;
  source_band_id: number | null;
  source_artist_name?: string | null;
  source_logo_url?: string | null;
  source_icon_url?: string | null;
  is_box_set?: boolean;
};

export type GalleryPhotoItem = {
  id: string;
  url: string;
  year: number;
  orientation: string;
  title: string;
  folder_path: string;
};

export type GalleryBrandItem = {
  id: string;
  url: string;
  kind: "logo" | "icon";
  start: number;
  end: number;
  label: string;
  folder_path: string;
};

export type GalleryAnimationItem = {
  id: string;
  url: string;
  title: string;
  date_iso: string | null;
  display_date: string | null;
  folder_path: string;
  kind: "cover" | "canvas";
};

export type GalleryIndexPayload = {
  promo?: GalleryPhotoItem[];
  gallery?: GalleryPhotoItem[];
  photos: GalleryPhotoItem[];
  branding: GalleryBrandItem[];
  logos: GalleryBrandItem[];
  icons: GalleryBrandItem[];
  animations?: {
    covers: GalleryAnimationItem[];
    canvas: GalleryAnimationItem[];
  };
  has_exclusive_gallery?: boolean;
  exclusive?: SeriesGallerySection;
};

export type AudioIndexPayload = {
  releases: AudioReleaseCard[];
  categories: string[];
  unofficial_by_category: Record<string, boolean>;
  box_sets_by_category?: Record<string, boolean>;
  standard_compilations_by_category?: Record<string, boolean>;
  scanned_at: string | null;
  cached: boolean;
  stale?: boolean;
};

export type ReleaseNeighbor = {
  id: string;
  title: string;
  cover_url: string | null;
  navigate_band_id?: number | null;
  navigate_release_id?: string | null;
};

export type ReleaseTrackItem = {
  id: string;
  number: number;
  title: string;
  play_path: string;
  duration_sec: number | null;
  duration: string | null;
  has_lrc: boolean;
  has_synced_lrc?: boolean;
  is_link: boolean;
  is_video?: boolean;
  /** Local Live Performances series video appended to a live album tracklist. */
  is_live_performance?: boolean;
  open_url?: string | null;
  is_exclusive?: boolean;
  youtube_url?: string | null;
  youtube_videos?: TrackYoutubeVideo[];
  source_album_title?: string | null;
  /** Compact From cell for B-sides / typed sections (`Release · Edition`). */
  from_label?: string | null;
  navigate_release_id?: string | null;
  navigate_band_id?: number | null;
  /** Bonus-track rows: source release is a flat Single (vs an EP). */
  source_is_single?: boolean | null;
  source_date_iso?: string | null;
  source_display_date?: string | null;
  cover_url?: string | null;
  cover_back_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  disc_url?: string | null;
  background_layers?: string[];
  /** Format version tab label when the track belongs to a CD/LP/… version folder. */
  version_label?: string | null;
  version_id?: string | null;
  version_format?: string | null;
};

export type ReleaseTakenFrom = {
  album_title: string;
  navigate_release_id: string;
  navigate_band_id?: number;
  is_single?: boolean;
};

export type ReleaseSingleCard = {
  id: string;
  title: string;
  folder_path: string;
  cover_url: string | null;
  display_date?: string | null;
  date_iso?: string | null;
  navigate_release_id?: string;
};

export type TrackVersionItem = {
  title: string;
  play_path: string;
  album_title: string | null;
  album_folder: string | null;
  navigate_release_id?: string | null;
  navigate_band_id?: number | null;
  edition_title?: string | null;
  cover_url: string | null;
  cover_back_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  disc_url?: string | null;
  background_layers?: string[];
  date_iso: string | null;
  display_date?: string | null;
  duration?: string | null;
  version_label?: string | null;
};

export type ReleaseTrackGroup = {
  id: string;
  kind: "disc" | "side" | "tape" | "flat" | "link" | "single" | "folder";
  label: string | null;
  single_title?: string | null;
  date_iso?: string | null;
  display_date?: string | null;
  source_single_title?: string | null;
  navigate_release_id?: string | null;
  disc_url?: string | null;
  tracks: ReleaseTrackItem[];
};

export type ReleaseVersion = {
  id: string;
  label: string;
  format: string;
  variant?: string | null;
  date_iso?: string | null;
  display_date?: string | null;
  folder_path?: string | null;
  cover_url?: string | null;
  cover_back_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  disc_url?: string | null;
  background_layers?: string[];
  groups: ReleaseTrackGroup[];
};

export type ReleaseEdition = {
  id: string;
  label: string;
  kind?:
    | "edition"
    | "single"
    | "bonus"
    | "bside"
    | "link"
    | "demos"
    | "remixes"
    | "acoustic"
    | "live";
  date_iso: string | null;
  display_date?: string | null;
  folder_path?: string | null;
  groups: ReleaseTrackGroup[];
  /** Format versions (CD / LP / …) when present — length ≥ 2. */
  versions?: ReleaseVersion[];
  is_link?: boolean;
  unresolved?: boolean;
  cover_url?: string | null;
  cover_back_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  disc_url?: string | null;
  background_layers?: string[];
};

export type WordCloudTrack = {
  title: string;
  play_path: string;
  release_id?: string | null;
  navigate_band_id?: number | null;
  release_title?: string | null;
};

export type WordCloudTerm = {
  text: string;
  count: number;
  weight: number;
  tracks?: WordCloudTrack[];
};

export type WordCloudPayload = {
  terms: WordCloudTerm[];
  track_sources: number;
  ready: boolean;
  hint: string | null;
};

export type MediaItemFile = {
  number?: number | null;
  name: string;
  title?: string | null;
  date_iso?: string | null;
  display_date?: string | null;
  path: string;
  kind: string;
  size?: number | null;
  url?: string | null;
  duration?: string | null;
  duration_sec?: number | null;
  page_count?: number | null;
  pages?: string | null;
  cover_url?: string | null;
};

export type MediaItemGroup = {
  label: string;
  files: MediaItemFile[];
};

export type MediaItemOverview = {
  id: string;
  kind: "video" | "library";
  band_id: number;
  artist_name: string;
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  folder_path: string;
  cover_url: string | null;
  cover_back_url?: string | null;
  banner_url?: string | null;
  gallery_photo_url?: string | null;
  disc_url?: string | null;
  logo_url?: string | null;
  era_icon_url?: string | null;
  era_logo_url?: string | null;
  release_type?: string;
  /** Library readable category (Book, Manga, Article, …). */
  content_category?: string | null;
  description: string | null;
  description_manual?: boolean;
  director?: string | null;
  author?: string | null;
  publisher?: string | null;
  publisher_logo_url?: string | null;
  country_iso?: string | null;
  languages?: string[];
  genres?: string[];
  parent_genre_names?: string[];
  kind_label?: string | null;
  photocards?: {
    portrait_front: string | null;
    portrait_back: string | null;
    landscape_front: string | null;
    landscape_back: string | null;
    cover_only?: boolean;
  };
  lineup?: LineupMember[];
  show_lineup?: boolean;
  is_solo?: boolean;
  franchise_artist?: {
    band_id: number | null;
    name: string;
    photo_url: string | null;
    icon_url?: string | null;
    logo_url?: string | null;
    in_library?: boolean;
  } | null;
  franchise_items?: {
    kind?: string | null;
    title: string;
    path?: string | null;
    date_iso?: string | null;
    subseries?: string | null;
    cover_url?: string | null;
  }[];
  files: MediaItemFile[];
  groups?: MediaItemGroup[];
  open_url?: string | null;
  prev?: ReleaseNeighbor | null;
  next?: ReleaseNeighbor | null;
};

export type TrackCredits = {
  title: string;
  writers: string[];
  composers: string[];
  lyricists: string[];
  source: string | null;
};

export type MediaTabItem = {
  id: string;
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  cover_url: string | null;
  banner_url?: string | null;
  era_logo_url?: string | null;
  era_logo_collapsed_url?: string | null;
  era_icon_url?: string | null;
  folder_path: string;
  /** First video or readable file — open in a new tab from the card hover action. */
  open_url?: string | null;
  /** False when on-disk folder has [Unofficial]. */
  official?: boolean;
};

export type MediaTabCategory = {
  key: string;
  label: string;
  items: MediaTabItem[];
};

export type MediaTabIndexPayload = {
  band_id: number;
  kind: string;
  categories: MediaTabCategory[];
  scanned_at: string | null;
  cached?: boolean;
};

export type QuizScoreEntry = {
  last_score: number;
  last_total: number;
  last_time_ms?: number;
  best_score: number;
  best_total: number;
  best_time_ms?: number;
  played_at?: string;
};

export type QuizScores = {
  discography?: QuizScoreEntry;
  lineup?: QuizScoreEntry;
  songs?: QuizScoreEntry;
};

export type ReleaseTracklist = {
  release_id: string;
  title: string;
  artist_name: string | null;
  editions: ReleaseEdition[];
};

export type ReleasePlaybackArt = {
  cover_url?: string | null;
  cover_back_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  visualizer_url?: string | null;
  cover_landscape_url?: string | null;
  cover_portrait_url?: string | null;
  cover_banner_url?: string | null;
  photo_landscape_url?: string | null;
  photo_portrait_url?: string | null;
  photo_square_url?: string | null;
  icon_url?: string | null;
  disc_url?: string | null;
  logo_url?: string | null;
  /** Era-matched artist branding (from source-art visualizer extras). */
  artist_icon_url?: string | null;
  artist_logo_url?: string | null;
  artist_name?: string | null;
  group_kind?: string | null;
  background_layers?: string[];
  is_single?: boolean | null;
};

export type ReleaseGalleryItem = {
  id: string;
  url: string;
  title: string;
  folder_path: string;
  section: string;
  year?: number;
  orientation?: string;
};

export type ReleaseGalleryPayload = {
  release_id: string;
  title: string;
  artwork: ReleaseGalleryItem[];
  photos: ReleaseGalleryItem[];
  extras: ReleaseGalleryItem[];
};

export type ReleaseOverview = {
  id: string;
  band_id: number;
  artist_name: string;
  title: string;
  category: string;
  release_type: string;
  release_type_line: string;
  date_iso: string | null;
  display_date: string | null;
  official: boolean;
  folder_path: string;
  source_artist: string | null;
  description: string | null;
  description_manual: boolean;
  description_source: string | null;
  needs_description_fetch?: boolean;
  needs_metadata_fetch?: boolean;
  subgenres: { id: number; name: string }[];
  producer: string | null;
  label: string | null;
  label_logo_url?: string | null;
  release_code: string | null;
  reviews: { label: string; url: string }[];
  metadata_refreshed_at?: string | null;
  cover_url: string | null;
  cover_back_url?: string | null;
  cover_banner_url?: string | null;
  cover_landscape_url?: string | null;
  cover_portrait_url?: string | null;
  cover_animation_url?: string | null;
  canvas_url?: string | null;
  icon_url?: string | null;
  playback_kind?: "disc" | "vinyl" | "tape";
  disc_url: string | null;
  background_layers: string[];
  banner_url?: string | null;
  era_icon_url: string | null;
  era_logo_url: string | null;
  logo_url: string | null;
  spotify_url: string | null;
  qr_url: string | null;
  photocards: {
    portrait_front: string | null;
    portrait_back: string | null;
    landscape_front: string | null;
    landscape_back: string | null;
    cover_only?: boolean;
  };
  gallery_photo_url: string | null;
  lineup: LineupMember[];
  show_lineup: boolean;
  is_solo: boolean;
  is_various_artists?: boolean;
  featured_artists?: {
    band_id: number | null;
    name: string;
    photo_url: string | null;
    icon_url?: string | null;
    logo_url?: string | null;
    in_library?: boolean;
    track_count?: number;
  }[];
  /** Release-level staff credits (producers, writers, photographers, …). */
  staff?: {
    id: string;
    name: string;
    photo_url?: string | null;
    roles?: string[];
  }[];
  singles: ReleaseSingleCard[];
  appears_on?: ReleaseSingleCard[];
  taken_from?: ReleaseTakenFrom | null;
  prev: ReleaseNeighbor | null;
  next: ReleaseNeighbor | null;
  navigate_band_id: number;
  navigate_release_id: string;
  /** Disk hint for Tracklist tab before full tracklist payload loads. */
  has_tracklist?: boolean;
};

/** @deprecated Use AudioReleaseCard via lazy /media/audio endpoint */
export type AudioAlbum = {
  id: string;
  title: string;
  date: string | null;
  cover_url: string | null;
  folder_path: string;
  category: string;
};

export type SeriesSection =
  | "overview"
  | "series"
  | "movies"
  | "books"
  | "audio"
  | "music"
  | "library"
  | "games"
  | "gallery"
  | "quiz"
  | "episodes"
  | "videos";

export type SeriesOverviewTab = "about" | "cast" | "links" | "related";
export type SeriesCastTab = "characters" | "staff";

export type View =
  | { kind: "hub" }
  | {
      kind: "music";
      tab?: MusicTab;
      bandId?: number;
      artistSection?: ArtistSection;
      artistOverviewTab?: ArtistOverviewTab;
      releaseId?: string;
      releaseTab?: "overview" | "tracklist" | "gallery";
      mediaItemId?: string;
      tourSlug?: string;
      showSlug?: string;
      showTab?: TourShowTab;
      playlistSlug?: string;
      playlistId?: number;
      genreFilterId?: number;
      countryFilterId?: number;
      countryFilterName?: string;
    }
  | {
      kind: "series";
      seriesId?: number;
      franchiseId?: string;
      subseriesId?: string;
      seasonId?: string;
      section?: SeriesSection;
      overviewTab?: SeriesOverviewTab;
      universeId?: number;
    }
  | {
      kind: "movies";
      franchiseId?: string;
      filmId?: string;
      section?: import("./moviesRoute").MoviesSection;
      overviewTab?: import("./moviesRoute").MoviesOverviewTab;
      universeId?: number;
    }
  | {
      kind: "universe";
      universeId: number;
      section?: import("./universeRoute").UniverseSection;
      overviewTab?: import("./universeRoute").UniverseOverviewTab;
    }
  | {
      kind: "books";
      franchiseId?: string;
      bookId?: string;
      section?: import("./booksRoute").BooksSection;
      overviewTab?: import("./booksRoute").BooksOverviewTab;
      universeId?: number;
    }
  | {
      kind: "games";
      franchiseId?: string;
      gameId?: string;
      section?: import("./gamesRoute").GamesSection;
      overviewTab?: import("./gamesRoute").GamesOverviewTab;
      universeId?: number;
    }
  | { kind: "photos"; tab?: "home" | "gallery" | "exclusive" }
  | { kind: "files"; tabId?: string }
  | { kind: "hobbies"; collectionId?: number; tab?: "home" | "franchises" };

export type MoviesFilmCard = {
  id: string;
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  folder_path: string;
  folder_name?: string;
  cover_url: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  badge_url?: string | null;
  has_video?: boolean;
  version_count?: number;
  work_id?: string;
  work_name?: string;
  letter?: string;
  open_url?: string | null;
  open_mode?: "tab" | "local" | null;
  open_label?: string | null;
  /** False when on-disk folder has [Unofficial]. */
  official?: boolean;
};

export type UniverseMember = {
  module: "movies" | "series";
  slug: string;
  leaf_id?: string | null;
  source?: string;
};

/** Shared Movies + Series universe (replaces legacy movie-only shape). */
export type Universe = {
  id: number;
  name: string;
  slug: string;
  overview?: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  /** Media-root-relative paths stored in DB. */
  portrait_path?: string | null;
  landscape_path?: string | null;
  banner_path?: string | null;
  logo_path?: string | null;
  member_count?: number;
  members?: UniverseMember[] | null;
  parent_module?: string;
  parent_slug?: string;
  has_series?: boolean;
  has_movies?: boolean;
  has_books?: boolean;
  has_games?: boolean;
  /** Legacy movie-universe fields (compat). */
  poster_url?: string | null;
  backdrop_url?: string | null;
  work_slugs?: string[];
};

/** @deprecated Prefer Universe */
export type MoviesUniverse = Universe;

export type UniverseCard = {
  id?: string;
  title?: string;
  name?: string;
  date_iso?: string | null;
  display_date?: string | null;
  cover_url?: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  folder_path?: string;
  module: "movies" | "series" | "books" | "games";
  franchise_id: string;
  leaf_id?: string;
  kind?: "film" | "subseries" | "franchise" | "book" | "game" | string;
  universe_id?: number;
  open_url?: string | null;
  file_url?: string | null;
  open_mode?: "tab" | "local" | null;
  open_label?: string | null;
  /** False when on-disk folder has [Unofficial]. */
  official?: boolean;
};

export type UniverseLanding = {
  module: "movies" | "series" | "books";
  franchise_id: string;
  leaf_id?: string | null;
  universe_id: number;
};

export type UniverseHub = {
  universe: Universe;
  series: UniverseCard[];
  movies: UniverseCard[];
  books?: UniverseCard[];
  games?: UniverseCard[];
  carousel?: UniverseCard[];
  overview?: SeriesOverview;
  gallery_items?: SeriesGalleryItem[];
  media: {
    has_series?: boolean;
    has_movies?: boolean;
    has_books?: boolean;
    has_audio?: boolean;
    has_gallery?: boolean;
    has_library?: boolean;
    has_games?: boolean;
  };
};

export type MoviesWorkDetail = SeriesFranchiseCard & {
  films: MoviesFilmCard[];
  film_count: number;
  is_standalone?: boolean;
  primary_film_id?: string | null;
  has_gallery?: boolean;
  universe?: Universe | null;
  universes?: Universe[];
};

export type MoviesFilmDetail = {
  id: string;
  kind: "film";
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  folder_path: string;
  cover_url: string | null;
  banner_url?: string | null;
  cover_back_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  badge_url?: string | null;
  has_gallery?: boolean;
  has_video?: boolean;
  trailer_url?: string | null;
  photocards?: {
    portrait_front: string | null;
    portrait_back: string | null;
    landscape_front: string | null;
    landscape_back: string | null;
    cover_only?: boolean;
  };
  versions: {
    id: string;
    label: string;
    play_path: string;
    file_url?: string | null;
    file_name?: string;
    open_url?: string | null;
    open_mode?: "tab" | "local" | null;
    number?: number | null;
    display_date?: string | null;
    date_iso?: string | null;
    cover_url?: string | null;
    page_count?: number | null;
    pages?: string | null;
    source?: string;
  }[];
  open_url?: string | null;
  open_mode?: "tab" | "local" | null;
  open_label?: string | null;
  extras?: SeriesEpisodeItem[];
  seasons?: SeriesSeasonCard[];
  subseries?: SeriesSubseriesCard[];
  episodes?: SeriesEpisodeItem[];
  movies?: SeriesEpisodeItem[];
  work: {
    id: string;
    name: string;
    letter: string;
    folder_path: string;
    cover_url: string | null;
    logo_url?: string | null;
    icon_url?: string | null;
    is_standalone?: boolean;
  };
  universe?: Universe | null;
};

export type SeriesSubseriesCard = {
  id: string;
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  folder_path: string;
  cover_url: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  badge_url?: string | null;
  season_count: number;
  has_gallery?: boolean;
  /** Present on universe hub carousel miniatures. */
  module?: "movies" | "series" | "books" | "games";
  franchise_id?: string;
  /** Leaf id when miniature is a film/show/book/game rather than a franchise. */
  leaf_id?: string;
  /** franchise = whole-franchise member; otherwise a leaf miniature. */
  kind?: string;
  /** False when on-disk folder has [Unofficial]. */
  official?: boolean;
  hub_title?: string | null;
  genre_names?: string[];
  parent_genre_names?: string[];
  /** Per-profile physical ownership (catalog badges / OWNED filter). */
  owned?: boolean;
  /** Books only: signed copy (implies owned). */
  signed?: boolean;
  open_url?: string | null;
  open_mode?: "tab" | "local" | "web" | null;
  open_label?: string | null;
};

export type SeriesSeasonCard = {
  id: string;
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  folder_path: string | null;
  cover_url: string | null;
  cover_back_url?: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  episode_count: number;
  /** False when on-disk folder has [Unofficial]. */
  official?: boolean;
  /** Present when detail already merged remote/local episodes. */
  episodes?: SeriesEpisodeItem[];
  source?: string;
  has_remote?: boolean;
};

export type SeriesEpisodeItem = {
  id: string;
  number: number | null;
  title: string;
  play_path: string | null;
  open_url: string | null;
  open_mode?: "tab" | "local" | null;
  duration?: string | null;
  duration_sec?: number | null;
  kind?: "episode" | "movie" | "opening" | "ending" | "extra";
  date_iso?: string | null;
  display_date?: string | null;
  cover_url?: string | null;
  folder_path?: string | null;
  video_suffix?: string | null;
  source?: string;
  hover_label?: string | null;
};

export type SeriesFranchiseCard = {
  id: string;
  name: string;
  letter: string;
  slug: string | null;
  folder_path: string;
  cover_url: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  badge_url?: string | null;
  subseries: SeriesSubseriesCard[];
  season_count: number;
  subseries_count: number;
  date_iso?: string | null;
  display_date?: string | null;
  /** No dated subseries hubs — seasons live under Episodes/ on the show folder. */
  is_standalone?: boolean;
  primary_subseries_id?: string | null;
  /** Movies catalog embeds films on the work card. */
  films?: MoviesFilmCard[];
  /** Enriched from Series DB for catalog filters */
  country_iso?: string | null;
  country_id?: number | null;
  continent_id?: number | null;
  genre_ids?: (number | string)[];
  genre_names?: string[];
  parent_genre_names?: string[];
  publishers?: string[];
  writers?: string[];
  developers?: string[];
  /** Games: platforms this franchise appears on. */
  platforms?: string[];
  /** Same-named Music artist folder exists — open Artist page instead of franchise. */
  is_music_franchise?: boolean;
  music_band_id?: number | null;
  /** Module that owns franchise-level [Artwork] (series/movies/books). */
  artwork_home_module?: "series" | "movies" | "books" | "music" | null;
  /** Per-profile physical ownership when this card is a leaf (shows scope). */
  owned?: boolean;
  signed?: boolean;
  open_url?: string | null;
  open_mode?: "tab" | "local" | "web" | null;
  open_label?: string | null;
  /** Games: local ROM/exe available for Play game. */
  has_rom?: boolean;
};

export type SeriesFranchiseDetail = SeriesFranchiseCard & {
  kind: "franchise";
  seasons: SeriesSeasonCard[];
  has_gallery: boolean;
  has_exclusive_gallery?: boolean;
};

export type SeriesFolderDetail = {
  id: string;
  title: string;
  date_iso: string | null;
  display_date?: string | null;
  folder_path: string;
  hub_title?: string | null;
  cover_url: string | null;
  banner_url?: string | null;
  cover_back_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  logo_assets?: {
    default?: string | null;
    any?: string | null;
    variants?: Record<string, string>;
  } | null;
  badge_url?: string | null;
  has_gallery: boolean;
  has_exclusive_gallery?: boolean;
  has_audio?: boolean;
  kind: "season" | "subseries" | "folder";
  /** Video compilations use Videos/ instead of Episodes/. */
  content_kind?: "video_collection" | null;
  episodes_tab_label?: string | null;
  seasons: SeriesSeasonCard[];
  subseries: SeriesSubseriesCard[];
  episodes: SeriesEpisodeItem[];
  movies?: SeriesEpisodeItem[];
  episode_count?: number;
  season_count?: number;
  photocards?: {
    portrait_front: string | null;
    portrait_back: string | null;
    landscape_front: string | null;
    landscape_back: string | null;
    cover_only?: boolean;
  };
};

export type SeriesGalleryItem = {
  id: string;
  url: string;
  title: string;
  folder_path: string;
  section: string;
  subsection?: string | null;
  media_kind?: "image" | "video" | "audio" | "link";
  is_external_link?: boolean;
};

export type SeriesGallerySubsection = {
  key: string;
  label: string;
  items: SeriesGalleryItem[];
};

export type SeriesGalleryPerson = {
  key: string;
  label: string;
  items: SeriesGalleryItem[];
  subsections?: SeriesGallerySubsection[];
};

export type SeriesGallerySection = {
  key: string;
  label: string;
  items: SeriesGalleryItem[];
  subsections?: SeriesGallerySubsection[];
  /** Person tabs (group members / cast) when ≥2 sources have Exclusive content. */
  people?: SeriesGalleryPerson[];
};

export type SeriesGalleryPayload = {
  folder_path: string;
  items: SeriesGalleryItem[];
  sections?: SeriesGallerySection[];
};

export type FranchiseMediaEntry = {
  kind: string;
  path: string;
  title: string;
  date_iso: string | null;
  letter?: string | null;
  platform?: string | null;
  subseries?: string | null;
  franchise_display?: string | null;
  cover_url?: string | null;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  open_url?: string | null;
  display_date?: string | null;
  subject_link_id?: number | null;
  subject_reason?: string | null;
  /** Soundtrack-bridge: open Music artist page. */
  band_id?: number | null;
  navigate_band_id?: number | null;
};

export type MediaRelatedPayload = {
  franchise: { slug: string; display_name: string } | null;
  from_path: string;
  movies: FranchiseMediaEntry[];
  series: FranchiseMediaEntry[];
  books: FranchiseMediaEntry[];
  games: FranchiseMediaEntry[];
  music: FranchiseMediaEntry[];
};

export type BandMediaRelatedPayload = {
  band_id: number;
  artist?: string | null;
  movies: FranchiseMediaEntry[];
  series: FranchiseMediaEntry[];
  books: FranchiseMediaEntry[];
  games: FranchiseMediaEntry[];
  music?: FranchiseMediaEntry[];
  subject_links: SubjectMediaLink[];
  counts: {
    movies: number;
    series: number;
    books: number;
    games: number;
  };
};

export type SeriesCatalogPayload = {
  franchises: SeriesFranchiseCard[];
  scanned_at: string | null;
};

export type SeriesDashboard = {
  top_episodes: {
    id: number | string;
    title: string;
    title_full?: string | null;
    franchise_id?: string | null;
    franchise_name?: string | null;
    subseries_id?: string | null;
    play_count: number;
    path?: string | null;
    cover_url?: string | null;
    open_url?: string | null;
    navigate_franchise_id?: string | null;
    navigate_subseries_id?: string | null;
  }[];
  /** Best Sagas — top franchises / works. */
  top_franchises: {
    id: string;
    name: string;
    play_count: number;
    photo_url?: string | null;
    cover_url?: string | null;
    portrait_url?: string | null;
    landscape_url?: string | null;
    banner_url?: string | null;
    logo_url?: string | null;
    icon_url?: string | null;
    show_name_on_hover?: boolean;
    is_music_franchise?: boolean;
    music_band_id?: number | null;
    artwork_home_module?: "series" | "movies" | "books" | "music" | null;
  }[];
  top_series: {
    id: string;
    name: string;
    title?: string | null;
    franchise_id?: string | null;
    subseries_id?: string | null;
    play_count: number;
    photo_url?: string | null;
    cover_url?: string | null;
    portrait_url?: string | null;
    landscape_url?: string | null;
    banner_url?: string | null;
    logo_url?: string | null;
    icon_url?: string | null;
    show_name_on_hover?: boolean;
    is_music_franchise?: boolean;
    music_band_id?: number | null;
    artwork_home_module?: "series" | "movies" | "books" | "music" | null;
  }[];
  top_genres: {
    id: number | string;
    name: string;
    play_count: number;
    image_url?: string | null;
  }[];
  top_countries: {
    id?: number;
    name: string;
    play_count: number;
    iso: string;
  }[];
};

export const EMPTY_SERIES_DASHBOARD: SeriesDashboard = {
  top_episodes: [],
  top_franchises: [],
  top_series: [],
  top_genres: [],
  top_countries: [],
};

export type SeriesFilterMode =
  | "name"
  | "continent"
  | "country"
  | "start"
  | "end"
  | "genre"
  | "publisher"
  | "writer"
  | "developer"
  | "most_played"
  | "platform"
  | "owned"
  | "signed";

export type SeriesFilterOptions = {
  continents: { id: number; name: string }[];
  country_groups: {
    continent: string;
    items: { id: number; name: string; iso?: string | null }[];
  }[];
  /** Full country list for admin editors (Edit about). */
  all_country_groups?: {
    continent: string;
    items: { id: number; name: string; iso?: string | null }[];
  }[];
  subgenre_groups: {
    genre: string;
    items: { id: number; name: string; genre_id?: number | null }[];
  }[];
  /** Full taxonomy for admin editors (Edit about). */
  all_subgenre_groups?: {
    genre: string;
    items: { id: number; name: string; genre_id?: number | null }[];
  }[];
  /** Flat genre/subgenre list (books filters). */
  genres?: { id: number | string; name: string }[];
  /** Games platform filter options. */
  platforms?: { id?: string; name: string }[];
  /** Full Games platform vocabulary for Edit game. */
  platform_options?: string[];
  decades: number[];
  publishers: string[];
  writers: string[];
  /** Games developers (companies). */
  developers?: string[];
};

export type SeriesCastPerformance = {
  language: string;
  actor_name?: string | null;
  /** All actors for this language (comma-joined on cards). */
  actor_names?: string[];
  /** Per-actor photos for the same language. */
  actors?: { name: string; photo_url?: string | null }[];
  actor_id?: number | string | null;
  photo_url?: string | null;
  /**
   * When set, this performance applies only to those subseries.
   * Empty / omitted = franchise-wide default (used when a subseries has no override).
   */
  subseries_ids?: string[];
};

export type SeriesLanguageOption = {
  code: string;
  label: string;
  is_origin?: boolean;
  selected?: boolean;
};

export type SeriesCastMember = {
  id?: number | string | null;
  name: string;
  character?: string | null;
  photo_url?: string | null;
  /** Actor portrait shown on hover flip (character-centered cards). */
  actor_photo_url?: string | null;
  character_photo_url?: string | null;
  tmdb_photo_url?: string | null;
  performances?: SeriesCastPerformance[];
  actors?: {
    id?: number | string | null;
    name: string;
    photo_url?: string | null;
    language?: string | null;
  }[];
  roles?: string[];
  /** Locale for dub-category staff roles (excluded from origin language). */
  language?: string | null;
  /** Empty / omitted = appears in all subseries. */
  subseries_ids?: string[];
  is_deceased?: boolean;
  manual?: boolean;
};

export type SeriesRelatedShow = {
  id?: number | string;
  tmdb_id?: number | string;
  title?: string;
  name?: string;
  date_iso?: string | null;
  poster_url?: string | null;
  cover_url?: string | null;
  logo_url?: string | null;
  icon_url?: string | null;
  overview?: string | null;
  manual?: boolean;
  hidden?: boolean;
  /** Person names linking this card (same-talent / creator bucket). */
  via_members?: string[];
};

export type SeriesOverviewEra = {
  orientation: string;
  portrait_url?: string | null;
  landscape_url?: string | null;
  banner_url?: string | null;
  slide_url?: string | null;
  icon_url?: string | null;
  logo_url?: string | null;
  year?: number | null;
};

export type SeriesOverview = {
  id: string;
  ser_id?: number;
  name: string;
  letter: string;
  slug?: string | null;
  folder_path: string;
  cover_url: string | null;
  bio: string | null;
  bio_manual?: boolean;
  writers: string[];
  aliases: string[];
  city?: string | null;
  country?: { id: number; name: string | null; iso?: string | null } | null;
  languages?: string[];
  origin_language?: string | null;
  language_options?: SeriesLanguageOption[];
  cast_languages?: SeriesLanguageOption[];
  activity_periods: {
    label: string;
    start?: string | null;
    end?: string | null;
    start_title?: string | null;
    end_title?: string | null;
  }[];
  genres: { id: number | string; name: string }[];
  /** Franchise row genres before leaf rollup (safe leaf About fallback). */
  base_genres?: { id: number | string; name: string }[];
  parent_genre_names?: string[];
  kind_label?: string | null;
  publishers: string[];
  /** Games leaf: developer companies. */
  developers?: string[];
  /** Games leaf platform (e.g. Browser, PC). */
  platform?: string | null;
  /** Games Browser play URL (DB-backed). */
  web_url?: string | null;
  status?: string | null;
  type?: string | null;
  is_animated?: boolean;
  tmdb_id?: string | null;
  eras: SeriesOverviewEra[];
  logo_url?: string | null;
  icon_url?: string | null;
  /** Resolved logo URL per listed language code. */
  logo_by_language?: Record<string, string>;
  /** True when language pills should switch the top-bar logo. */
  logos_switchable?: boolean;
  cast: {
    characters: SeriesCastMember[];
    staff: SeriesCastMember[];
    animated?: SeriesCastMember[];
    people?: SeriesCastMember[];
  };
  /** Per-subseries about overrides (writers/genres/country/languages/publishers/air dates). */
  subseries_meta?: Record<
    string,
    {
      bio?: string | null;
      writers?: string[] | null;
      publishers?: string[] | null;
      genres?: { id: number | string; name: string }[] | null;
      languages?: string[] | null;
      country?: { id: number; name: string | null; iso?: string | null } | null;
      activity_periods?: {
        label: string;
        start?: string | null;
        end?: string | null;
      }[] | null;
    }
  >;
  media: {
    has_audio: boolean;
    /** Cross-module Music artist (Related MUSIC) — not leaf Audio/. */
    has_music?: boolean;
    has_series: boolean;
    has_movies?: boolean;
    has_books?: boolean;
    has_library: boolean;
    has_games: boolean;
    has_gallery: boolean;
  has_exclusive_gallery?: boolean;
  };
  links: {
    entity_type?: string;
    entity_id?: number;
    categories: { id: string; label: string; count: number }[];
    groups: Partial<
      Record<
        string,
        {
          id?: string;
          label: string;
          url: string;
          logo_url?: string;
          logo_key?: string | null;
          category?: string;
        }[]
      >
    >;
    total?: number;
  };
  subseries: SeriesSubseriesCard[];
  /** Movies work overview embeds full film cards (open_url, etc.). */
  films?: MoviesFilmCard[];
  seasons: SeriesSeasonCard[];
  music_band_id?: number | null;
  related: {
    movies: FranchiseMediaEntry[];
    series: FranchiseMediaEntry[];
    books: FranchiseMediaEntry[];
    games: FranchiseMediaEntry[];
    music: FranchiseMediaEntry[];
    creator?: SeriesRelatedShow[];
    similar?: SeriesRelatedShow[];
    universe?: UniverseCard[];
    creator_count?: number;
    similar_count?: number;
    universe_count?: number;
    universe_groups?: { id: number; name: string; count: number }[];
  };
  universe?: Universe | null;
  universes?: Universe[];
  metadata_refreshed_at?: string | null;
  needs_metadata?: boolean;
};

export type Health = {
  status: string;
  database_path: string;
  frontend: boolean;
  counts: Record<string, number>;
};
