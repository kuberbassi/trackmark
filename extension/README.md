# Trackmark

Trackmark is a local-first Chrome extension. It observes playback in desktop
YouTube Music tabs and submits tracks directly to Last.fm. It requires no
hosted backend, account database, Google sign-in, or cron jobs.
Its popup is built with React and Framer Motion, honoring the browser's reduced
motion preference.

## Requirements

- Node.js and npm
- Rust toolchain with the `wasm32-unknown-unknown` target
- `wasm-pack` (`cargo install wasm-pack --locked`)
- A Last.fm API application registered by the extension publisher

Install the Rust target and builder if needed:

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --locked
```

The Last.fm application key and shared secret are compiled into the extension.
They are visible in published extension files and must not be treated as private
credentials. A user's Last.fm session remains in local Chrome extension storage.
The display font is bundled locally under the SIL Open Font License, included in
the release output.

## Configure and build

Run these commands from the `extension` directory:

```powershell
Copy-Item .env.example .env.local
# Set LASTFM_API_KEY and LASTFM_API_SECRET in .env.local.
npm install
npm run build
```

`npm run build` compiles the Rust core to WebAssembly and produces the
installable unpacked extension in `dist`. Load that folder from
`chrome://extensions` with Developer mode enabled.

## Publish on the Chrome Web Store

1. Register a Last.fm API application and set its 32-character key and secret
   in `extension/.env.local` (copy `.env.example` in this directory).
2. From `extension`, run `npm run package`, then create a ZIP with
   `Compress-Archive -Path .\dist\* -DestinationPath .\trackmark.zip -Force`.
   The ZIP must contain `manifest.json` at its root.
3. In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/),
   choose **Add new item**, upload the ZIP, complete the Store Listing,
   Privacy, and Distribution sections, and submit it for review.
4. Once published, replace the Trackmark search URL in `site/src/site.tsx`
   with the listing's permanent URL and publish the site.

Chrome manages updates for Store installs. No separate updater service is
needed. The Last.fm shared secret is embedded in the client extension and can
be inspected in a published package; it cannot be kept secret without a
trusted server.

## GitHub release ZIP

The `v*` GitHub Actions release workflow builds a ZIP and attaches it to a
GitHub Release. Before tagging a release, update the version in both
`extension/manifest.json` and `extension/package.json` so they match the tag
(for example, `v0.2.0`). Add repository Actions secrets named
`LASTFM_API_KEY` and `LASTFM_API_SECRET`; the build requires both.

To install a release ZIP manually, extract it, open `chrome://extensions`,
enable Developer mode, and choose **Load unpacked** to select the extracted
folder. These installs do not self-update; download the new ZIP and reload the
extension when a release is published.

## Product site

The Pages workflow builds `site/src` and deploys the static output to GitHub
Pages on pushes to `main`. Enable **Settings → Pages → Build and deployment →
GitHub Actions** in the repository once. The site has no Trackmark API or
data-processing backend.

## Local release package

For a release package outside GitHub Actions, `npm run package` refuses to
create a distribution build unless both publisher credentials are configured.
Zip the contents of `dist` for the Chrome Web Store:

```powershell
Compress-Archive -Path .\dist\* -DestinationPath .\trackmark.zip -Force
```

## Development checks

```powershell
npm run test:core
npm run check
npm run build
```

## Behavior and permissions

- Runs only on `https://music.youtube.com/*`.
- Uses local extension storage for Last.fm authorization, preferences, playback
  progress, and retryable scrobbles.
- Sends requests directly to `https://ws.audioscrobbler.com/2.0/`.
- Scrobbles tracks longer than 30 seconds after the selected 10–90% of the
  duration, or four minutes of observed playback, whichever comes first.
- Paused time and large seek jumps are not counted as listening time.
- No track metadata or credentials are sent to a project-controlled server.

The extension needs the browser open with a YouTube Music tab to observe
playback. It does not import history from other devices or submit background
history snapshots.
