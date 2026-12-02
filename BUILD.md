# Build and install

## Requirements

- Node.js 22 or newer
- Rust with the `wasm32-unknown-unknown` target
- `wasm-pack` (`cargo install wasm-pack --locked`)
- A Last.fm API key and shared secret

## Build a test package

Open PowerShell in `extension` and create `.env.local` with the Last.fm
application key and secret. This file is ignored by Git. The credentials are
compiled into the extension package and can be seen by anyone who receives it.

```powershell
npm ci
npm run check
npm run test:core
npm run test:youtube
npm run package
tar.exe -a -c -f .\trackmark.zip -C .\dist manifest.json background.js content.js options.html options.js page.js popup.html popup.js ui.css assets fonts wasm icon16.png icon48.png icon128.png
```

The ZIP must contain `manifest.json` at its root. To test it, extract the ZIP,
open `chrome://extensions`, enable **Developer mode**, and choose **Load
unpacked**. Reload the YouTube tab after reloading the extension.

## Publish on Chrome Web Store

1. Sign in to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/).
2. Choose **Add new item** and upload `trackmark.zip`.
3. Add the name, short and full descriptions, screenshots, icon, support email,
   privacy disclosures, and distribution settings. Use the published
   [Trackmark privacy policy](https://trackmark.kuberbassi.com/privacy/) URL.
4. Submit for review. After approval, copy the listing URL and update the
   `chromeWebStoreUrl` value in `site/src/site.tsx` and install links in the
   root and extension READMEs.

Chrome handles updates for Store installs. No updater setting or server is
needed.

## GitHub and website

The release workflow runs on a matching `vX.Y.Z` tag and checks that the tag
matches the extension version. It builds `trackmark.zip` and attaches it to the
GitHub Release. The workflow currently needs `LASTFM_API_KEY` and
`LASTFM_API_SECRET` to build; those credentials are embedded in the package.

GitHub ZIP installs do not update themselves. Download a newer ZIP, extract it,
and reload the extension in `chrome://extensions`.

The website is static. GitHub Actions deploys it to GitHub Pages after pushes
to `main` when Pages is configured to use **GitHub Actions**.
