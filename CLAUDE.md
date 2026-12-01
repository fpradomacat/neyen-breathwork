# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

**Neyen** ("the art of breathing"): a guided breathwork timer, built as a static, framework-free PWA in vanilla JS. The UI is bilingual (Spanish and English), mobile-first, and light, in the look of the personal site (pradomacat.com).

This is the **"Lente" version** (v3). The previous app (violet night theme, breathing tests, history screen, tutorial) is tagged **`v2.1`**: `git checkout v2.1` to see or restore it.

How it works:

- A still **background** (the landing's aura as a CSS gradient: sky, cream, peach) fills the page. The breathing circle is a ring that grows on the inhale, with a soft light gathering inside it and a progress comet running around it. Nothing moves between sessions (to spare the battery); v3.0 had a live WebGL aura and floating motes.
- Technique **cards** sit under the circle, each with a live rhythm diagram, its safety note, and an **i** button that opens a sheet about it. A duration selector (∞ / 3 / 5 / 10 min) sits below.
- Tapping the circle opens **"Before you start"**: how do you feel (1–5, one tap answers and starts; it can be skipped or turned off), with the technique's safety note inside the first time. At most one dialog stands between the tap and a session.
- A countdown, then the phases (inhale, hold, exhale, rest). The chrome fades away during a session.
- **Sound** (panel in the header): voice guide (first cycles), phase cues, a generated breathing sound that follows the circle, and ambient music, each on/off, plus a volume.
- Sessions of 30 s or more are recorded in localStorage (`history.js`). The **summary** shows the streak, asks how you feel now (and shows before → after), offers a daily calendar reminder from the 2nd session, and links to 1:1 sessions on pradomacat.com.
- **Below the first screen**: what Neyen is, every technique, FAQ, author — real text in the page (`seo-content.js`).
- A **?** popover explains it in three lines, with the keyboard shortcuts (Space start/stop, Esc close).

## Commands

```bash
npm install
npm run build          # node build.js → ./dist (gitignored)
npm test               # unit tests (node --test), see test/
npm run format         # prettier --write .
npm run format:check
```

- **No dev server script.** Serve the repo root over **http** (`npx serve .`, `python -m http.server`). The source `index.html` loads `/assets/js/main.js` with an absolute path, so the server root must be the repo root. On `file://` nothing loads.
- **Production output:** serve `./dist`. The service worker only exists there; after a rebuild, unregister it (DevTools → Application) or you will see the cached version.
- **`SITE_URL` env var** (default `https://neyen.pradomacat.com`, may include a sub-path) is the base of every absolute URL the build writes: canonical, `hreflang`, `og:*`, JSON-LD, `sitemap.xml`, `robots.txt`, the reminder `.ics` links. Nothing in the source hardcodes a host.
- **Deploy:** a Cloudflare Worker (`neyen-breathwork`, configured in `wrangler.jsonc`) builds and publishes `dist/` at **https://neyen.pradomacat.com** on push to `master` (build command `npm ci && npm test && npm run build`, `SITE_URL=https://neyen.pradomacat.com`). **A push to `master` is a production deploy.** It is the only host (GitHub Pages and Netlify are off). GitHub Actions (`.github/workflows/ci.yml`) only checks: tests, formatting and the build, on every push and pull request.
- **URLs have no `.html`:** the files are `en.html`, `respiracion-4-7-8.html`… but the Worker serves them at `/en`, `/respiracion-4-7-8` and redirects the `.html` form there (`html_handling: auto-trailing-slash`). So canonicals, `hreflang`, the sitemap and in-page links all use `pageSlug()` / `pageHref()` from `seo-content.js`; `pagePath()` is only the file name. Unknown URLs get `dist/404.html` (built from `404.html`) with a 404 status. To try extensionless links locally, serve `dist` with something that resolves them (`npx serve dist`); `python -m http.server` doesn't.
- **Paths must stay relative at runtime** (`assets/...`, `sw.js`, `./reminder/...`), never `/assets/...`: the site may be served under `/<repo>/`. The one exception is `<script type="module" src="/assets/js/main.js">` in the source `index.html`, which `build.js` expects verbatim and rewrites.

## Layout

```
index.html          Spanish source page (markup only); build.js writes every page from it
style.css           the app's only stylesheet (colors, type, layout, motion)
manifest.json       PWA manifest
build.js            build pipeline + service-worker generator
assets/js/          ES modules; has its own package.json {"type":"module"} for Node tests
assets/sounds/      background-music.mp3 + one folder per technique (<dir>/<dir>-{breathing,voice-es,voice-en}.mp3)
assets/icons/       PWA icons + og-image.jpg (link preview)
design/             og-image.html: source of og-image.jpg; not built
test/               unit tests + setup (localStorage shim)
dist/               build output (gitignored)
```

### JS modules (`assets/js/`)

| Module            | Responsibility                                                                                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.js`         | The app, in one module: language, technique cards, the breath engine (`S` state, `tick()`), overlays (before-you-start, summary, technique sheet), sound, help, the frame loop. Sections are marked `/* ── … */`           |
| `presets.js`      | `PRESETS`: names/descs (Es/En), `goal`, `timing` `[inhale, holdFull, exhale, holdEmpty]` in seconds, `soundDir`, `helperCycles`, optional `autoLimitCycles` and `warnEs`/`warnEn`. `GOALS` (card order, i18n label)        |
| `i18n.js`         | `i18n.es` / `i18n.en` UI strings. Every key in both languages, same kind of value (some are functions or lists). Static markup uses `data-i18n` (text) and `data-i18n-label` (aria-label)                                  |
| `seo-content.js`  | The reading under the app (intro, per-technique how/when, FAQ, author, disclaimer) in Es/En, technique page slugs/meta, `renderPage(lang, technique)`, `pageMeta`, `PAGES`. DOM-free: `build.js` renders it into each page |
| `history.js`      | Practice history (`neyen.history`): `addSession` (with `moodBefore`), `setMoodAfter`, `getStats` (streak, totals, `compared`/`improved`). Sessions < `MIN_RECORDED_SECS` (30) aren't recorded                              |
| `reminder-ics.js` | Daily reminder as a calendar event: `REMINDER_SLOTS`, `buildIcs`, `icsPath`, `googleCalendarUrl`. DOM-free; also used by `build.js`                                                                                        |
| `storage.js`      | `load` / `save` (JSON + try/catch, keys prefixed `neyen.`), used by `history.js`. `main.js` has the same thing as `store`                                                                                                  |

localStorage keys (all prefixed `neyen.`): `lang`, `tech`, `duration`, `sound` (on/off per channel), `volume`, `warned` (techniques whose note was seen), `checkIn` (ask before starting; default on), `history`, `reminder` (`{ time }`, read for the reminder link).

## Languages and SEO

The app used to be one URL that rewrote itself in JS, which left search
engines with an empty shell and no English page at all. Now:

- **`assets/js/seo-content.js`** holds the landing copy (intro, one
  how/when block per technique, FAQ, author note, disclaimer) for every
  language, and renders it to an HTML string. It is the single source for
  the page `<title>`, the meta description and the FAQ, so nothing has to
  be kept in sync by hand. `main.js` also sets `document.title` from it, so
  the rendered title matches the static one.
- **`build.js` writes one page per language in `PAGES`** — `index.html`
  (es) and `en.html` (en) — **plus one per technique and language**
  (see below), each with its own title, description,
  canonical, full `hreflang` set (plus `x-default`), link preview,
  JSON-LD (`WebApplication` + `Person` + `FAQPage`) and landing copy. It
  also translates the static `[data-i18n]` text and `[data-i18n-label]`
  labels, so the English page is served in English instead of repainting
  once the bundle runs. `assertPage()` fails the build if any of that is
  missing — the rewrites are pattern based, so a stray match could
  silently drop part of the `<head>`.
- **`index.html` carries three markers the build needs**: `<html
lang="es">`, the `<!-- SEO-HEAD -->` comment and the empty
  `<section class="seo" id="info">`. The page title and description tag
  are found by pattern, so neither tag name may appear anywhere else in
  the file, comments included (`test/seo.test.mjs` enforces this — it
  caught exactly that bug once).
- **Serving the repo root (development) renders no static copy**, so
  `main.js` fills `#info` client-side and the language button switches in
  place. On a built site the button navigates instead (`data-href`), and
  the page language (`data-page-lang`) wins over the saved preference —
  the URL always matches the language on screen. To check the English
  page locally: `npm run build` and serve `./dist`.
- **Technique pages** (`respiracion-4-7-8.html` / `4-7-8-breathing.html`,
  `respiracion-cuadrada.html` / `box-breathing.html`,
  `coherencia-cardiaca.html` / `cardiac-coherence.html`,
  `respiracion-de-fuego.html` / `breath-of-fire.html`): one URL per
  search intent. Each is the full app with that technique already chosen
  (`data-page-technique="<soundDir>"` on `<html>`, read by
  `main.js`), and `#info` holds copy about it alone: description, how /
  when, safety note, the FAQ entries tagged with it (`topics` on each
  FAQ entry), links to the other techniques and home. Slug, title and
  description live in `SEO[lang].techniques[dir]`; a page is addressed
  as `(lang, technique)` with `technique = null` for home (`pageIds()`,
  `pagePath()`, `pageHref()`, `pageMeta()`). `hreflang` pairs the same
  technique across languages, the language button goes there too, and
  the JSON-LD is `WebPage` + `BreadcrumbList` + `Person` + `FAQPage`. A
  technique page skips the techniques list, so a technique with a
  safety note shows it on the first tap of the circle instead. They
  are **flat files in the site root**, never folders: every runtime path
  is relative, so a page under `/foo/` would resolve `assets/`, `sw.js`
  and `reminder/` one level too deep (`test/seo.test.mjs` checks it).
  Only built sites have them: the home copy links them only when
  `built` is set.
- **`sitemap.xml` and `robots.txt`** are generated from `SITE_URL`;
  submit the sitemap URL in Search Console.

### SEO backlog

Done: indexable copy in the page, one page per language, one page per
technique, canonical / hreflang / JSON-LD / sitemap / robots,
descriptive titles. What is left, roughly in order of what it is worth:

1. **Register the site** in Google Search Console and Bing Webmaster
   Tools and submit `<SITE_URL>/sitemap.xml`. Nothing else here gets
   indexed faster than this.
2. **Inbound links**, which outweigh anything on-page: the YouTube
   channel (@meditawork), the personal site (pradomacat.com, which the
   footer links) and the repo README.
3. **Richer technique pages**: they are short (a few paragraphs and 3–5
   FAQ entries). More copy per technique — origin, variations, common
   mistakes, a "who it is not for" — is what would let them rank on
   their own.
4. **One host**: neyen.pradomacat.com. Take down (or redirect) the old
   copies on GitHub Pages and Netlify, which served the same content.

## Key conventions & gotchas

- **One clock.** The session runs on the AudioContext's `currentTime` (`now()`): `S.t0` is the moment the first inhale starts, and `tick()` derives the phase, the breath value and the counters from it, so nothing drifts. `tick()` runs from the frame loop (smooth while drawing) **and** from a 250 ms timer while a session runs, because browsers stop drawing with the screen locked and the session (phases, time limit) must go on.
- **Audio:** the voice and cue files of a technique are scheduled cycle by cycle on the audio clock with a 3 s look-ahead (`sound.startSession`), each trimmed to its cycle. Every file must be exactly one cycle long. The breathing sound is not a file: looped noise → band-pass → gain driven by the circle's speed (`sound.frame`), muted while the page is hidden. Music is the decoded mp3 looped by an `AudioBufferSourceNode` (an `<audio loop>` is not gapless on iOS Safari: a ~1 s hole at each pass of the 11 s track). An `<audio>` element plays the same file silently (its `MediaElementSource` goes nowhere) only so iOS gives lock-screen controls and the playback audio session.
- **Channels are always running;** turning one off only lowers its gain, so toggles never break the rhythm. The app never pauses the music itself, so any `pause` on it is the person's (lock-screen controls): it stops the session and shows the music as off.
- **Mobile audio:** the AudioContext is created inside the tap that starts the first session (`sound.ensure()` in `start()`), before any `await`.
- **Motion is budgeted:** at rest nothing moves, so the frame loop sleeps (`wake()` starts it; it stops once the circle settles). During a session it runs at 30 fps and only writes transforms and an opacity (ring and glow scale, the comet's turn); the trail is the only thing repainted. Don't add endless animations (CSS `infinite`, SMIL, a loop that never sleeps): any of them makes the browser recomposite the blurred glass every frame, which measured ~10× the CPU of the still page. The ring's strokes don't use `non-scaling-stroke`: Chrome stops repainting them under a changing transform.
- **First screen:** `.app` is at least `100svh`, a grid of header / stage / dock. `--orb` (the circle) gives way first on short screens; when even that doesn't fit (a phone on its side) the page simply grows and scrolls. The phase word and the count are sized from `--orb`, so "Breathe out" fits the smallest circle.
- **Page language and technique:** a built page has `data-page-lang` (and `data-page-technique`) on `<html>`; the page's language wins over the saved one, and its technique is preselected. The language button navigates to `data-href` on a built site and switches in place in development. On a built page `#info` ships rendered; in development `main.js` fills it.
- **Dialogs** (`.overlay`): `role="dialog"`, `aria-modal`, `aria-labelledby`. A session freezes page scroll (`body.in-session`) and scrolls back to the top.
- **Colors and type live in `style.css`'s `:root`** (cream, ink, accent, sky, peach — the landing's palette; serif + system sans). Text must keep ≥ 4.5:1 over the brightest and deepest parts of the background.
- **Copy:** Rioplatense voseo ("Tocá", "respirás"); code comments in English.

## Adding things

- **New technique:**
  1. Add an entry to `PRESETS` with `soundDir: '<dir>'`.
  2. Add `assets/sounds/<dir>/` with `<dir>-breathing.mp3` (phase cues), `<dir>-voice-es.mp3` and `<dir>-voice-en.mp3`, each **exactly one cycle long** (the sum of `timing`), starting at the inhale. `soundDir` is also the id stored in the history: don't rename it later.
  3. Add `warnEs`/`warnEn` if it needs a caution.
  4. Add its copy to `SEO.es.techniques` and `SEO.en.techniques` in `seo-content.js` (`how`, `when`, `slug`, `metaTitle`, `metaDescription`) and tag at least two FAQ entries per language with its `soundDir`. The build writes its pages.
- **New UI string:** add it to both `i18n.es` and `i18n.en`; use `data-i18n="key"` / `data-i18n-label="key"` in the markup, or `T().key` in `main.js`.
- **New language:** an `i18n` table, an `SEO` + `PAGES` entry, `nameXx`/`descXx`/`warnXx` per preset, `<dir>-voice-xx.mp3` per technique, and the language button (it toggles es ↔ en).

## Tests (`test/`)

`npm test` runs `node --test` with `test/setup.mjs` (an in-memory `localStorage`).

- `history.test.mjs`: streak, stats, mood before/after
- `content.test.mjs`: i18n parity, every `data-i18n` key in `index.html` exists, preset completeness, sound files on disk, goals
- `seo.test.mjs`: reading parity across languages, meta title/description per page, flat unique page paths, `renderSeo` / technique page output and links, and the markers `build.js` needs in `index.html`
- `reminder.test.mjs`: `.ics` content and Google Calendar link dates

There are no browser tests. Check UI changes by running the app (and the built `dist/`).

**Run the tests before every commit and don't commit if they fail**: a push to `master` publishes without waiting for CI. `.githooks/pre-commit` enforces it once activated (`git config core.hooksPath .githooks`, once per clone); `git commit --no-verify` skips it, only in an emergency.

## Build pipeline (`build.js`)

It empties `dist/`, then:

1. Minifies `style.css` with clean-css.
2. Bundles `assets/js/main.js` with **esbuild** into one minified IIFE (no `console.*`).
3. Writes `index.html` **once per page** — home and every technique, in each language — with its title, description, canonical, `hreflang`, `og:*`, JSON-LD, the rendered reading, the static strings (`data-i18n`, `data-i18n-label`) in that language and the language button's target. It throws if a marker is missing or matched twice, or if a finished page lacks any tag `assertPage()` checks. It also injects the service worker registration.
4. Copies `assets/` (except `js/`) and `manifest.json`.
5. Writes `sitemap.xml` and `robots.txt` from `SITE_URL`.
6. Writes the reminder files `dist/reminder/<lang>/<HHMM>.ics` and a `_headers` that serves them as `text/calendar`.
7. Generates `dist/sw.js`: everything precached at install (sounds included), two caches named after a content hash (`neyen-shell-<hash>`, `neyen-sounds-<hash>`), cache-first, navigations served their own cached page or `index.html`; `/reminder/*` always from the network. A new version activates at once and is used from the next load. Never hand-edit `sw.js`.
