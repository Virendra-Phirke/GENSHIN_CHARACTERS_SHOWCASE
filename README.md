# ASTRA — Genshin Impact Character Showcase

A high-performance Genshin Impact character showcase and cumulative build archive built with **Next.js 16**, **React 19**, **TypeScript**, **Drizzle ORM**, **Neon Serverless PostgreSQL**, and **IndexedDB**.

> **Live Showcase Sync + Permanent Archive:** Genshin Impact's in-game profile showcase only exposes up to **12** characters at a time via Enka.Network. Astra automatically archives every character ever placed in your showcase (Neon Postgres on the server + IndexedDB in the browser), tracks build updates with historical snapshots, and keeps swapped-out characters accessible across sessions and devices.

![Astra 3D Character Showcase Deck](docs/images/showcase-deck.jpg)

---

## Screenshots

| Interactive 3D Showcase Deck | Character Dossier Hero |
| --- | --- |
| ![3D Showcase Deck — Skirk, Nefer, Navia](docs/images/carousel-orbit.jpg) | ![Character Dossier — Skirk](docs/images/character-dossier.jpg) |

<p align="center">
  <img src="docs/images/carousel-customizer.png" alt="Live 3D Carousel Customizer" width="900" />
</p>

> *Note: Screenshots are from earlier UI captures; the current build also includes interactive Constellation (`C1`–`C6`) and Weapon Passive (`R1`–`R5`) notes, RV% roll breakdowns, and a hidden `/config` backup utility page.*

---

## Key Features

- **Cumulative Showcase Archive (Neon DB + IndexedDB)**
  - Upserts live Enka characters (`12` active slots) into **Neon PostgreSQL** via **Drizzle ORM** (`showcase_profiles`, `showcase_characters`, `showcase_snapshots`) and mirrors them to **IndexedDB** (`astra_showcase_db`) for instant cache-first hydration.
  - Preserves characters after they are swapped out in-game (`Live` vs `Archived` roster filters), with JSON **Export / Import**, manual sync, and local cache reset on the direct `/config` route.
- **Interactive Constellation & Weapon Passive Notes**
  - On-demand `/api/lore` lookup displays `C1`–`C6` constellation names/effects on click inside the Star Map and interactive `R1`–`R5` weapon passive comparisons inside the Weapon panel.
- **Build History Snapshots & Stat Diff**
  - Detects equipment, stat, talent, and constellation changes using deterministic `buildHash` fingerprinting and retains up to 5 previous build snapshots per character for side-by-side comparison.
- **Detailed Combat & Artifact Breakdown**
  - Interactive **Combat Attributes Hexagon Radar**, **CRIT Ratio Efficiency Gauge**, **Elemental Resonance** simulation toggle, and **2pc / 4pc Artifact Set** bonus descriptions with **FLEX** off-piece highlighting.
  - Full 5★/4★ substat **Roll Value (RV%)** and **CRIT Value (CV)** analysis with expandable upgrade roll breakdowns and an **Archive Overview** summary bar.
- **4K Showcase Card Studio**
  - Customizable landscape (`16:9`) and story (`9:16`) build posters with 4 themes (*Archon*, *Abyss*, *Explorer*, *Akasha*), **Copy Image** (PNG clipboard), **Copy Summary**, and **2K / 4K WebP** downloads.
- **GPU-Tuned Presentation & FX Modes**
  - Interactive 3D Character Carousel, lightweight `40×40` avatar switcher rail (`UI_AvatarIcon_*` WebPs), lazy-loaded WebGL `GlowCursor`, elemental `CelestialBackground`, and a header **FX: Full / Lite / Off** toggle.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Webpack) + React `19.2` |
| Language | TypeScript `5.9` |
| Styling | Tailwind CSS `4` + modular showcase stylesheets |
| Server Database | Neon Serverless PostgreSQL + Drizzle ORM (`drizzle-orm/neon-http`) |
| Client Cache | Native browser IndexedDB (`astra_showcase_db` v2) |
| Media & Export | `sharp` WebP image transcoding/resizing proxy + `html2canvas` |
| Upstream Data | Enka.Network Showcase API + Enka UI/Localization stores |

