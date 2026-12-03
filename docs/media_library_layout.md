# Media library layout

Canonical on-disk layout for MyStack. All paths are relative to **media root** (`MYSTACK_MEDIA_ROOT`).

**Related:** [Franchise index design](./franchise_index.md) — how cross-module “Related media” is discovered without manual portal files.

---

## Top-level modules

```
Media/
├── Music/{Letter}/{Artist}/       ← artist-centric (bands, composers, VA)
├── Movies/{Letter}/{Work}/        ← film franchises & standalone films
├── Series/{Letter}/{Franchise}/   ← TV / franchise hub (optional subseries)
├── Books/{Letter}/{Work}/         ← publications (manga volumes, editions)
├── Games/{Platform}/{Letter}/{Franchise}/   ← platform-first, then franchise
├── Files/{Tab}/[Nested]/…        ← misc documents (FileStack; not franchises)
└── Hobbies/{Collection}/          ← HobbyStack collections (DB + on-disk art)
```

HobbyStack **collections** are profile DB rows; on-disk art lives under `Hobbies/{Collection}/` (sibling of Music/Movies/…). Creating a collection creates that folder (+ `desktop.ini`). Files inside:

| File | Role |
|------|------|
| `Cover.*` | Square hub tile + universal fallback for other orientations; also drives `folder.ico` (preferred **1440×1440**, 1:1) |
| `Icon.*` | Collection mark (title + hub hover / Icons layout) |
| `Logo.*` | Wordmark (replaces title text when set) |
| `Landscape.*` | Page background when the collection tab is open (blurred/darkened); also landscape hub cards (preferred **2560×1440**, 16:9) |
| `Banner.*` | Banner hub card art (falls back to Cover; preferred **2560×640**, 4:1) |
| `Portrait.*` | Portrait hub card art (falls back to Cover; preferred **1440×2560**, 9:16) |
| `{Item}.*` | Per-item images / PDFs (no collection-name prefix) |
| `desktop.ini` / `folder.ico` | Explorer customization (module root uses `assets/icons/Hobbies.png`) |

**Local / Media / Linked:** New hobby collections default to **Local** (item table + optional Limited meta/columns). **Media** collections (`preset=media`) are inventories owned by HobbyStack but surfaced inside a media module’s **COLLECTIONS** tab — Music **Records** / **Merch**, and Movies/Series/Books/Games **Physical** (backed by leaf owned/signed markers until a unified item store). Empty media collections are not auto-created; Records/Merch/Physical appear when the profile has items. **Linked** remains a hub-tile deep-link to another module tab (legacy Music Collection/Merch links migrate to Media). Private Media/Linked require NSFW unlock (`mystacknsfw`). Home tabs and the Hobbies module itself are not linkable. Editing a hub card (hover pencil) updates name + art.

PDF links prefer `Hobbies/{Collection}/{Stem}.pdf`, then fall back to a Books library match by Theme/year when present.

| Tier | Rule |
|------|------|
| **`{Letter}`** | First letter of the **grouping title** (artist, work, franchise, or game title). Use `#` for non-alpha. |
| **Item folders** | `{YYYY.MM.DD}. {Title}` or `{YYYY}. {Title}`; bracket tags optional. |
| **Filenames** | Flexible — numeric prefix (`01.`), date prefix, vinyl side (`A1.`), or title as filename (same rules as Audio). |
| **`[Artwork]`** | Franchise-level Series logos/badges; Music/Movies/Books/Games item art. Subseries prefer `Gallery/Covers` + `Gallery/Branding` (`Gallery/Renders` remains a fallback). Not at the letter tier. |
| **Categories** | Subfolders under legacy `Video/` and `Library/` (**Music only**). Music videos live beside audio (see below). Omit unused categories. |
| **`Extras/` / `[Extras]`** | **Series only** — openings/endings/promo videos under a show. Do **not** nest other modules’ catalogs as extras. |

---

## Music — `Music/{Letter}/{Artist}/`

### Audio

Preferred layout: release categories directly under the artist folder:

