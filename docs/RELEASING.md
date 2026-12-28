# Releasing Trackmark

Releases are fully automatic (`.github/workflows/release.yml`).

1. Every push to `main` (except docs, `*.md`, `site/**`, `store-assets/**`) or a manual dispatch runs the pipeline. Commits containing `[skip ci]` or `chore(release)` are ignored.
2. `scripts/release/next-version.mjs` takes the highest `vX.Y.Z` tag and increments the patch (`1.0.0` -> `1.0.1`).
3. `scripts/release/set-version.mjs` stamps `extension/manifest.json`, `package.json`, `package-lock.json`, `core/Cargo.toml` and `core/Cargo.lock`.
4. The extension is built and packaged as:
   - `Trackmark-X.Y.Z-chrome-extension.zip`
   - `Trackmark-X.Y.Z-edge-extension.zip` (same Chromium MV3 package)
   - `checksums-sha256.txt`
5. Only if the build succeeds, the tag and GitHub Release are created, then the stamped versions are committed back to `main` as `chore(release): vX.Y.Z [skip ci]`.

Firefox is not packaged: the manifest uses a `background.service_worker`, which Firefox does not support, and has no Gecko add-on ID.

## Secrets
`LASTFM_API_KEY`, `LASTFM_API_SECRET` (32 characters each; the build fails without them).

## Minor / major
Actions -> Release -> Run workflow -> choose `bump` = `minor` or `major`.

## Updates for users
Extensions have no silent installer. Chrome and Edge update installed extensions automatically from their stores (Chrome Web Store, Edge Add-ons) after you upload the new zip and it passes review. The GitHub zips are for store submission and manual or unpacked installs, which do not auto-update. A self-hosted `update_url` is not used: Chrome only honors it for policy-installed extensions on most platforms.


## Ed25519 Checksum Signing Public Key
Releases automatically sign `checksums-sha256.txt` → `checksums-sha256.txt.sig` using the repository's `UPDATE_SIGNING_PRIVATE_KEY` secret. Verify with:
```sh
node scripts/release/sign-checksums.mjs --verify checksums-sha256.txt checksums-sha256.txt.sig MCowBQYDK2VwAyEAjeRgJkVZQi5n7gFdB7PFPj0FpXkp6+o9OSyZ5+GSXlw=
```
