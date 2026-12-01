# Build and install

## Requirements

- Node.js 22+
- Rust with the `wasm32-unknown-unknown` target
- `wasm-pack` (`cargo install wasm-pack --locked`)
- A Last.fm API key and shared secret for a working build

## Local production-test build

From the repository root, run in PowerShell:

```powershell
Set-Location .\extension
Copy-Item .env.example .env.local
```

Edit `extension/.env.local` with the publisher's 32-character
`LASTFM_API_KEY` and `LASTFM_API_SECRET`. Keep this ignored local file private.
The shared secret is bundled into the extension and is inspectable by users.

When registering the Last.fm API application, use:

| Field | Value |
| --- | --- |
| Application name | `Trackmark` |
| Description | `Scrobbles YouTube Music playback to Last.fm from desktop Chrome.` |
| Application homepage | `https://trackmark.kuberbassi.com/` |
| Callback URL | Leave blank. Trackmark uses Last.fm's desktop/mobile token flow, not a web callback. |

```powershell
npm ci
npm run check
npm run test:core
npm run package
Compress-Archive -Path .\dist\* -DestinationPath .\trackmark.zip -Force
```

The ZIP contains `manifest.json` at its root. Extract it, open
`chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
Keep the extracted folder in place while testing.

## Publish later

- **Chrome Web Store:** upload `trackmark.zip` in the Developer Dashboard and
  submit the listing for review. Chrome updates Store installs automatically.
- **GitHub ZIP:** update the versions in `extension/manifest.json` and
  `extension/package.json`, then push a matching `vX.Y.Z` tag. The release
  workflow needs Actions secrets `LASTFM_API_KEY` and `LASTFM_API_SECRET`.
  ZIP installs must be updated manually.
- **Product site:** run `npm run build:site` from `extension`. GitHub Pages
  deploys on pushes to `main` after Pages is enabled in repository settings.

See [extension/README.md](extension/README.md) for the full publishing steps.