`Albums`, `Extended Plays`, `Compilations`, `Remixes`, `Demos`, `Live Albums`, `Soundtracks`, `Singles`

Legacy `Audio/{Category}/` trees are still scanned as a fallback.

Portals: compilation `.lnk` / `.path` / symlinks (resolved via `resolve_media_entry()` in `media_paths_util.py`).

### Format versions (CD / LP / Digital / …)

When a release or edition exists on multiple formats, use sibling format folders (≥2). Do **not** put `[Artwork]` on the parent of the set — each version has its own `[Artwork]`.

```
Albums/1997.11.03. Greatest Lovesongs Vol. 666/
└── 2025.10.12. Remastered Edition/
    ├── 2025.10.12. CD/
    ├── 2025.10.12. CD - MiniDisc/
    ├── 2025.10.12. Digital/
    └── 2025.10.12. LP - Black/
```

Recognized cores (after date / `01.` strip): `CD`, `SACD`, `MiniDisc`/`MD`, `Flexi`, `Digital`, `USB`, `LP`/`Vinyl`, `Cassette`/`Tape`, `DVD`, `Blu-ray`, `VHS` (plus `Format - Variant`). Tabs: CD family → Digital → LP → Cassette → DVD → Blu-ray → VHS. Catalog covers prefer the **CD** version. A single format folder alone is not a version set.

### Music videos (beside audio)

Official / promo music videos live **next to the audio files** in the same leaf (edition / format folder), not under a separate `Video/Music Videos` tree.

| Rule | Detail |
|------|--------|
| **Prefer single** | If the song has a Singles folder, put the MV there (any edition that contains the matching file). |
| **Else release leaf** | Same folder as the track on the album/EP/… you’re viewing (including CD/LP/Digital format leaves). |
| **Filename** | `{NN}. {Title}.ext` (track number optional, sorting/display only) or `{Title}.ext`. |
| **Versions** | Optional bracket label: `05. Wicked Game [Official].mp4`, `[Director's Cut]`, `[Live]`, `[Version 1]`, … — used as the video picker label. |
| **Match** | Title match ignores bracket suffixes on both audio and video. |
| **Release tracklist** | Matching MVs are **not** listed as rows; they attach to the track’s video control. Other videos in the folder (docs, promo clips, etc.) whose titles do **not** match a track remain as extra rows. |
| **Web URLs** | Stored per track in the DB (any http(s) URL, not YouTube-only). Local file preferred when both exist. |
| **Artwork** | Use the single/album `[Artwork]` — no separate MV art required. |

```
Music/H/HIM/Singles/1997.11.03. Greatest Lovesongs Vol. 666/
└── 1998.02.03. Wicked Game/
    └── 1998.02.03. Standard Edition/
        ├── 05. Wicked Game.mp3
        └── 05. Wicked Game [Official].mp4

Music/H/HIM/Albums/1997.11.03. Greatest Lovesongs Vol. 666/
└── 1997.11.03. Standard Edition/
    ├── 05. Wicked Game.mp3          ← if no single, MV sits here too
    └── 05. Wicked Game.mp4
```

Standalone singles (`Singles/1998.02.03. Wicked Game/…`) use the same filename rules inside their leaf.

**Artist Music Videos playlist:** one row per local file; web-only rows when no local for that title; local + web → one local row with a web open control (picker if multiple URLs). Disc icon marks local files.

### Video — legacy Pattern A (optional)

Legacy `Music/{Letter}/{Artist}/Video/{Category}/` folders are still listed if present (Documentaries, Interviews, Live, Movies, Promo Material, Series). **Music Videos** as a Video category is retired — use the beside-audio layout above. Prefer the **Movies** / **Series** modules (and Related media) for full documentaries and concerts when not stored beside a release.

### Library — Pattern A (category → item)

Categories sorted **A–Z** (only folders that exist are shown):

| Category | Content |
|----------|---------|
| **Articles** | Clippings, saved web articles |
| **Books** | Ephemera; **catalog** lives in `Books/` module (franchise index links both) |
| **Interviews** | Transcripts, text interviews |
| **Magazines** | Feature scans (non-catalog) |
| **Reviews** | Press reviews |
| **Scans** | Tickets, passes, flyers |

