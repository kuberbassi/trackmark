<div align="center">
  <img src="extension/assets/trackmark.svg" width="92" height="92" alt="Trackmark logo">
  <h1>Trackmark</h1>
  <p><strong>Every play. Remembered.</strong></p>
  <p>A local-first Chrome extension that scrobbles desktop YouTube Music playback to Last.fm.</p>
  <p>
    <a href="https://chromewebstore.google.com/search/Trackmark">Chrome Web Store search</a>
    · <a href="https://github.com/kuberbassi/trackmark/releases/latest/download/trackmark.zip">Release ZIP (after first release)</a>
    · <a href="https://trackmark.kuberbassi.com/">Project site</a>
    · <a href="BUILD.md">Build & install</a>
  </p>
  <p><sub>The Chrome Web Store listing and first GitHub release are not live yet.</sub></p>
  <p>
    <a href="https://github.com/kuberbassi/trackmark/blob/main/LICENSE">
      <img src="https://img.shields.io/github/license/kuberbassi/trackmark?style=flat-square" alt="MIT license">
    </a>
    <a href="https://github.com/kuberbassi/trackmark">
      <img src="https://img.shields.io/badge/platform-Chrome%20desktop-171615?style=flat-square" alt="Chrome desktop">
    </a>
  </p>
</div>

## How it works

```mermaid
flowchart LR
    YT[YouTube Music player] --> PAGE[Page observer]
    PAGE --> BRIDGE[Content bridge]
    BRIDGE --> SW[Extension service worker]
    SW <--> STORE[(Local extension storage)]
    SW <--> WASM[Rust / WebAssembly core]
    SW -->|Direct HTTPS| LASTFM[Last.fm API]
    UI[React popup and settings] <--> SW
    SITE[Static product site] -. separate .-> PAGES[GitHub Pages]
```

The extension tracks observed playback, then sends qualifying scrobbles directly
to Last.fm. There is no Trackmark account server, hosted database, or
cross-device sync.

## What's included

| Feature | What it does |
| --- | --- |
| Playback-aware scrobbling | Counts listening time; ignores pauses, ads, and large seek jumps |
| Timing control | Choose a 10–90% threshold, capped at four minutes |
| Retry queue | Keeps failed scrobbles locally; retry or remove them in settings |
| Last.fm account | Authorize one account in the current Chrome profile |
| Rust/WASM core | Handles playback qualification and Last.fm request signing |

This is a focused Last.fm extension, **not a full Web Scrobbler port**. It does
not include other site connectors, cross-service account controls, or bulk
metadata editing.

## Project map

| Path | Purpose |
| --- | --- |
| `extension/src/page.ts`, `content.ts`, `background.ts` | Player observation, message bridge, and extension logic |
| `extension/core/` | Rust playback and signing core compiled to WebAssembly |
| `extension/src/popup.tsx`, `options.tsx`, `ui.css` | React/Framer Motion extension UI |
| `site/src/` | Animated static landing page, SEO, sitemap, and LLM references |
| `.github/workflows/` | GitHub Pages deployment and tagged ZIP releases |
| `BUILD.md` | Short build, test, and installation guide |

Old hosted-app, Supabase, and Vercel source is not part of this project. The
site is static and does not receive listening data.

## Build and privacy

Start with [BUILD.md](BUILD.md). Chrome Web Store installs update through
Chrome after publication. GitHub ZIP installs are manual and do not self-update.

The Last.fm API shared secret is embedded in the client extension and can be
inspected in its published files. Do not treat it as a private credential.

## Links

- [Project site](https://trackmark.kuberbassi.com/)
- [GitHub releases](https://github.com/kuberbassi/trackmark/releases)
- [Contact Kuber Bassi](mailto:me@kuberbassi.com)
- [MIT license](LICENSE)
