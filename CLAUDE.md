# CLAUDE.md

This file provides guidance for Claude Code when working with this repository.

## Project Overview

Vitae is a personal portfolio website for Jovan Frandika built with SvelteKit. It features an interactive resume with city road maps. The site is intentionally kept small — `/`, `/projects`, `/book` and `/journey` (noindex; `/resume` 308-redirects there) — a Spotify-powered `/music` page was retired to keep the site focused and fully SSR'd, and the Three.js profile model was removed from the landing page (it was a 36.7 MB GLB rendered into a 160px circle).

## Tech Stack

- **Framework**: SvelteKit 3 with Svelte 5 (runes)
- **Language**: TypeScript 6 (strict mode)
- **Build Tool**: Vite 8
- **Animation**: Anime.js 4.2.2 (SVG morphing), Svelte transitions, canvas halftone
- **Maps**: D3-geo 3.1.1 (Mercator projection)
- **Testing**: Playwright (E2E)

## Project Structure

```
src/
├── lib/
│   ├── components/           # Svelte components
│   │   ├── LoadingScreen.svelte      # Anime.js morphing loader
│   │   ├── map/
│   │   │   ├── WorldMap.svelte       # Whole-earth contour map, /journey's opening view
│   │   │   └── CityRoadsMap.svelte   # D3-geo Tokyo/Jakarta road maps
│   │   └── sections/
│   │       └── AboutSection.svelte   # Bio + social links
│   └── stores/
│       ├── assetCache.ts     # IndexedDB cache + page-specific loaders
│       └── navigationLoader.ts # Page transition state
├── routes/
│   ├── +layout.svelte        # Global nav, loading screen, transitions
│   ├── +page.svelte         # Bio / landing page (server-rendered)
│   ├── about/
│   │   └── +page.server.ts   # Legacy URL, 308-redirects to /
│   ├── journey/
│   │   └── +page.svelte      # Career timeline with interactive city maps
│   ├── resume/
│   │   └── +page.server.ts   # Old URL, 308-redirects to /journey
│   └── music/
│       └── +page.server.ts   # Retired route, 308-redirects to /
└── static/                   # Icons, manifest, IndexNow key
```

## Common Commands

```bash
# Development
pnpm dev          # Start dev server
pnpm build        # Production build
pnpm preview      # Preview production build

# Code Quality
pnpm check        # Type check with svelte-check
pnpm check:watch  # Type check in watch mode
pnpm lint         # Run ESLint and Prettier checks
pnpm lint:fix     # Auto-fix linting issues
pnpm format       # Format with Prettier

# Testing
pnpm test         # E2E tests on the production build, desktop and phone (~1 min)
pnpm test:visual  # Compare every page with reference pictures

# Content
pnpm books        # Update the built-in books from Goodreads
```

- Tests build the site and serve it on port 5173 (the only localhost port R2's
  CORS allows), so stop `pnpm dev` first. `E2E_URL=<url> pnpm test` tests a site
  that is already running instead, such as the live one
- Any browser error fails the test it happens in
- `test:visual` is for before/after checks: run it with `--update-snapshots` on
  the old code, then without on the new. The pictures depend on the machine, so
  they live in the gitignored `.shots/snapshots/`
- Things that never stop moving can't be `click()`ed (Playwright waits for them
  to settle): use `centre()` from `tests/base.ts` with the mouse

## Environment Variables

Required in `.env`:

- `PUBLIC_R2_URL` - CDN URL for /journey's road/boundary GeoJSON

## Key Patterns

### Svelte Stores

State management in `src/lib/stores/`:

- `assetCache` - IndexedDB caching with 2-week expiry, bot detection
- `navigationLoader` - Page transition state and the isNavigating store
- `resumeAssetLoader` - Page-specific asset loader (/journey's map data)
- `clearAssetCache()` - Deletes the shared IndexedDB cache (used by the nav refresh button)

### Svelte 5

- Runes everywhere (`$props`, `$state`, `$derived`, `$effect`); callback props
  (`onselect`) instead of dispatched events; attachments instead of actions
- The map data goes in `$state.raw`: plain `$state` would wrap millions of
  numbers in proxies
- Values read on every frame or gesture (pan offset, camera) are plain variables
- `ontouchstart`/`ontouchmove` are passive, so a handler that calls
  `preventDefault` is added with `on` from `svelte/events`
- `{@const}` stays until Prettier and ESLint can read its replacement

### Asset Loading Pipeline

Used by `/journey` for its road/boundary GeoJSON:

1. Assets fetched via `fetchAssetWithCache()` (IndexedDB backed)
2. Bot detection skips preloading for crawlers
3. Minimum 100ms load time for UX consistency
4. Progress tracked in stores for loading screen

### Books

`/book`: the Goodreads "read" shelf in 3D, best rated first, after
press.stripe.com. CSS 3D only, no WebGL.

- Two copies of the list. `src/lib/data/books.json` and `covers.json` are in the build
  (server HTML, crawlers, offline). `.github/workflows/books.yml` writes the daily copy
  to the `books` R2 bucket (`https://books.r2.frandika.com`), which the page swaps in
  after checking its shape (`src/lib/bookList.ts`; the job checks it too, before uploading); if anything is wrong the
  built-in one stays. `pnpm books` refreshes the built-in one: worth a run now and then
- The job commits and deploys nothing. Its secrets `R2_BOOKS_ACCESS_KEY_ID` and
  `R2_BOOKS_SECRET_ACCESS_KEY` can only write to that bucket, and only the upload step
  sees them. Never put anything private in it: it is public
- Goodreads has no API or RSS: `scripts/books.mjs` reads the widgets made for embedding
  a shelf (no dates, 100 books at most, and the profile must stay public). If Goodreads
  suddenly lists far fewer books, nothing is written
- Covers are 64x96 grids of darkness, printed as halftone dots (`printCover` in
  `src/lib/books.ts`). No cover pictures are stored or loaded
- The average rating, the description (Goodreads cuts it at ~170 letters) and the
  page count (only for the spine's thickness) come from Goodreads' search box. An
  average has to move by 0.02 to count as a change, or every day would be an update.
  `ABOUT` in the script replaces a description that is only a note on the edition
- Visitors load `covers.json` separately (R2's only for a book the build doesn't have). Until then a cover is a
  breathing dot screen; if it fails, the plain title, tried again once back online
- Your own ratings can be half stars: the script counts the stars as the widget draws
  them, and a book stands on the shelf of its whole stars
- The large book at the top is the one being read; several make it a carousel (arrows,
  dots, swipe). Books being read are on no shelf
- `Book3D.svelte` is a whole book, `BookStage.svelte` the open one: springs in
  one frame loop, from its place on the shelf and back. Drag turns it; arrows,
  wheel and the title strip go to the next. The open book is `page.state.book`, so
  the browser's back button puts it back

### Offline

`src/service-worker/index.ts`, registered by SvelteKit. It has its own
`tsconfig.json`; `pnpm check` covers it.

- Saved together on install, per version: the pages, script, styles and fonts.
  Pages are network first, the saved copy only answers offline or after 4s
- Pictures and `world-lines.json` are saved 6s after a page load (the layout
  sends `save-media`; not with the browser's data saver on), then shown from the
  saved copy and refreshed behind it. A new R2 picture must be added to `media`
- The city roads stay in IndexedDB, so they work offline once `/journey` has
  been visited. Without them the city map says it needs a connection, and
  fetches them when back online
- Tests block the worker, except `offline.spec.ts`. Playwright's `setOffline`
  doesn't reach a worker, so that file cuts its `fetch` too

### Landing Page

The bio lives at the root `/` (`/about` is the legacy URL and 308-redirects
here). Layout follows the Koru newspaper landing page: a centred serif hero,
then a "front page" with a halftone banner, a centred headline and two columns.

- `AboutSection.svelte` is imported statically, so the name (`<h1>`), bio and
  social links are all in the server HTML for SEO/crawlers
- Halftone images are pre-rendered (45° screen, dot area ∝ darkness) and served
  from R2 at `${PUBLIC_R2_URL}/halftone/*.png` — no image binaries live in the
  repo. `HalftoneImage.svelte` takes the file's `width`/`height` so the skeleton
  reserves the exact space (no layout shift), shows a breathing dot-screen
  skeleton while loading, then develops the image in with a diagonal wipe. The
  `<img>` is visible in the server HTML, so no-JS visitors and crawlers get it
  plainly. The CSP's `img-src` must keep allowing the R2 origin
- `alexander-halftone.png` 1200×1500 (4:5) and `owl-eyes-halftone.png` 2400×575;
  `/projects` opens on a full-screen forge scene, art-directed per orientation
  via `HalftoneImage`'s `sources` prop (a `<picture>`; only the matching file
  downloads): `forge-wide-halftone.webp` 2400×1412 (landscape) and
  `forge-tall-halftone.webp` 1200×2200 (portrait). Full scenes carry far more
  dots than cut-out figures, so these are WebP lossless with 4 ink levels
  (~330 KB / ~235 KB; 8-level PNGs were 1 MB / 740 KB, visually identical)
- Image licences: none needs attribution. The forge is Carol M. Highsmith's
  2019 Old Sturbridge Village photograph (Library of Congress, CC0); the other
  two are CC0 as well. The
  Alexander is the Getty Museum's Portrait of Alexander the Great (73.AA.27,
  Getty Open Content); the owl is by Ted Moravec. If you swap an image, check the
  _photo's_ licence on its Commons file page — the API's "public domain" label
  can refer to the sculpture, not the photograph
- Hero motion is CSS only (word-mask headline, staggered rise, scroll-driven
  reveals). The quote and the "Scroll" hint use the `magnify` attachment
  (`src/lib/attachments/magnify.ts`): a pointer-following lens built from transforms,
  with an sr-only copy of the text for screen readers. All motion is off under
  `prefers-reduced-motion`

- Hover interactions (fine pointers only, anime.js for the easing; all off or
  instant under `prefers-reduced-motion`):
  - Hover sweep: on hover `HalftoneImage` runs a diagonal wipe (top-left to
    bottom-right, ~1.1s, eased by anime.js on one `--p` value) behind which the
    picture is colour-inverted (`mix-blend-mode: difference`, hard stop so no
    grey), led by a band of warm light (`screen`). Both layers are masked to the
    picture's silhouette — alpha blurred/thresholded from a separate
    `crossOrigin` Image, built on first hover; falls back to the whole frame if
    R2's CORS refuses or the frame is an object-fit crop (the `/projects`
    plate, which is full-frame anyway). Reverses on leave from wherever it is.
    Reduced motion: instant invert, no light. Loaded images only
  - `Heaven` in the hero quote carries `{@attach glow}` (`src/lib/attachments/glow.ts`):
    anime.js eases `--i` (presence) and loops `--p` (shimmer) on the word, and
    CSS turns it white with a layered yellow `text-shadow` plus a broad blurred
    `::before` bloom that breathes (~3s). It listens on the
    `<strong>` itself, so it survives `magnify` moving the node. Touch
    screens have no hover: a tap lights it for ~3.5s, then it fades out
  - Both attachments handle touch explicitly: on phones `pointerleave` often never
    fires (a touch that becomes a scroll is cancelled instead), so `magnify`
    also resets on touch/pen `pointerup`/`pointercancel`