```
Music/H/HIM/Library/
├── Articles/2007.03. Kerrang feature/
│   └── 2007.03.15. Kerrang - HIM article.pdf
├── Interviews/2010.01.10. Loudwire transcript/
│   └── 01. Transcript.pdf
└── Scans/2005. Summer tour pass/
    └── pass front.jpg
```

### Gallery

`[Artwork]/Gallery/`, `[Artwork]/Branding/`, `[Artwork]/Covers/` — see README.
Release/edition `[Artwork]/Photo - {Banner|Landscape|Portrait|Square}` supply heroes and Promo.
Preferred source sizes (UI scales to the ratio): **Banner 2560×640** (4:1), **Landscape 2560×1440** (16:9), **Portrait 1440×2560** (9:16), **Square 1440×1440** (1:1). Same targets apply to `Cover - Banner|Landscape|Portrait` and HobbyStack `Banner.*` / `Landscape.*` / `Portrait.*` / `Cover.*`.
Legacy `Gallery/Logos/` remains readable, but new artist scaffolds use Branding.
`[Artwork]/Photos` is ignored (hard cut — rename to Gallery on disk).

### Tours — peer of Video / Library

Concert tours you attended. Folder-gated **Tours** tab on the artist page (same chrome as Video / Library). Clicking a tour opens a **dedicated show page** (release-style chrome — not embedded in the artist tab). Desktop hero = show **Poster**; mobile portrait hero = **Banner**.

```
Music/{Letter}/{Artist}/Tours/
├── {YYYY.MM.DD}. {Tour Title}/                 ← tour start date
│   ├── [Artwork]/                             ← tour promo (Poster, Banner, Logo, Album - *, Photo.*)
│   │   ├── Poster.jpg                          ← tour-grid cover
│   │   ├── Poster - Alt.jpg                    ← extra posters
│   │   ├── Banner.jpg
│   │   ├── Logo.png                            ← EVENTS Logos layout + card hover
│   │   └── Album - Greatest Lovesongs Vol. 666.jpg   ← supported release cover
│   └── {YYYY.MM.DD}. {Country}, {City}. {Venue}/
│       ├── Promo/                              ← Poster, Thumbnail, Banner, Playlist,
│       │                                         Trailer - {Promoter}.mp4, Teaser - *.mp4,
│       │                                         Website - {Ticketer}.html
│       ├── Gallery/                            ← photos (001…), Video.mp4 (full), Recap*.mp4, QR.*
│       └── Souvenirs/                          ← Ticket - Front/Back|Digital, Playlist.*, Setlist - *, picks, …
└── {YYYY.MM.DD}.A. {Tour Title} [By {Main Artist}]/   ← support-act tour (letter only if ≥2 openers)
```

| Rule | Detail |
|------|--------|
| **Tour date** | Tour start (`YYYY.MM.DD`) |
| **Tour cards (artist tab)** | Cover `Poster.*`, banner `Banner.*` (Poster fallback); hover may show `Logo.*` |
| **Shows** | Only tours with ≥1 show folder appear in the grid / prev-next |
| **Openers** | Tour folder suffix `[By {Main Artist}]`; optional `{A.}` / `{B.}` order when multiple openers |
| **Show join key** | Normalized show folder name (same string under main + support artists) |
| **Opener promo fallback** | Missing local Promo / tour `[Artwork]` (poster, banner, logo, Trailer→promoter, Website→ticketer) resolve from the main act’s matching show / tour |
| **Promoter** | From `Trailer - {Company}.mp4` (legacy `Video - {Company}` still read) |
| **Front / Back** | `Name - Front.ext` / `Name - Back.ext` — grid shows Front; click/flip for Back |
| **Companies** | Venue / promoter / ticketer logos under project `assets/companies/` (record labels stay in `assets/labels/`) |
| **Show page** | Dedicated route (not inside artist Tours tab). Desktop: left Poster. Mobile portrait: Banner. |

