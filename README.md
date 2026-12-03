# MyStack

Modern reimplementation of **MediaBinger** — a personal media library and player for music, series, movies, books, and games. MyStack reads your files from disk, enriches them with legacy database metadata, and serves a fast web UI.

**Stack:** FastAPI (Python) + React 19 + Vite 6 · default API port **8766**

---

## Project status

| Module   | Status |
|----------|--------|
| **Music** | Mature — artist pages, releases, tracklists, playback, lyrics, file tags, quizzes, playlists, gallery, **physical Collection** (incl. vinyl **shelf**), Video/Library/Series tabs, **Tours**, Home **streaks / Wrapped** |
| **Series** | Mature — franchise/show pages, cast/staff, episodes, related media, MUSIC soundtrack-bridge, quiz, slug URLs |
| **Movies** | Mature — works/films, cast, More Movies, related, MUSIC bridge, quiz, slug URLs |
| **Books** | Mature — works/volumes, types, More Books, related, quiz, signed → Gallery nudge, slug URLs |
| **Games** | Mature — franchise/leaf chrome shared with Series, related, MUSIC bridge, quiz |
| **Universes** | Mature — shared hubs across series/movies/books |
| **Files** | Mature — tab browse, Manage Files, rename/move/copy/delete, multi-select, upload |
| **Hobbies** | Mature — Local/Media/Linked, Excel, private + Franchises media picker |

Music remains the richest playback experience; Series / Movies / Books / Games share franchise chrome, cast UI, Related media, and human-readable routes (legacy ID/hash URLs still resolve).

### Cross-module library layout (all modules)

Canonical paths for Movies, Series, Books, Games, and Music Video/Library categories are documented in:

- **[docs/media_library_layout.md](docs/media_library_layout.md)** — on-disk folder patterns, categories, examples
- **[docs/franchise_index.md](docs/franchise_index.md)** — cross-module **Related media** via shared `{Franchise}` folder names

| Module | Path pattern |
|--------|--------------|
| **Music** | `Music/{Letter}/{Artist}/Audio\|Video\|Library\|Gallery\|Tours/` |
| **Movies** | `Movies/{Letter}/{Work}/{date}. {Film}/` |
| **Series** | `Series/{Letter}/{Franchise}/[{date}. {Subseries}/]Seasons/…` |
| **Books** | `Books/{Letter}/{Work}/{date}. {Volume or Edition}/` |
| **Games** | `Games/{Platform}/{Letter}/{Franchise}/{date}. {Title}/` |

**Related media** across modules is discovered automatically when the same franchise/work folder name appears under each module (e.g. `Dragon Ball` under `Series/D/`, `Movies/D/`, `Books/D/`, and `Games/*/D/Dragon Ball/`). Matching Music artists can surface on a franchise **MUSIC** tab (soundtrack-bridge), separate from leaf `[Audio]` embeds. Manual `.path` / symlink portals and Setup → **Aliases & overrides…** cover biopics and name collisions. See [docs/franchise_index.md](docs/franchise_index.md).

---

## Requirements

- **Python 3.11+** (3.14 tested)
- **Node.js 18+** and npm (for the dev UI)
- A **media library root** on disk (local path or network share)
- Optional: **Chrome** (opened automatically by `python run.py`)
- Optional: external **media server** for streaming (default `http://127.0.0.1:8887`)

### Python dependencies

Installed automatically on first run, or manually:

```powershell
pip install -r backend/requirements.txt
```

Key packages: FastAPI, Uvicorn, SQLAlchemy, Mutagen (audio duration/tags), httpx, passlib.

### Frontend dependencies

```powershell
cd frontend
npm install
```

---

## Quick start

You need **two terminals** while developing — the API and the Vite UI must both stay running.

```powershell
cd "c:\path\to\MyStack"

# First run only: import legacy metadata (bands, releases, tracks, links, etc.)
python run.py --import-sql --import-replace

# Terminal 1 — API on port 8766 (leave this running; do not stop it for the UI)
python run.py

# Terminal 2 — Dev UI with hot reload (leave this running too)
cd frontend
npm install          # first time only
npm run dev
```

Then open **http://localhost:5174** (Vite). The UI talks to the API at **http://127.0.0.1:8766**.

| Service | URL | How to start |
|---------|-----|----------------|
| API | http://127.0.0.1:8766 | `python run.py` from project root |
| Dev UI | http://localhost:5174 | `cd frontend` → `npm run dev` |
| Production UI | http://127.0.0.1:8766 | Build with `npm run build`, then only `python run.py` (serves `frontend/dist`) |

**Common mistake:** stopping `python run.py` before starting Vite. Keep the API process alive in Terminal 1; open a **second** terminal for `npm run dev`. If the browser shows “Cannot reach the API”, Terminal 1 is not running or port 8766 is blocked.

If `frontend/dist` exists, `python run.py` opens Chrome to the API URL after `/api/health` is ready. For day-to-day UI work, prefer the Vite URL above.

### Custom hostname

Add to `C:\Windows\System32\drivers\etc\hosts` (as Administrator):

```
127.0.0.1 mystack
```

Then use **http://mystack:5174** (restart `npm run dev` after Vite host changes).

### Point at your media library

1. Open the app → **Settings** → set **Media root** to the folder that contains `Music/`, `Series/`, etc.
2. Or set `MYSTACK_MEDIA_ROOT` in a `.env` file at the project root.

The path is persisted in user settings and overrides the environment default on startup.

---

## Configuration

Environment variables use the `MYSTACK_` prefix (`.env` at project root is supported).