---

## Getting Started

### Prerequisites
- **Node.js** `20.9+`
- **npm**
- *(Optional for multi-device global persistence)* A **Neon PostgreSQL** database connection string

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` (and `.env.production` for production builds):

```env
DATABASE_URL="postgresql://username:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require"
```

Set your configured public UID in [`src/lib/constants.ts`](src/lib/constants.ts) (`SHOWCASE_UID`).

> Without `DATABASE_URL`, the app still runs cleanly using live Enka fetches + local browser IndexedDB persistence.

### 3. Push Database Schema (Neon Postgres)

```bash
npm run db:push
```

### 4. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server (`next dev --webpack`) |
| `npm run build` | Build production bundle (`next build --webpack`) |
| `npm start` | Start production server |
| `npm run typecheck` | Run TypeScript type checker (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across the repository |
| `npm test` | Run core unit tests (`node --test tests/core.test.ts`) |
| `npm run db:push` | Push Drizzle schema to Neon PostgreSQL |
| `npm run db:studio` | Open Drizzle Studio database browser |

---

## Project Structure

```text
├── docs/images/                          # README screenshots
├── drizzle.config.ts                     # Drizzle Kit configuration (.env.local / .env.production aware)
├── public/images/elements/               # WebP element icons
├── tests/core.test.ts                    # Node built-in unit tests for scoring, hashing, lore parser, SSRF guard
└── src/
    ├── app/
    │   ├── page.tsx                      # Root showcase entry page
    │   ├── config/page.tsx               # Direct-access archive/JSON/sync config page (noindex)
    │   ├── not-found.tsx                 # Styled 404 recovery page
    │   ├── player/[uid]/                 # Player roster & character detail routes
    │   └── api/
    │       ├── lore/                     # Cached Yatta constellation & weapon passive endpoint
    │       ├── player/[uid]/             # Enka fetch + Neon cumulative merge + snapshots API
    │       └── proxy-image/              # sharp WebP transcode & SSRF-hardened resize proxy
    ├── db/
    │   ├── index.ts                      # Neon HTTP connection + schema init
    │   └── schema.ts                     # Drizzle tables (profiles, characters, snapshots)
    ├── lib/
    │   ├── artifact-scoring.ts           # Substat RV%, roll pips, artifact CV & archive overview
    │   ├── artifact-sets.ts              # 2pc/4pc set bonus metadata & flex piece detection
    │   ├── build-hash.ts                 # Deterministic hashing, sorting & merge guard
    │   ├── character-assets.ts           # Enka avatar, splash, icon, talent & constellation resolver
    │   ├── constants.ts                  # SHOWCASE_UID & shared ELEMENT_THEMES palette
    │   ├── fx-mode.ts                    # Persistent Full / Lite / Off FX preference store
    │   ├── genshin-notes.ts              # Safe Genshin rich-text parser & lore client cache
    │   ├── image-url.ts                  # Shared image proxy host/SSRF allowlist validator
    │   ├── neon-archive.ts               # Drizzle ORM cumulative merge & batched sync queries
    │   ├── showcase-db.ts                # Browser IndexedDB v2 store, backup export/import, clearLocalArchive
    │   └── showcase-sync.ts              # Cache-first client hydration + Enka/Neon background sync
    └── components/
        ├── Dock.jsx                      # Lightweight static left character rail
        ├── GlowCursor.jsx                # Lazy-loaded WebGL2 fluid cursor (Full FX mode)
        ├── config/                       # Direct-access /config archive & preferences client
        ├── player/                       # UnifiedShowcaseView
        └── ui/                           # 3D Carousel, Radar Chart, Star Map, Weapon Notes, History Diff, 4K Studio
```

---

## Disclaimer

Unofficial fan-made Genshin Impact showcase viewer; not affiliated with or endorsed by HoYoverse. Character data and equipment icons are sourced from public showcase endpoints ([Enka.Network](https://enka.network/)).