Show page tabs: **Overview** · **Promo** · **Setlist** · **Gallery** · **Souvenirs** (hide empty Promo/Gallery/Souvenirs). Multi-show tours get a show picker bar; switching shows keeps the active content tab.

Overview ticket column: landscape **Ticket** (flip Front/Back) on top; bottom row **Playlist** (Souvenirs) + **QR** (Gallery). Setlist tab lists **Video** (full recording) and **Recap** clips from Gallery.

**Artist scaffold:** creating an artist seeds a sample `Tours/…` tree (rename dates/titles) plus a **User guide.txt** section documenting Tours + EVENTS. Only tours with ≥1 show folder appear in the UI.

### EVENTS (Music home tab)

Home **EVENTS** lists attended shows across all artists.

| Control | Behavior |
|---------|----------|
| **Act** | ALL ACTS → MAIN ACTS → OPENERS |
| **Layout** | Portrait (default) / Landscape / Banner / Cover / Logos / List |
| **Portrait** | `…/Promo/Poster.*` |
| **Landscape** | `…/Promo/Thumbnail.*` |
| **Banner** | `…/Promo/Banner.*` |
| **Cover** | `…/Promo/Playlist.*` (square cards) |
| **Logos** | `Tours/{tour}/[Artwork]/Logo.*` |
| **List** | Venue / act / date text rows |
| **Hover** | Tour `Logo` (else title) + act era Icon/Logo from that artist’s `[Artwork]/Branding` matched to the show year (else act name). Opener cards use the **opener** act, not the headliner. |
| **Filters** | Artist, Origin, Country, Venue, **Date (year)**, **Genre (subgenres by parent)**, Promoter, Ticketer |

Artist system playlist **Live shows** aggregates attended-show setlist tracks (grouped by show by default, with a flat toggle; missing local matches keep YouTube fallbacks).

---

## Movies — `Movies/{Letter}/{Work}/{date}. {Film Title}/`

Middle folder **`{Work}`** groups sequels (movie “franchise”) or equals the film name for standalones.

**Always nest each film** in its own `{date}. {Film Title}/` folder (even for single-film works). Do **not** leave the feature file loose under `{Work}/`.

```
Movies/M/Mission Impossible/
├── [Artwork]/…                    ← optional franchise-wide key art
├── 1996.05.22. Mission Impossible/
│   ├── [Artwork]/…
│   └── 1996.05.22. Mission Impossible.mkv
├── 2000.05.24. Mission Impossible II/
└── 2023.07.12. Mission Impossible - Dead Reckoning Part One/

Movies/H/HIM/
└── 2005.11.05. Poison Arrow/
    ├── [Artwork]/…
    └── 2005.11.05. Poison Arrow.mp4

Movies/A/Austin Powers/
├── [Artwork]/…
├── 1997.05.02. Austin Powers - International Man of Mystery/
│   ├── [Artwork]/…
│   └── 1997.05.02. ….mp4
└── 2002.07.26. Austin Powers in Goldmember/
    ├── [Artwork]/…
    └── 2002.07.26. ….mp4
```

**Related media** (soundtracks, series, books, games) is discovered via the **franchise index** when `{Work}` names match across modules. Do **not** create `Audio/`, `Series/`, `Books/`, `Games/`, or `[Extras]/` siblings under a movie folder.

---

## Series — `Series/{Letter}/{Franchise}/…`

### Subseries layout (preferred)

Seasons live under an **`Episodes/`** wrapper. Local media buckets use plain names (not brackets), except franchise-level **`[Artwork]`** for logos/badges:

```
Series/D/Dragon Ball/
├── [Artwork]/                              ← franchise logos / badges (stem contains logo|badge)
├── 1986.02.26. Dragon Ball/
│   ├── Gallery/
│   │   ├── Covers/                          ← Cover - Front/Back, characters, banners, wallpapers…
│   │   ├── Branding/                        ← Logo.png, Badge.png, other PNGs
│   │   └── Extras/                          ← optional nested image folders
│   ├── Audio/                               ← (or legacy [Audio]/) .lnk → Music releases
│   │   └── Albums/….lnk
│   ├── Extras/                              ← promo / OP / ED videos
│   │   ├── 01. Theme [Season 1 Opening].mp4
│   │   └── 02. Theme [Season 1 Ending].mp4
│   └── Episodes/
│       ├── 1986.02.26. Season 1/
│       │   └── 01. ….mkv
│       └── 1987.04.15. Season 2/
├── 1989.04.26. Dragon Ball Z/
│   └── …
```