| Variable | Purpose |
|----------|---------|
| `MYSTACK_DATABASE_URL` | SQLite default (`data/mystack.db`) or `mysql+pymysql://user:pass@host/databinger` |
| `MYSTACK_MYSQL_IMPORT_URL` | Live MySQL → local DB via `POST /api/import/mysql` |
| `MYSTACK_MEDIA_ROOT` | Library root containing `Music/`, `Series/`, etc. |
| `MYSTACK_MEDIA_SERVER_URL` | Stream base URL when files are not read locally (default `http://127.0.0.1:8887`) |
| `MYSTACK_TMDB_API_KEY` | TMDb (series/movies; or stored in `apiauth` after SQL import) |
| `MYSTACK_MUSICBRAINZ_USER_AGENT` | MusicBrainz user-agent for folder sync |
| `MYSTACK_LASTFM_API_KEY` | Last.fm (optional) |
| `MYSTACK_SETLISTFM_API_KEY` | Setlist.fm (optional) |
| `MYSTACK_SPOTIFY_CLIENT_ID` | Spotify app Client ID (optional; can store in `apiauth` instead) |
| `MYSTACK_SPOTIFY_CLIENT_SECRET` | Spotify app Client Secret (optional; can store in `apiauth` instead) |
| `MYSTACK_SPOTIFY_REDIRECT_URI` | Override OAuth callback URL (default: `{API}/api/spotify/auth/callback` on `127.0.0.1`, not `localhost`) |
| `MYSTACK_PUBLIC_URL` | Public base URL for OAuth return redirects when UI and API run on different hosts (e.g. NAS) |
| `MYSTACK_ADMIN_PASSWORD` | Admin profile password (default `mystack`) |

### Database import

```powershell
python run.py --import-sql              # merge into SQLite
python run.py --import-sql --import-replace   # drop tables and reimport
```

Source dump: `data/databinger.sql` (legacy MediaBinger / DataBinger schema).

---

## Media library layout (music)

All music paths are relative to **media root**. For Movies, Series, Books, Games, and cross-module linking, see **[docs/media_library_layout.md](docs/media_library_layout.md)**.

### Music Video and Library (categories)

Under each artist, optional category folders (omit if unused — hidden in UI):

| `Video/` (A–Z) | `Library/` (A–Z) |
|----------------|------------------|
| Documentaries, Interviews, Live, Movies, Music Videos, Promo Material, Series | Articles, Books, Interviews, Magazines, Reviews, Scans |

Pattern: `{Category}/{date or title folder}/` with flexible filenames (not fixed names like `video.mp4`). Related films/series in other modules appear via the **franchise index**, not portal folders inside `Video/Movies/`.

```
Media/
└── Music/
    └── {Letter}/                 # First letter of artist name (e.g. H, B, #)
        └── {Artist Name}/        # Must match band name in DB (case-insensitive)
            ├── Albums/
            ├── Extended Plays/
            ├── Compilations/
            ├── Remixes/
            ├── Demos/
            ├── Live Albums/
            ├── Soundtracks/
            ├── Singles/
            └── [Artwork]/
                ├── Exclusive/
                ├── Photos/           # `{YYYY}.…, Banner|Landscape|Portrait.jpg`
                ├── Branding/         # Era logos/icons and `Signature - Member Name.png`
                └── Covers/
```

Legacy `Audio/{Category}/` and `Gallery/` layouts remain supported as fallbacks.

**Gallery Photos (banner cards):** release banner backgrounds prefer a **Banner** photo for the release year, then **Landscape** for that year, then the closest **past** era only (never future). Unique photos are preferred before reuse.

**Gallery Branding:** `Logo [1997-2000].png` / `Icon [1998-2017].png`. Optional `Logo [1995-1996] Collapsed.png` is used only on **banner** hover/tap when that era matches the release (or catalog card era) — never a Collapsed logo from a different range. `Signature - Member Name.png` appears over that member’s lineup photo on hover and below their photo in the member modal. On the artist **Gallery → Branding** strip, labels show the date range only (e.g. `1995–1996`); the word “Collapsed” is not shown in the UI.

**Example artist path:**

```
Music/B/Bon Jovi/Audio/Albums/1995.11.21. These Days/...
Music/H/HIM/Audio/Albums/1997.11.03. Greatest Lovesongs Vol. 666/...
```

Folder names are matched case-insensitively. Special characters in DB names (`█` → `'`, `■` → `,`) are normalized when resolving paths.

### Audio categories

| Folder key | Display name |
|------------|--------------|
| `Albums` | Album |
| `Extended Plays` | EP |
| `Compilations` | Compilation |
| `Demos` | Demo |
| `Live Albums` | Live album |
| `Soundtracks` | Soundtrack |
| `Singles` | Single |

---

## Release folder structure

A **release** is one album/EP/single folder, usually date-prefixed:

```
{YYYY}.{MM}.{DD}. {Album Title}/
```

Month/day are optional:

```
1997.11.03. Greatest Lovesongs Vol. 666/
1995. These Days/
```

### Editions

Multiple editions live as **sibling subfolders** inside the release:

```
1997.11.03. Greatest Lovesongs Vol. 666/
├── 1997.11.03. Standard Edition/
│   ├── [Artwork]/
│   ├── 01. Song One.flac
│   └── 02. Song Two.flac
└── 2014.02.14. Deluxe/
    ├── [Artwork]/
    ├── Disc 1/
    │   ├── 01. Song One.flac
    │   └── 02. Song Two.flac
    └── Disc 2/
        ├── 01. Bonus Track.flac
        └── 02. Another Bonus.flac
```

**Edition folder rules** (the word `Edition` is optional):

- **Date-prefixed** sibling folder (e.g. `2014.02.14. Deluxe`, `2025.10.12. Remastered`)
- **Any sibling folder** that contains audio files, disc/side/tape groups, or a `[Artwork]` subfolder — e.g. `Deluxe`, `Remastered`, `Japanese Pressing`
- Name ending in `Edition` still works (e.g. `Standard Edition`, `Deluxe Edition`) but is **not required**
- A folder literally named `Standard Edition` is preferred as the default edition when present; otherwise the earliest date-prefixed edition is used

