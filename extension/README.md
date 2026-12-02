# Extension notes

Trackmark watches desktop YouTube Music and verified music videos on YouTube,
then sends qualifying plays directly to Last.fm. The extension has no project
server or cross-device history sync.

## Engine

- Rust/WebAssembly counts observed playback and signs Last.fm requests.
- TypeScript reads player state, verifies YouTube music, and builds metadata.
- A completed repeat starts a fresh playback instance; player updates within one
  listen do not create extra scrobbles.
- React and Framer Motion power the popup and settings page.
- Account authorization, preferences, and retryable scrobbles stay in Chrome
  storage.

For build, test, package, and store-upload steps, see the root
[BUILD.md](../BUILD.md).

## Metadata and artwork

The YouTube engine checks category data, YouTube Music recognition, official
Topic descriptions, chapters, and carefully filtered title patterns. Unknown
videos are skipped. Recognition is best-effort; no title heuristic can
guarantee every upload is music.

For regular YouTube videos, Trackmark uses the visible video title and channel
name as the track and artist. It does not guess an artist by splitting the
video title. When a clear chapter is playing, its chapter title is used.

Trackmark sends artist, track, album, and duration where available. Last.fm
chooses artwork from its own catalog; its scrobble API does not accept a cover
image from the extension.

## Updates

Install Trackmark from the
[Chrome Web Store](https://chromewebstore.google.com/detail/ejkdfdfnnnjfpcadkelcnobjnkcbepp?utm_source=item-share-cb)
for automatic updates. A GitHub ZIP loaded as an unpacked extension does not
self-update; download the new package and reload it manually. There is no
separate updater server or settings toggle.

Last.fm application credentials are included in distributed extension files
and are visible to users. Do not include a Last.fm account session key in a
build.