### Visual Style

- Tokens in `app.css`: `--paper`, `--ink`, `--muted`, `--rule`, and `--nav-h`
  (height of the fixed top nav; `/journey`'s fixed map and panel start below it)
- Nav: fixed top bar in `+layout.svelte` — serif wordmark, sans links with
  `aria-current`. The global stylesheet makes links white and bold on hover, so
  links set colour and weight explicitly
- `/journey` timeline (`sections/Timeline.svelte`, shared by the side panel and
  the phone's bottom sheet): an accordion of heavy rules, one entry open at a
  time. Closed titles sink into the rule below and rise on hover or open; a
  dashed spine joins the numbered entries (solid dot = work, hollow = study)
- Map (`CityRoadsMap.svelte`): pan/zoom is a CSS transform on one layer. While
  a gesture runs the browser scales a cached bitmap (smooth, but soft); when it
  settles (`applyTransform`, ~160ms) the layer is re-rasterised crisply and
  `--k` = 1/scale is set, which every stroke width multiplies by, so lines keep
  their on-screen weight. `vector-effect: non-scaling-stroke` does NOT work
  here — it ignores CSS transforms on ancestors
- `MapSkeleton.svelte`: loading state, a drifting halftone screen over the whole
  map. `MapHalo.svelte`: halftone dots around the city outline that fade into
  the paper; redrawn on settle at a constant on-screen dot size
- Icons (favicon, apple-touch, manifest) are "JF" in Instrument Serif, paper on
  ink, rendered from the real webfont. The share card is `static/og.png`
  (1200×630, 16-colour PNG, ~135 KB — keep it under ~300 KB or WhatsApp skips
  the preview). Rendered in the browser from the real fonts and the R2
  Alexander. Chat apps cache previews per URL: LINE can be refreshed with
  its Page Poker tool, Facebook/Instagram with the Sharing Debugger
- Type: Instrument Serif for headlines (`.display`), system sans for reading,
  Fira Mono only for code. Fonts are self-hosted via `@fontsource` — the
  CSP is `font-src 'self'`, so a font CDN would be blocked
- `LoadingScreen`: a 45° dot screen (dot area ∝ darkness) clipped to one shape
  that morphs from an asterisk (the ornament at the foot of `/`) to a circle and
  back, 380ms each way, with a travelling wave of dot sizes. Drawn on a canvas
  (hundreds of SVG dots were slow on phones); the SVG under it is the still frame
  for the server HTML and `prefers-reduced-motion`
- `/journey` opens on the whole earth (`WorldMap.svelte`); choosing Tokyo or
  Jakarta (or "Locate") flies into the city road map, and "Whole earth" zooms
  back out. The city map loads behind it once it is drawn, `inert` until opened
  - Coastlines and contours come from R2 (`world-lines.json`, ~200 KB: Natural
    Earth 110m land plus contours of NOAA ETOPO elevation, evened out so flat
    land gets lines too; both public domain). They're drawn on a canvas each
    frame so lines can bend: a slow drift and zoom, a swell around the cursor,
    a move in on a hovered city. On touch screens a dragged finger does what
    the cursor does, and a tap on a city opens it. Under `prefers-reduced-motion` the camera is
    still and flights are skipped
  - City maps: no lines between wards, only the city's outer outline (every
    ward stroked, then covered with paper). Hovering or selecting a ward fades
    the rest of the city back (a paper veil on its own layer, so the roads
    aren't repainted) and shows its name; no border, no darkening. The dashed grid matches
    the world map's
  - `CityRoadsMap` projects once, for its first size (`baseWidth/Height`), and
    only shifts on resize; pins must use that same projection
  - City markers stay hidden until the skeleton has fully faded out
- `/projects` filters by status and stack; options come from the `projects` array
- `/projects`: the plate collapses to a `--band` strip and pins; the title
  (`.title-bar`, first child of `.content` so it can stick for the whole list)
  pins under it, full-bleed with a paper-fading backing, and the intro and list
  scroll underneath. The filters pin below the title: scrolling down shrinks
  them into a button beside it, scrolling up or the button brings them back.
  They stay in the flow (only transformed), so the list never shifts
- Living marks: small pictures keep moving, slowly, one gesture each, in the
  same 45° halftone as the photographs (no line icons).
  `HalftoneMoon.svelte` (hero) runs through its phases. `ProjectMark.svelte`
  prints a small lit sculpture per project (torii, notes, record, spear of
  Lugh, Pandora's box), described as distance fields in
  `src/lib/utils/markScenes.ts`, keyed by project name: a new project needs its
  own. Both are canvases that pause off screen. Also moving: the name's letters
  (a slow wave), the social logos (take turns on a shared 10s clock), the
  footer mark, the scroll gauge, and the arrows on `/journey`. The refresh icon
  only turns on hover: spinning by itself would read as loading. Under
  `prefers-reduced-motion` all of them rest as finished drawings
- The `Tenebrae Lux` headline uses `glow` on the whole phrase: _Tenebrae_ goes
  out letter by letter while _Lux_ lights up. The "Not all those who wander"
  bar uses `src/lib/attachments/wander.ts`: letters stray from the pointer on
  springs and return. Both also answer to a tap
- `pnpm screenshot` (needs `pnpm dev` running) writes PNGs to `.shots/` and
  reports console/CSP errors. It scrolls `<main>` for below-the-fold views,
  because the layout scrolls inside `<main>`, not the document

### API Integration

- **Static**: `static/robots.txt` and the sitemap.xml route (`/`, `/projects`, `/book`).
  /journey is NOT disallowed on purpose: crawlers must fetch it to see its
  `noindex`. /resume stays crawlable too, so they follow the redirect

### When scripts fail

SvelteKit swaps a page whose scripts fail at start-up for the error page. Google
runs the scripts too, and read that page's `noindex` as the landing page's. So:

- `hooks.client.ts` keeps a copy of the server's page (`src/lib/serverPage.ts`),
  and `+error.svelte` shows it for errors of 500 and up. Not for `/journey`,
  which is nothing without its scripts
- `bundleStrategy: 'single'`: one script, so it can't load only partly. If it
  doesn't load at all, the server's page stays
- `tests/indexable.spec.ts` checks every page in the sitemap for this, with
  nothing failing, a script throwing, and each script lost in turn

### Hooks

- `hooks.client.ts` - Keeps the server's page (above). Suppresses SvelteKit "unknown prop" console warnings
- `hooks.server.ts` - Generates user UUID cookie for tracking

## Deployment

Cloudflare Workers with static assets, via GitHub Actions. Pushing to `main`
runs `.github/workflows/deploy.yml`: lint, type check and `pnpm test` -> build ->
`wrangler deploy` -> smoke test -> IndexNow ping. A failed test stops the deploy.
Pull requests run the tests only, and code that already passed (same files, apart
from Markdown) isn't tested again, so merging a green pull request deploys at once. That only looks at the
repository: after replacing a file on R2, start the workflow by hand to test it. There is no Cloudflare/GitHub auto-build
integration, so this workflow is the only thing that ships the site.

- `wrangler.jsonc` holds the config. `account_id` is pinned so CI doesn't need
  an account-listing permission; the custom domain is declared via
  `routes[].custom_domain`, so `wrangler deploy` creates the DNS record and TLS
  cert itself (requires `frandika.com` to stay on Cloudflare DNS).
- Adapter is `@sveltejs/adapter-cloudflare` v9, on purpose: v10 replaces
  `wrangler.jsonc` and `wrangler deploy` with `cloudflare.config.ts` and a new
  `cf` CLI, built on release candidates. v9 writes the Worker's entry and assets
  directory into a generated config that `wrangler deploy` finds by itself
- `vite preview` (and so the tests) runs the Worker on Cloudflare's runtime
- SvelteKit is configured in `vite.config.ts`; there is no `svelte.config.js`.
  Library imports are `#lib/…` with the file extension, and environment
  variables are declared in `src/env.ts`
- Node 22.17+ is required; `.tool-versions` pins it for asdf
- Don't name a route folder `*.txt`: the robots.txt route answered 405 in
  `vite preview` (not in `wrangler dev`), so robots.txt is a static file
- Only one repo secret is needed: `CLOUDFLARE_API_TOKEN`. The token needs
  Account -> Workers Scripts -> Edit (an _account_ permission), plus
  Zone -> Workers Routes -> Edit and Zone -> Zone -> Read on `frandika.com`.
- `PUBLIC_R2_URL` is a _build-time_ variable (it is baked into the client
  bundle), set in the workflow's build step, not a Worker runtime secret.
- `nodejs_compat` isn't set: it is on by default from compatibility date
  2026-08-04, and nothing in `src/` uses Node APIs

A `Dockerfile` remains in the repo but is not used for deployment.

## Animation Timings

- On `/journey` the loading screen stays up until the world map is drawn: the
  `mapReady` store (`src/lib/stores/mapReady.ts`) flips when `WorldMap`
  dispatches `ready` (lines loaded + two animation frames, i.e. painted). The
  city road maps are much heavier, so they only start loading after that.
  `/journey` always releases it: `ready` also fires when the lines fail to load,
  and there is a 20s safety timeout. It's also held in the server
  HTML so a direct visit doesn't flash the empty map; a `<noscript>` rule in
  `+layout.svelte` hides the loader for visitors without JS

- LoadingScreen: 380ms asterisk to circle, then back (page changes show it only briefly)
- Page transitions: the loader hides 300ms after the new page is in place

## Notes

- Package manager: pnpm (engine-strict enabled)
- Console warnings suppressed in `hooks.client.ts` for cleaner dev experience
- /journey road/boundary GeoJSON hosted on R2 CDN (`PUBLIC_R2_URL`)
- Cities featured: Tokyo (primary), Jakarta (secondary for the /journey maps)
- Bot detection prevents heavy map-asset preloading for crawlers
- TypeScript strict mode enabled - avoid `any` types, use centralized type definitions
- Async onMount pattern: use IIFE inside onMount, return cleanup synchronously