Legacy layouts still resolve: seasons directly under the subseries; `[Artwork]` / `[Audio]` / `[Extras]` instead of `Gallery` / `Audio` / `Extras`.

### Season folders

Dated season folders (under `Episodes/` or directly under the show):

```
{YYYY.MM.DD}. Season 1/
{YYYY.MM.DD}. Season 2/
Specials/                         ← optional undated specials bucket
```

### Multi-subseries franchise

Subseries folders are dated: `{YYYY.MM.DD}. {Subseries Title}/`.

Related movies / manga / games live under `Movies/`, `Books/`, and `Games/` with the same franchise folder name (`Dragon Ball`); the app shows them in **Related media**.

### Series audio (`Audio/` or `[Audio]/`)

Soundtrack and related releases for a franchise or subseries live under **`Audio/`** (preferred) or legacy **`[Audio]`** (same category folders as Music):

```
Series/D/Dragon Ball/1986.02.26. Dragon Ball/
├── Gallery/…
├── Audio/
│   ├── Albums/
│   │   └── 1995.11.21. Dragon Ball Z Music Collection [By Shunsuke Kikuchi].lnk
│   ├── Compilations/
│   ├── Remixes/
│   ├── Demos/
│   ├── Singles/
│   └── Soundtracks/
│       └── 1986.02.26. Dragon Ball Original Soundtrack.lnk
├── Episodes/
│   └── 1986.02.26. Season 1/
└── …
```

- Category folders match Music: `Albums`, `Extended Plays`, `Compilations`, `Demos`, `Live Albums`, `Soundtracks`, `Singles`.
- Entries are usually **`.lnk`** (or `.path`) shortcuts to the real release under `Music/{Letter}/{Artist}/Audio/…`.
- Shortcut names use the dated release form; optional **`[By Artist]`** names the Music artist that owns the release.
- If there is **no** `[By …]` tag, the app assumes **Various Artists**.
- `Audio/` may sit on the franchise root and/or on each subseries folder.
- Franchise **AUDIO** also surfaces a synthetic **Openings & Endings** playlist built from `Extras/` OP/ED videos.

### Single show / miniseries

No subseries tier — seasons sit under `Episodes/` (or directly) on the franchise/show folder:

```
Series/T/Twin Peaks/
├── [Artwork]/
├── Episodes/
│   ├── 1990.04.08. Season 1/
│   │   └── 01. Pilot.mkv
│   └── 1990.09.30. Season 2/
└── Specials/
```

Films tied to the show are canonical under **`Movies/{Letter}/{Work}/…`** with the same franchise name.

---

## Books — `Books/{Letter}/{Work Title}/` (A+C)

(The Books **module** root is `Books/`, not `Library/`. Music’s `Library/` tab is artist ephemera only.)

**Work cards** are dated/undated title folders under the franchise (structure C). **Volumes** are PDF files **directly in the work folder** (structure A) — not one folder per volume. Franchise-root PDFs become a single work card. Standalone books (not only multi-title hubs) are supported.

```
Books/D/Dragon Ball/
├── [Artwork]/…
├── 1985.12.03. Vol. 01/
│   ├── Gallery/Covers/…
│   ├── 01. Chapter 1.pdf
│   └── 02. Chapter 2.pdf
└── 2022.01.01. Vol. 1-3 Omnibus/
    └── omnibus.pdf

Books/H/Harry Potter/
├── [Artwork]/…
├── 1997.06.26. Philosopher's Stone/
│   └── Philosopher's Stone.pdf
└── 2016.07.31. Cursed Child/
    └── Cursed Child.pdf
```

Magazine issues as catalog entries:

```
Books/K/Kerrang/2007.03.15. Issue 1234/
```

---