If audio files sit directly in the release root (no edition subfolders), the release root is scanned as a single edition.

### Discs, sides, and tapes

Multi-disc releases use **group subfolders** inside an edition:

| Pattern | Example | Notes |
|---------|---------|-------|
| Numbered disc | `01. Disc 01/` | Preferred for sorted disc order |
| Loose disc | `Disc 1/`, `Disc 2/` | Also supported |
| Vinyl sides | `01. Side A/`, `02. Side B/` | |
| Vinyl (flat) | `A1. Track.flac`, `A2. …`, `B1. …` in the edition folder | No side subfolders — grouped as Side A / Side B automatically |
| Tapes | `01. Tape 01/`, `01. Cassette 01/` | |

The tracklist UI shows group headers (Disc 1, Disc 2, …) and can assign **per-disc artwork**.

**Per-disc images:** place `Disc 01.png`, `Disc 02.png`, etc. in the edition’s `[Artwork]/` folder.

- Tracks on **Disc 1** use the matching disc image.
- If **Disc 2** has no image, playback falls back to the **standard edition** disc — not Disc 1’s image.

### Box sets

A compilation is labeled **Box set** only when its folder name includes the bracket tag **`[Box Set]`** (case-insensitive):

```
2005.01.14. Debut Box [Box Set]/
├── Album One.lnk          → shortcut to another release folder
├── Album Two.lnk
└── [Artwork]/
```

Compilations **without** `[Box Set]` stay **Compilation**, even if they contain `.lnk` files, loose audio, or multiple editions.

Inside a box set, each `.lnk` shortcut becomes its own **tracklist section**. The app resolves each link by **filename** (order prefix kept, bracket suffixes become `: Edition Name`):

1. Look up the release title across **Studio Albums → EPs → Singles → Compilations → Live Albums** (Demos are never preferred over studio releases)
1. Look up the release title across **Studio Albums → EPs → Singles → Compilations → Live Albums** (Demos / Remixes are never preferred over studio releases)
3. If the link has `[Remastered Edition]` etc., match that edition folder on the found release
4. If nothing matches, the section header still appears (dimmed) with no playable tracks

Compilation folders with `.lnk` files follow the same rules. Local audio files in the compilation folder appear in their own section. `.lnk` targets are **not** scanned twice (no duplicate Standard Edition blocks).

On the artist **Audio → Compilations** tab, when both regular compilations and box sets exist, a sub-bar appears (**RELEASES** / **BOX SETS**) — same pattern as **OFFICIAL** / **UNOFFICIAL** on live albums.

---

## `[Artwork]` folder

Every edition (or release root) should have a **`[Artwork]`** subfolder — name is case-insensitive.

### Expected filenames (stems)

| File stem | Purpose |
|-----------|---------|
| `Cover - Front` | Main cover (playback, cards, gallery) |
| `Cover - Album` | Alternate main cover stem (same role as `Cover - Front`) |
| `Cover - Back` | Back cover (background layers) |
| `Cover - Inner` | Inner sleeve (background layers) |
| `Animation - Album` | Animated album cover (`.mp4`, `.webm`, …); legacy `Cover - Animation` still supported |
| `Canvas - Album` | Spotify-style canvas video |
| `Cover - {Track Title}` | Track-specific static cover (overrides album front on that track) |
| `Animation - {Track Title}` | Track-specific animated cover |
| `Canvas - {Track Title}` | Track-specific canvas video |
| `Disc`, `Disc 01`, `Disc 02`, `Vinyl`, `CD` | Rotating disc art |
| `Logo`, `Icon` | Branding (cover-mode cards / release chrome); also listed under release Gallery **Branding** |
| `Logo - Collapsed` | Wider logo for **banner** release cards (hover/tap); Gallery **Branding** (same as `Logo`, not Artwork) |
| `Photocard - Portrait Front`, etc. | K-pop-style flip cards on the release overview |
| `Photo - Portrait`, `Photo - Landscape`, `Photo - Square`, `Photo - Banner` | Release Gallery **Photos** tab (any `Photo - ` filename). Preferred sizes: Portrait **1440×2560** (9:16), Landscape **2560×1440** (16:9), Square **1440×1440** (1:1), Banner **2560×640** (4:1) — same targets for `Cover - Portrait|Landscape|Banner` |
| `Cover - Banner`, `Cover - Landscape`, `Cover - Portrait` | Wide / portrait card & hero art (preferred Banner **2560×640**, Landscape **2560×1440**, Portrait **1440×2560**) |
| `Wallpaper - Portrait`, `Wallpaper - Landscape` | Photocard backs (VA) or era-gallery backs |
| `Code - Spotify`, `Code - QR` | Spotify / QR codes on the release left panel and Gallery **Branding** (legacy `Spotify` / `QR` / `Spotify - Code` still detected) |
| `Code - Spotify Card`, `Code - QR Card` | Matching code cards; collection checklist shows them as Spotify Card / QR Card |

**Supported image formats:** `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`

**Supported video formats (animation/canvas):** `.mp4`, `.webm`, `.mov`, `.m4v`

If no disc image exists, the app uses `assets/default/disc.png`.

Static UI assets (icons, playlist tiles, default disc/label, genre/decade maps, universe art, people photos, link logos) live under project **`assets/`** (not inside the media library). See **Expected asset filenames** below.

### Expected asset filenames

Place drop-in art under project `assets/` (served via `/api/assets/...`). Examples:

| Folder | Purpose | Filename examples |
|--------|---------|-------------------|
| `assets/labels/` | Record label / studio logos | `BMG.png`, `Intertrack.png`, `universal.png` |
| `assets/links/` | Website / database icons (SVG or PNG) | `spotify.svg`, `reddit.svg`, `Reddit.png`, `link.svg` |
| `assets/people/{Letter}/` | Person photos (cast, lineup) | `Ville Valo.png`, `Ville Valo (mbid-or-id).png`, `Kosmo Kröger.png` |
| `assets/universes/` | Universe hub art | `Wizarding World - Portrait.png`, `Wizarding World - Landscape.png`, `Wizarding World - Banner.png`, `Wizarding World - Logo.png` (also `wizarding-world_portrait.png`, `universe_logo.png`) |
| `assets/genre/` | Genre filter backgrounds | `rock.png`, `metal.png` |
| `assets/decade/` | Decade filter backgrounds | `1990s.png`, `2000s.png` |
| `assets/continent/` | Continent filter backgrounds | `europe.png`, `north-america.png` |
| `assets/playlists/system/` | System playlist tiles | `top-tracks.png`, `live-shows.png`, `live-story.png`, `most-played.png` |
| `assets/playlists/users/` | User playlist covers | `{playlist_id}.jpg` / `.png` (uploads) |
| `assets/default/` | Fallbacks | `disc.png`, `label.png`, `placeholder - portrait.png` |
| `assets/subgenre/` | Optional subgenre tiles | `{slug}.png` (optional; empty folder is fine) |

**People disambiguation:** when two people share a name, use parentheses with MusicBrainz id / TMDb id / internal id:

```
assets/people/V/Ville Valo.png
assets/people/V/Ville Valo (a3cb23bd-…).png
```

Legacy `name-slug--id.png` stems still resolve if present.

**Universes** also accept files under `Media/Universes/` with the same naming patterns.

**Link logos:** `assets/links/` is the single source (PNG uploads and SVG catalog icons). Do not rely on `frontend/public/assets/links` or `frontend/dist/assets/links`.

### Data caches (`data/`)

Runtime caches and small overrides live under `data/` as JSON (or images). They are **not** your media library. Safe to delete cache folders anytime — the app regenerates them on demand:

| Folder | Kind | Notes |
|--------|------|--------|
| `overview_cache/` | Cache | Band overview snapshots; regenerate on next visit |
| `media_index/` | Cache | Audio/media scan indexes; regenerates on rescan |
| `lyrics_cache/` | Cache | Fetched lyrics (LRCLIB); regenerates when lyrics are opened/fetched |
| `setlist_cache/` | Cache | setlist.fm payloads (~24h TTL) |
| `release_mb_cache/` | Cache | MusicBrainz release lookups |
| `franchise_index/` | Cache | Cross-module franchise index (`index.json`) |
| `quiz_scores/` | Persistent per-profile | Quiz best scores — keep if you care about scores |
| `release_overrides/` / `media_item_overrides/` | Manual overrides | Keep unless you want to discard edits |
| `backups/` | Backups | Keep if you rely on them |

User playlist cover uploads live under **`assets/playlists/users/`** (not `data/`). You can delete empty `data/playlist_covers/` after migrating any leftover images there.

Prefer deleting whole cache folders rather than picking files. Scores/overrides/uploads are the ones to preserve.

### Release overview photocards

Photocards on the release **Overview** tab resolve in this order:

1. **Dedicated** `Photocard - …` stems in `[Artwork]`
2. **Various Artists only:** `Photo - …` fronts with `Wallpaper - …` backs (wallpaper-only if no photos)
3. **Other artists:** era-matched **gallery** photos (portrait + landscape)
4. **Last resort:** `Cover - Front` / `Cover - Back` as a **single** square-corner flip card when nothing else is available

Layout: description on the left, photocards on the right; **lineup** sits below the description in a glass panel (same as releases with singles).

### Lyrics

Synced lyrics (`.lrc`) are resolved in this order:

1. **Database** — `track_overrides` table (`troLyricsLrc` / `troLyricsPlain`), keyed by `play_path`
2. Next to the audio file (`Song.flac` → `Song.lrc`)
3. `[Artwork]/Lyrics/{same stem as audio}.lrc`

Example (legacy file layout):

```
[Artwork]/Lyrics/01. Wicked Game.lrc
```

Fetched or edited lyrics are stored in the database so they stay with the track without extra folders.

**In the app:**

