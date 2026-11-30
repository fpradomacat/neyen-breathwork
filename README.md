# Neyen — the art of breathing

A guided breathing timer that runs in the browser and can be installed on your phone as an app (PWA).

**Live:** https://neyen.pradomacat.com

## What it does

Pick a technique and tap the circle. It asks how you feel (one tap, or skip), counts 3-2-1, and then the circle breathes with you: it grows and brightens as you inhale and gathers back as you exhale, over a living version of the sky-to-peach aura of [pradomacat.com](https://pradomacat.com). A voice guides the first few cycles.

| Technique         | Pattern (in · hold · out · hold)           | Good for |
| ----------------- | ------------------------------------------ | -------- |
| Cardiac Coherence | 5 · 0 · 5 · 0                              | Calm     |
| Box Breathing     | 4 · 4 · 4 · 4                              | Focus    |
| 4-7-8 Relaxing    | 4 · 7 · 8 · 0                              | Sleep    |
| Fire Breath       | 1 · 0 · 1 · 0 (auto-stops after 30 cycles) | Energy   |

- **Spanish and English**, each its own URL (`/` and `/en.html`), plus one page per technique and language (`/respiracion-4-7-8.html`, `/4-7-8-breathing.html`…).
- **Session length:** ∞ / 3 / 5 / 10 minutes.
- **Sound:** voice guide, phase cues, a breathing sound that follows the circle, and ambient music — each on or off, with a volume. Lock-screen controls pause it all.
- **Safety notes** for 4-7-8 and Fire Breath: on their card, and before the first session.
- **After each session:** your streak, and "how do you feel now?" next to how you started. From the second session, a one-tap daily reminder for your calendar. Everything stays on your device; there are no accounts.
- **About each technique:** the **i** on its card, and the full reading below the app (what Neyen is, how and when to practise each one, FAQ).
- Keeps the screen awake during a session, vibrates on each phase, works offline once loaded.
- **Keyboard:** **Space** starts or stops, **Esc** closes.

The previous version (dark theme, breathing tests, history screen) is tagged [`v2.1`](../../tree/v2.1).

## How it works

Plain HTML, CSS and vanilla JavaScript, no framework.

- **`index.html`** is the Spanish source page and **`style.css`** its only stylesheet.
- **`assets/js/main.js`** is the app: the breath engine, the dialogs, the sound, and the WebGL aura the circle magnifies. Data lives in small DOM-free modules next to it: `presets.js` (techniques), `i18n.js` (strings), `history.js` (practice and streak), `reminder-ics.js` (calendar reminder), `seo-content.js` (the reading under the app).
- **`build.js`** bundles and minifies everything into `dist/`, writes every language and technique page with its own title, canonical, `hreflang`, link preview and JSON-LD, plus `sitemap.xml` and `robots.txt`, and generates a service worker for offline use. Set `SITE_URL` to the public URL of the site.

Each technique has a folder in `assets/sounds/` with its phase cues (`<technique>-breathing.mp3`) and its voice guide (`-voice-es.mp3`, `-voice-en.mp3`), each exactly one breathing cycle long. The breathing sound is generated in code.

Timing runs on the Web Audio clock: the sounds, the circle and the counters follow one timeline, so they never drift apart.

## Running locally

You need [Node.js](https://nodejs.org/) (only for the build) and an HTTP server. Opening `index.html` directly as a file won't work properly, because audio loading needs `http://`.

### Development (source files)

1. Install the [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) extension in VS Code.
2. Open the **repository root folder** in VS Code. Asset paths start with `/`, so the server must serve from the root.
3. Right-click `index.html` and choose **Open with Live Server**, or click **Go Live** in the status bar.

The app opens at `http://127.0.0.1:5500` and reloads when you save a file.

Any other static server works too, for example `npx serve .`.

### Production build

```bash
npm install
npm run build
```

This writes the optimized site to `dist/`, including `sw.js`, the service worker that makes the app work offline. To test the build, serve the `dist/` folder as the server root. Either of these works:

- `npx serve dist`
- With Live Server, add `"liveServer.settings.root": "/dist"` to `.vscode/settings.json`, then click **Go Live**.

> **Tip:** when testing the build, the service worker caches the app. If you don't see your changes, hard-reload the page, or in DevTools go to **Application → Service Workers** and click **Unregister**.

### Testing on your phone

Testing on a real phone is the best way to check audio, wake lock, and vibration. Connect the phone to the same Wi-Fi network as your computer, then open `http://<your-computer-ip>:5500`.

Browsers only allow the service worker and screen wake lock on `localhost` or HTTPS. Over a LAN IP they won't work, but everything else will.

### Tests and formatting

```bash
npm test               # unit tests (history/streak, translations, presets, pages, reminder)
npm run format         # format the code with Prettier
npm run format:check   # check formatting without changing files
```

The unit tests cover the logic. For anything visual or audio-related, run the app and try it.

A pre-commit hook runs `npm test` before each commit and cancels it if the
tests fail. Activate it once per clone with `git config core.hooksPath .githooks`
(skip it in an emergency with `git commit --no-verify`).

### Adding a technique

1. Export into `assets/sounds/<name>/`: `<name>-breathing.mp3` (phase cues), `<name>-voice-es.mp3` and `<name>-voice-en.mp3`. Each file must be **exactly one cycle long** and start at the beginning of the inhale.
2. Add an entry to `assets/js/presets.js` with `soundDir: '<name>'` and its timings (fractions allowed, e.g. 5.5 s).
3. Add its copy and page slugs to `assets/js/seo-content.js` (both languages).
4. Run `npm test`: it checks that the preset is complete and its files exist.

## Support

If you enjoy it, you can [buy me a coffee](https://buymeacoffee.com/pradomacat) ☕ · [pradomacat.com](https://pradomacat.com) · [hola@pradomacat.com](mailto:hola@pradomacat.com)