## Games — `Games/{Platform}/{Letter}/{Franchise}/{date}. {Game Title}/`

Platform-first browsing; **`{Letter}`** = first letter of **game title** (or franchise when using four tiers).

Use platform vocabulary names (e.g. `Nintendo Wii`, not `Wii`).

```
Games/PlayStation 2/D/Dragon Ball/2002.11.10. Dragon Ball Z Budokai/
├── [Artwork]/Cover.jpg
└── 2002.11.10. Dragon Ball Z Budokai.iso

Games/Nintendo Wii/S/Super Mario/2010.05.23. Super Mario Galaxy 2/
├── [Artwork]/…
└── 2010.05.23. Super Mario Galaxy 2.wbfs
```

**One-off games** (no meaningful franchise tier) — three-tier exception:

```
Games/PC/P/Poison Arrow/2000.01.01. Poison Arrow/
```

### Platform folder names (vocabulary)

Use consistent display names:

- **Nintendo:** Nintendo Entertainment System, Super Nintendo, Nintendo 64, Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS, Nintendo 3DS, Nintendo Wii, Nintendo Wii U, Nintendo Switch
- **Sega:** Sega Master System, Sega Genesis, Sega CD, Sega 32X, Sega Saturn, Sega Dreamcast
- **Sony:** PlayStation, PlayStation 2, PlayStation 3, PlayStation 4, PlayStation 5, PlayStation Portable, PlayStation Vita
- **Microsoft:** Xbox, Xbox 360, Xbox One, Xbox Series
- **Other:** PC, Mac, Arcade, Flash, Browser, Amiga, Commodore 64

---

## Cross-module linking

### Default: franchise index (automatic)

When `{Work}` / `{Franchise}` folder names match across modules (after normalization), the app shows **Related media** without `.lnk` / `.path` portal farms and without nested `Audio/` / `Series/` / `Books/` / `Games/` / `[Extras]/` folders.

Example: `Dragon Ball` under `Series/D/`, `Movies/D/`, `Books/D/`, and `Games/*/D/Dragon Ball/`.

See [franchise_index.md](./franchise_index.md).

### Optional: manual portals

Use **`.path`** sidecars (preferred on NAS/Linux) or **symlinks** when:

- Franchise names differ but content is related
- Biopics (`Music/H/HIM` ↔ `Movies/E/Elvis`) — use **subject** rules or overrides, not folder name alone
- Subseries-specific film subsets need explicit curation
- Music artist Video should deep-link a specific Movies/Series title

`.path` file body = relative path from media root, e.g.:

```
Movies/H/HIM/2005.11.05. Poison Arrow/
```

Windows **`.lnk`** is supported; prefer `.path` for cross-module links on NAS.

---

## App implementation status (layout vs code)

| Area | Scanner / UI status |
|------|---------------------|
| Music Audio | Implemented |
| Music Video / Library tabs | Movies/Series franchises + legacy Video/Library category grids; MVs beside audio |
| Franchise index | Phase 1–5 (aliases/overrides); Related UI on Series/Movies/Books/Games |
| Movies / Series / Books / Games modules | Done (shared franchise/leaf chrome) |
| Series folder sync | Letter-tier `Series/{Letter}/{Franchise}/` (+ portals) |
| Files (`Files/{Tab}/`) | Done — browse, Manage Files, rename/move/copy/delete, multi-select, upload |
| Hobbies | Done — presets, items, Excel import/export, private |

---

## Naming discipline checklist

1. One **canonical spelling** per franchise (`Dragon Ball`, not mixed `DBZ` / `Dragonball` in the franchise tier).
2. Register **aliases / overrides** via Setup → **Aliases & overrides…** (DB-backed; legacy JSON is migrated once).
3. Disambiguate collisions in folder names: `Heat (1995)` vs `Heat (2013)`.
4. **Music** uses **artist** names; link to films via subject/metadata, not artist folder name alone.
5. Omit empty legacy Video/Library categories — do not create placeholder folders. Put music videos beside their audio tracks.
6. Do **not** nest other modules’ catalogs under Movies/Series/Books/Games.