- **Synced** / **Not synced** badges in the lyrics view show whether timestamped LRC is available.
- Synced lyrics highlight the active line and auto-scroll during playback.
- The same song title on different editions of one release shares synced LRC (opening or playing any edition uses lyrics stored for that title).
- Admins: **Track data → Fetch lyrics** bulk-fetches synced LRC from [LRCLIB](https://lrclib.net); **Set lyrics** uploads `.lrc` files per song (applies to every edition of that title on the release). Clicking **Not synced** (admin only) opens the same Set lyrics modal.
- Plain-text edits keep existing synced LRC unless you replace it via Set lyrics or a new upload.

### Official videos (YouTube)

YouTube links are stored in **`track_overrides`** (`troYoutubeUrl`), keyed by `play_path`. Resolution order:

1. Database override for that `play_path`
2. Legacy `[Artwork]/YouTube.txt` (or similar) beside the track
3. `tracks.traVideo` in the database (matched by title)
4. Single inheritance — if the album track shares a title with a file under `Audio/Singles/`, the single’s link may apply

Admins can bulk-fetch official videos from MusicBrainz (**Track data → Get videos**) or set links manually (**Set video**). Playback opens YouTube in a new tab (autoplay) and pauses local audio.

### Write file tags (admin)

Embed ID3/Vorbis/MP4 metadata into **local audio files** on disk from release and track data (**Track data → Write file tags** on a release page).

**Always written:** title, artist, album artist, album, year, track number, disc number, genre.

**Tag rules (defaults in the preview table, all editable before write):**

- **Title** — bracket suffixes from filenames become parentheses, e.g. `Wicked Game [Chris Isaak cover]` → `Wicked Game (Chris Isaak cover)`. `feat.` tags are omitted from the title.
- **Artist** — album artist plus featured guests, e.g. `HIM feat. Sanna-June Hyde`.
- **Album** — release title only for **Standard Edition** or when the edition name matches the album title (date prefixes on edition folders are stripped). Non-standard editions append `: Edition Name` without the folder date, e.g. `Greatest Lovesongs Vol. 666: Remastered Edition`.
- **Writers** — pre-filled from track credits; editable per row and embedded as composer tags when present.
- **Lyrics** — optional per track (checked by default when lyrics exist in the app); sourced from DB / shared release LRC / sidecar `.lrc` files.
- **Cover art** — optional global embed; click the cover thumbnail to pick an image (native file dialog opens in the release `[Artwork]` folder, defaulting to **Cover - Front**).

**Table controls:**

- Left checkbox per row — include or skip that file on write (checked by default).
- Only **direct audio tracks** from the release tracklist are listed (`.lnk` shortcuts and **B-sides** sections are excluded — tag B-side files from their single release page).
- **Write file tags** is available on tablet and desktop only (hidden on phones).

**Supported write formats:** `.mp3`, `.flac`, `.ogg`, `.opus`, `.m4a`, `.mp4`, `.aac` (via Mutagen).

---

## Audio file naming

### Track number prefix

Use a numeric prefix for track order:

```
01. Blaze of Glory.flac
02. This Ain't a Love Song.flac
10. Something Else.flac
```

The prefix (`01. `) is stripped for **display title** and matching. Without a prefix, files are ordered alphabetically and numbered sequentially.

**Vinyl side prefixes** (`A1. `, `B2. `, … `Z10. `) are also stripped for display titles (tracklist, left panel, song quiz). They still define side grouping and per-side track order when files sit flat in an edition folder.

### Supported audio formats

`.mp3` · `.flac` · `.wav` · `.wma` · `.aac`

### `.lnk` shortcuts

Windows `.lnk` files may point to audio elsewhere (useful for box sets or shared tracks). The resolver follows the link target.

---

## Bracket suffixes `[...]`

Tags after the title in **square brackets** drive playlists, version detection, and UI labels. Separate multiple tags with **`;`**.

```
02. This Ain't a Love Song [Live].flac
03. Always [Acoustic].flac
04. Bed of Roses [Remix; feat. DJ Example].flac
```

### Version / playlist tags

Recognized for **system playlists** and **alternate versions**:

| Tag | Effect |
|-----|--------|
| `Acoustic` | Acoustic playlist / version label |
| `Remix`, `Mix` | Remixes playlist (substring match on tag text) |
| `Live` | Live version |
| `Radio edit`, `Extended edit`, … | Treated like versions (shown under release date in the track panel) |
| `Demo` | Demos playlist |
| `Instrumental` | Instrumentals playlist |
| `B-Side`, `B Side` | B-sides playlist |
| `Bonus` | Bonus tracks playlist |
| `Cover` | Covers playlist (or `Artist Name cover`) |
| `A Cappella` | A cappella playlist |
| `Tribute` | Tributes playlist |
| `feat. Artist` | Features playlist (own library) |
| `with Artist` | Appearances on other artists’ releases |

**Edition-only tags** (no bracket tag required):

| Source | Playlist |
|--------|----------|
| Tracks in non-standard editions not on the standard edition | **Bonus Tracks** |
| Non-A-side files under `Audio/Singles/` | **B-Sides** |
| A-side singles whose title is not on any album/EP/compilation/soundtrack/live album | **Standalones** |

**Cross-library playlists:**

| Playlist | Rule |
|----------|------|
| **Appearances** | Other artists’ files whose `[…]` tags mention the band (incl. `feat.` / `with`) |
| **Collaborations** | Appearances where the band is explicitly featured (`feat. …`) |
| **Writing Credits** | Tracks on other artists/projects credited to band members (incl. solo monikers linked via lineup) |
| **Most Played** | Local tracks sorted by play count for the current profile |
| **Top Tracks** | From `bndTop100` / `bndTopTracks` matched to local files |
| **Setlists** | setlist.fm (requires MusicBrainz ID + API key); year/show picker when opening |
| **Live Story** | One live `[Live at …]` / `[Live in …]` match per studio track across the discography; grouped by original release; card hidden when no matches exist |

Live Story description on the playlist page: **Live versions of {Artist}'s records.** Section headers collapse/expand (accordion); playback auto-opens the section for the current track.

Opening a system playlist shows a **tracklist-only page** (release-style left panel + track list; no Overview/Gallery tabs). Preferred route: `/music/{Artist}/audio/playlist/{slug}` (legacy `/music/artist/{id}/…` still works).

Default playlist card art lives in `assets/playlists/system/{slug}.png` (512×512 gradient tiles served at `/api/assets/playlists/system/{slug}`). User playlist covers upload to `assets/playlists/users/`. Regenerate or add system covers when introducing new playlist slugs.

---

## URL routing

The UI uses `history.pushState` (no React Router). **Leaf segments use stable IDs** (`film_…`, `book_…`, show/subseries ids, numeric `bandId`, release hashes). Title slugs in the path are still parsed for bookmarks but are no longer written on navigation. Franchise hubs keep the franchise folder key (e.g. `dragon ball`).

| Area | Example URL | Notes |
|------|-------------|--------|
| Artist | `/music/4/overview/about` | Numeric band id (name slugs still parse) |
| Audio release | `/music/4/audio/rel_…` | Release hash id |
| Video / library item | `/music/4/video/vid_…` | Media item id |
| Franchise hub | `/franchise/dragon%20ball/overview/about` | Shared franchise key |
| Universe | `/universe/wizarding%20world/overview/about` | Name slug or numeric id |
| Series show | `/series/dragon%20ball/show_…/overview/about` | Stable subseries id |
| Film | `/movies/dragon%20ball/film_9a31d741e235/overview/about` | Stable `film_` hash |
| Book volume | `/books/dragon%20ball/book_…/overview/about` | Stable `book_` hash |

Opening a music **Video** card that lives under `Movies/…` resolves the folder path via `/api/movies/resolve` so the film URL uses the correct `film_` id immediately. See `frontend/src/openMediaFromPath.ts`, `routeSlug.ts`, `routeResolve.ts`, and the `*Route.ts` modules.

---

## Series / Movies / Books (shared behaviors)

- **Staff roles** — canonical list in DB (`staff_roles`, seeded on startup): each role is **Original**, **Dub**, or **Hybrid**. Staff rows filter by selected language; the same person merges into one circle with roles comma-separated (A–Z). Suggest API: `GET /api/series/staff-roles`.
- **Distributed by** — left panel uses Studio / Dub Studio / Publisher from staff when present (language-aware); falls back to about-field publishers.
- **More Series / More Movies / More Books** — sibling leaves of the same franchise, sorted by release date.
- **Artist Series tab** — opens the Series module for `Series/…` folders (not the video media-item page).
- **Back navigation** — franchise → leaf returns to the franchise hub; Best Series / Best Movies opened from Home return to Home.

### Language adaptations

Link a translated title to its original song:

```
Como Yo Nadie Te Ha Amado [Spanish; of This Ain't a Love Song].flac
```

| Tag | Effect |
|-----|--------|
| `Spanish`, `French`, `German`, … | Shown as “Spanish Version”, etc. |
| `of {Original Title}` | Links to the original — appears in **Versions** for both songs |

**Versions** are also matched by:

- Same normalized title (brackets stripped)
- `traAltName` in the database (if populated)

### Folder / album bracket tags

Album or single **folder names** may also carry brackets:

```
2020.01.01. Some Album [by Original Artist; unofficial]
```

| Tag | Meaning |
|-----|---------|
| `by Artist` | Tribute / source artist |
| `with Artist` | Split or collaboration context |
| `unofficial` | Marked unofficial — artist Audio tab shows an **OFFICIAL** / **UNOFFICIAL** sub-bar for that category |
| `box set` | Marks a compilation as a **box set** (see above) |
| `of Title` | Work linkage (same as track-level) |

Bracket suffixes are **removed from displayed titles** (release cards, type lines, **Taken from …**, box-set edition labels, etc.). Tags still drive filtering and metadata.

---

## Singles and B-sides

Singles live under:

```
Music/{Letter}/{Artist}/Audio/Singles/{Parent Album or Era}/
└── {YYYY}.{MM}.{DD}. {Single Title}/
    ├── 1998.02.03. Standard Edition/    # optional dated edition
    │   ├── [Artwork]/
    │   └── 01. Track.flac
    └── 2025.10.12. Deluxe Edition/       # another edition with its own date
        ├── [Artwork]/
        └── 01. Track.flac
```

When a single is tied to an album, its tracks can appear under a **B-sides** section on the parent release tracklist.

- B-side tracks are numbered **1, 2, 3…** within each single group (filename prefixes are not shown as track numbers).
- Each **single edition** keeps its own release date; the left panel shows the date for the edition actually playing.
- While a B-side plays, the left panel shows **Taken from the {Single Title} single** (or **{Single}: {Edition} single** when editions differ). The title is clickable and opens that single in-app — same pattern as **Versions → Taken from {release}**.

**Playback artwork:** if an album track shares a title with a single, playback may use the single’s `[Artwork]` (e.g. `Wicked Game` on an album → single cover).

**Track-specific `[Artwork]`** (when not playing from a single edition):

1. `Cover - {Track Title}` — static cover (top tracks, tracklist thumbnails, playback)
2. `Animation - {Track Title}` — animated cover; if missing but a track cover exists, album `Animation - Album` is suppressed
3. `Canvas - {Track Title}` — canvas video; same suppression rule as animation

Album defaults: `Cover - Front` / `Cover - Album`, `Animation - Album` (legacy `Cover - Animation` still read), `Canvas - Album`.

---

## Music module features

- **Manage Artists → Add artist** — searches MusicBrainz, estimates import time, then creates the artist letter/root tree and every official release-group folder (all singles, no cap). Albums, compilations, and live albums get numbered disc folders when MusicBrainz reports multiple media. Existing local artist folders are never modified; Various Artists receives only the empty category/artwork skeleton. Scaffolds also include a sample **Tours/** tree and optional **User guide.txt** (database-backed template covering Tours layout; safe to delete). The hamburger item is labeled **My artists**.
- **Home dashboard** — recent plays, shortcuts; **Adaptive** theme (image-sampled colors on artist/franchise/film pages) and cover-based sampling while a track plays (restores on pause/stop; menu theme choice is remembered)
- **Artist page** — bio, lineup, discography, singles, **system playlists** (Audio tab), **Video** / **Library** / **Tours** tabs when those folders exist under the artist (same level as `Audio` / `Gallery`) — portrait cards with Audio-style hover dates; flat folders/shortcuts or Pattern A categories are auto-detected. Item pages reuse the release chrome (cover + disc, Overview / Videos|Volumes tabs, numbered rows with optional date + duration). A library item with a single PDF opens in a new tab. Gallery, word cloud, quizzes (song quiz strips vinyl prefixes like the tracklist). **Tours** — concert folders under `Tours/`; clicking a tour opens a **dedicated show page** (Overview / Promo / Setlist / Gallery / Souvenirs; desktop Poster hero, mobile-portrait Banner), setlist.fm match, opener `[By …]` tours; new artists get a sample Tours tree + User guide section. Home **EVENTS** browses all attended shows (act toggle, Portrait→List layouts, year + subgenre filters, tour/era branding on hover). System playlist **Live shows** groups setlist tracks by show (flat toggle). Layout: [docs/media_library_layout.md](docs/media_library_layout.md#tours--peer-of-video--library).
- **Catalog & release card layouts** — Catalog/Related cards: **Landscape / Portrait / Banner / Icons** (desktop: hover the layout control to open options; phone: tap). Artist Audio/Video/Library: **Cover** or **Banner** (era photo background; hover/tap shows cover + release logo / era icon+logo + full date). Banner era logos use a matching-era **Collapsed** artist logo when present (skipped on **mobile portrait**); release `[Artwork]/Logo - Collapsed` is shown larger on banner hover. External source artists (e.g. *By Various Artists*) replace the page artist’s era branding on the banner. On phones, **Cover** and **Banner** both use first-tap reveal / second-tap open.
- **Artist links** — edit-link modal shows a square logo preview aligned to the right of the Auto-detect / Catalog / Upload options (preview height matches that column, including the catalog dropdown when open)
- **Release page** — unified tracklist across editions + B-sides, cover/disc/canvas playback, gallery (**Artwork** / **Photos** / **Branding**), credits, lyrics, versions; left panel release date follows the playing track’s edition. Gallery **Photos** lists `[Artwork]` files named `Photo - …`. **Branding** lists logos, photocards, and `Code - Spotify` / `Code - QR`.
- **Per-track playback art** — cover, disc, canvas, and background from the track’s source `[Artwork]` (track-specific stems override album animation/canvas); edition `Logo.png` in the top bar when applicable
- **Top tracks & tracklist covers** — single edition → `Cover - {title}` in `[Artwork]` → album front; singles matched by title under `Audio/Singles/`
- **Writer links** — “Written by” names open in-app when the artist has a local folder, matching **band aliases** (`bndOtherNames`, e.g. Ville Valo → VV)
- **Themes** — **Adaptive** (default on content pages: colors sampled from page art; choice persists across refresh) plus Dark/Light/Midnight/Ember/Ocean/Custom presets. Picking a preset pins it until you choose Adaptive again. Playback temporarily overrides with the playing track’s cover art.
- **Switch media** — hamburger menu (all pages except Hub home): **Switch media** → Music / Series / Movies / Books / Games / Files / … jumps to that module’s home.
- **Files** — `Files/{Tab}/[Nested]/` browse; admin Manage Files (tabs/folders), rename/move/copy/delete, multi-select batch actions, and upload into the active tab (or nested subfolder when filtered).
- **Aliases & overrides** — Setup menu: merge franchise folder names and add link/exclude edges (DB-backed; rebuilds Related index on save).
- **Track actions** — Lyrics, Versions, Add to playlist, and YouTube (when a link exists) above the player bar
- **Versions panel** — acoustic/live/remix/**edit** plus language adaptations via `of` tags; playing a version from another release shows **Taken from {release}** in the left panel (clickable in-app navigation)
- **Lyrics** — inline synced LRC with active-line highlight and auto-scroll; **Synced** / **Not synced** badges; admin fetch (LRCLIB), `.lrc` upload (**Set lyrics**), and plain edit (preserves existing LRC); stored in DB via `track_overrides`
- **YouTube** — per-track official video links in DB (multiple URLs per track supported); bulk fetch, manual set, picker when several exist, open in new tab with autoplay
- **Collections (media inventories)** — Music **COLLECTIONS** tab surfaces **Records** (owned editions: list / cover / banner / **shelf**, filters, Excel import/export) and **Merch** (Souvenirs gallery; Excel export) as HobbyStack **Media** collections when each has items; subbar when both exist. **Shelf** stands LP / 7" / 10" editions as spines (pull sleeve, then open). **Add to collection** on release tracklist editions; checklist of Cover / Photo / Photocards / Codes / Media / Branding (labels drop the group prefix, so `Code - Spotify` shows as Spotify). Preferred code artwork filenames: `Code - Spotify`, `Code - Spotify Card`, `Code - QR`, `Code - QR Card` (legacy `Spotify - *` / `QR - *` still detected). Genres in the add modal match the release page, not the artist’s full genre list. Movies / Series / Books / Games get a **COLLECTIONS** tab with **Physical** when you mark leaves Owned (Books also Signed); Excel import/export of folder paths; Owned on a leaf ensures the Physical card.
- **Playlists** — user playlists (`plaType` 200) + **artist system playlists** scanned from disk (suffix tags, singles, editions, cross-library, play counts); alphabetical grid under **Music → Playlists** (`/music/playlists`); add-to-playlist modal on release pages; **Add playlist** from the hamburger menu on the Playlists grid (create local playlist with optional cover, or **Import from file** / CSV snapshot; Spotify Premium import stays available via OAuth return, not on the create flow)
- **User playlist pages** — Ballads-style layout with artist, album, and year in evenly spaced columns on each row; unavailable tracks (Spotify/CSV imports), YouTube links, and **Find in disk** for unmatched files; click the cover to replace artwork (Most Played and snapshot imports without a custom cover use a default disc-only layout until you add a cover). Hamburger **Edit playlist** toggles reorder (drag-and-drop) and library search for local lists, or per-track genre/label fields for **snapshot** playlists, plus inline edit of name, description, and cover. CSV snapshot playlists also get **Refresh Playlist** (CSV filename must match the playlist name; checkbox: **Add new songs only** vs **Overwriting playlist**). Hamburger **Delete playlist** removes user-created/local/snapshot playlists (not **Most Played**).
- **Snapshot playlists (Spotify/CSV)** — filter bar (**All Artists** / **All Genres**) and sort (original order, artist/album/year, audio features); disk filenames with `[By …; feat. …]` credits prefer that credit for the artist column and strip it from the title. **Length/Duration** sort uses on-disk (or snapshot) length for matched tracks only; unmatched rows (YouTube / Find in disk) cluster at the opposite end when you toggle ascending/descending. On **mobile portrait**, filters sit on two rows (artists+genres, then sort+reset) and the tracklist shows **# / Title** (artist under the title) **/ Length** only — rows are denser, YouTube / Find in disk stack vertically in Length, and the Length header/sort chevron stay inside the column; Artist, Album, and Year remain available as sort options.
- **Spotify import** — per-profile OAuth; credentials read from `apiauth` (or env); browse owned/collaborative playlists after connect; imports a snapshot matched to your library by title/artist/album/year (bracket and parenthetical suffixes accepted); unmatched tracks stored as unavailable until added to disk
- **Song quiz** — audio stops on score screen; page audio cleared when entering quiz; writer/artist name resolution uses same alias rules as release credits
- **Release admin menu** — Track data (**Fetch lyrics**, **Set lyrics**, **Fetch videos**, **Set Official Videos**, **Write file tags**), Edit release (About, metadata, description), styled modals with inner-only scrollbars
- **Search** — in-library media search per artist
- **Playback** — play logging, auto-advance to next track, stream via local file or media server

### Mobile landscape (phones, ≤900px width)

Phone **landscape** uses dedicated layouts (`usePhoneLayout`, scoped CSS classes). Portrait, tablet, and desktop layouts are unchanged.

- **Home** — listening streak strip + **Wrapped** year recap (dated plays from today onward); horizontally scrolling dashboard panes (10 items); On Repeat auto-scrolls to the active track
- **Artist** — lineup and audio discography five per row; gallery five columns; scrollable About tab with beat-reactive photo glow; member modal uses side-by-side photo and info
- **Release** — split tracklist and track panel; scrollable panels; cover, disc, and canvas playback in the left panel when a track is playing; gallery sub-bars and full-width five-column photo grid

### Track overrides (`track_overrides`)

Per-track data keyed by **`play_path`** (stable across renames if path unchanged):

| Column | Purpose |
|--------|---------|
| `troPlayPath` | Primary key — relative path to audio file |
| `troYoutubeUrl` | Official video URL or video ID |
| `troLyricsLrc` | Synced lyrics (LRC text) |
| `troLyricsPlain` | Plain lyrics fallback |

Created automatically on schema migrate. Prefer DB storage over `[Artwork]` subfolders for lyrics and YouTube links going forward.

---

## Building for production

```powershell
cd frontend
npm run build
```

Then `python run.py` serves the built UI from `frontend/dist` at port 8766.

---

## API overview

| Area | Prefix |
|------|--------|
| Auth / profiles | `/api/auth` |
| Settings | `/api/settings` |
| Music | `/api/music` |
| Spotify (OAuth, import) | `/api/spotify` |
| Playback / stream / lyrics | `/api/music/play`, `/stream`, `/lyrics` |
| Track YouTube (get/set/fetch) | `/api/music/youtube`, `.../youtube/fetch` |
| Write file tags (admin) | `POST /api/music/bands/{id}/releases/{id}/write-file-tags` (+ `pick-cover`, `cover-preview`) |
| Series | `/api/series` (incl. `GET /staff-roles`) |
| Movies / Books / Games | `/api/movies`, `/api/books`, `/api/games` |
| Universes | `/api/universes` |
| Import | `/api/import` |
| Folder sync | `/api/sync` |

CORS is configured for local Vite dev (`5174`) and RecordStack (`8000` / `8765`).

---

## Common issues

### Artist or release not found

- Artist folder name must match `bands.bnd_name` in the database (case-insensitive).
- Run folder sync: `POST /api/sync/folders` to link new folders to MusicBrainz IDs.
- Ensure **media root** in Settings points at the correct drive/path.

### Wrong cover, disc, or canvas

- Check `[Artwork]` filenames match expected stems (`Cover - Front`, not `front.jpg`).
- For multi-disc editions, use `Disc 01.png`, `Disc 02.png`. Missing disc images fall back to standard edition.
- Per-track playback uses the **edition/single** that owns the file; verify folder placement.

### Track order wrong

- Add `01.`, `02.`, … prefixes to file names.
- Disc/side subfolders must use recognized naming (`Disc 1`, `01. Disc 01`, …), or use flat vinyl names (`A1.`, `B1.`, …).

### Versions not linking

- Acoustic/live/remix: same base title + bracket tag, e.g. `Song [Live]`.
- Language versions: use `of Original Title` in brackets on the translated file.
- Optional: set `traAltName` in the database to the canonical title.

### Lyrics missing

- Place `.lrc` beside the audio file or under `[Artwork]/Lyrics/` with the **full audio stem** as the filename.
- Bracket suffixes in the filename are kept for LRC lookup variants.

### API port already in use

```powershell
# Windows — free port 8766 then restart
$p = (Get-NetTCPConnection -LocalPort 8766 -State Listen).OwningProcess | Select-Object -Unique
$p | ForEach-Object { Stop-Process -Id $_ -Force }
python run.py --no-browser
```

### Spotify import fails or shows “session expired”

1. Create an app at [developer.spotify.com](https://developer.spotify.com/dashboard) and add a **Redirect URI**:
   - Dev: `http://127.0.0.1:8766/api/spotify/auth/callback` (use `127.0.0.1`, not `localhost`)
   - Production (single host): same path on your API origin
2. Store **Client ID** and **Client Secret** in the database (`apiauth`, service name `Spotify`) or set `MYSTACK_SPOTIFY_CLIENT_ID` / `MYSTACK_SPOTIFY_CLIENT_SECRET`.
3. After OAuth, the app returns to **`/music/playlists?spotify=ready`** with the Add playlist modal open on the Spotify tab — not the profile picker. Keep the API running through the redirect (OAuth state is in memory until the callback completes).
4. **Connect Spotify** does not clear an existing session unless you choose **Not you?** (force re-login). If you see “Session expired”, click Connect again or use **Not you?** to pick another account.
5. On a NAS or split UI/API setup, set `MYSTACK_PUBLIC_URL` to the URL where users open the web UI.

---

## RecordStack

MyStack shares DNA with **RecordStack** (compatible stack, cross-origin API calls). They can run side by side on different ports.

---

## License / legacy

Metadata and schema originate from the MediaBinger / DataBinger project (`data/databinger.sql`). MyStack is a clean-room UI and API rewrite on top of that data plus your on-disk library layout.
