<div align="center">
  <img src="extension/assets/trackmark.svg" width="88" height="88" alt="Trackmark">
  <h1>Trackmark</h1>
  <p><strong>A playback-aware YouTube Music to Last.fm scrobbler.</strong></p>
  <p>Music verification, a Rust/WebAssembly playback engine, and local retries. No Trackmark account or sync server.</p>
  <p>
    <a href="https://trackmark.kuberbassi.com/">Website</a>
    · <a href="https://github.com/kuberbassi/trackmark/releases">GitHub releases</a>
    · <a href="https://chromewebstore.google.com/detail/ejkdfdfnnnjfpcadkelcnobjnkcbeppb?utm_source=item-share-cb">Chrome Web Store</a>
  </p>
</div>

## How it works

```mermaid
flowchart LR
    YT[YouTube Music or YouTube video] --> OBS[Browser player observer]
    OBS --> META[TypeScript metadata validation]
    OBS --> CORE[Rust and WebAssembly playback qualification]
    META --> CORE
    CORE --> SW[Extension service worker]
    SW -->|send| LASTFM[Last.fm]
    SW -->|temporary failure| QUEUE[Chrome local retry queue]
    QUEUE -->|retry| SW
```

Trackmark watches playback in desktop YouTube Music and verified music videos
on YouTube. The browser observer reads the player; TypeScript validates music
metadata and prepares the scrobble. Rust/WebAssembly counts listening time and
signs Last.fm API requests. The extension service worker sends qualifying plays
directly from the browser to Last.fm. Retryable scrobbles stay in Chrome local
storage; Trackmark has no listening-data server.

## Browser and WebAssembly boundary

The page observer reads player snapshots; the content script passes them to the service worker. TypeScript handles source and music eligibility, track identity, playback instances, Chrome storage, and Last.fm HTTP requests. The Rust/WebAssembly module calculates valid playback increments and thresholds, checks eligibility, and signs API parameters. The service worker persists current playback in Chrome session storage and the retry queue and settings in local storage. It sends the request to Last.fm; WebAssembly does not access the player or network directly.

## Playback qualification

Trackmark counts observed listening time, not elapsed wall-clock time. A pause,
an ad, or a large seek jump does not add listened time. Tracks of 30 seconds or less are skipped. The selected threshold can be set from 10% to 90% of the
track and is capped at four minutes. A playback instance is queued at most once; a completed replay creates a fresh instance and can qualify on its own. For example, a three-minute track at the default 50% setting needs 90 seconds of observed playback.

The Rust function compares the change in player position with elapsed observation time and playback rate. It rejects samples with pauses, ads, seeking, backwards movement, implausible jumps, or observation gaps over 90 seconds; it adds valid media-time progress to the play's total. This is an observation-based approximation, not a reconstruction of activity while the browser was not observing playback.

```mermaid
flowchart TD
    PLAY[Player reports active music] --> COUNT[Count observed listening]
    COUNT --> INTERRUPT{Paused, ad, or large seek?}
    INTERRUPT -->|Yes| COUNT
    INTERRUPT -->|No| THRESHOLD{Track and listening threshold met?}
    THRESHOLD -->|No| COUNT
    THRESHOLD -->|Yes| VERIFY{Music metadata verified?}
    VERIFY -->|No| SKIP[Skip the video]
    VERIFY -->|Yes| SEND[Send one scrobble for this play]
    SEND --> RESULT{Last.fm request succeeds?}
    RESULT -->|Yes| DONE[Update playback status]
    RESULT -->|Temporary failure| QUEUE[Keep it in local retry queue]
    QUEUE -->|Retry on next five-minute alarm| SEND
```

## Metadata validation

YouTube Music exposes its track metadata directly. On regular YouTube, Trackmark
checks music signals such as the video category, YouTube Music recognition,
official Topic descriptions, chapters, and filtered title patterns. For an
accepted video it uses the video title and channel name rather than trying to
guess an artist by splitting a generic title. Unknown videos are skipped;
recognition is best-effort and does not guarantee every upload is music.

## Retry reliability

The service worker stores a qualifying scrobble in `chrome.storage.local` before trying Last.fm immediately. Each playback instance has an ID so the same instance is not enqueued twice. Temporary network or service failures leave it queued for
retry; the queue is checked again on a five-minute alarm. Confirmed submissions
are removed. Permanent Last.fm rejection responses are removed instead of being
retried. The queue holds up to 1,000 entries and processes up to 50 per pass. If authorization expires, the queue is kept until the user reconnects. The queue and account session remain in the current Chrome profile; clearing extension storage removes them. Delivery still depends on Last.fm and the browser.

## What it does

- Counts real listening time; pauses, ads, and large seeks do not count. A
  completed repeat is counted once.
- Checks music metadata before scrobbling a YouTube video.
- Uses the YouTube video title and channel name instead of guessing an artist
  from the title.
- Shows playback and Last.fm status in the popup and on YouTube.
- Keeps failed scrobbles in a local retry queue.
- Can sync YouTube likes for verified music videos to Last.fm.
- Keeps account details and settings in the current Chrome profile.

Last.fm supplies artwork from its own catalog. Trackmark sends track metadata;
it cannot upload cover art through Last.fm's scrobble API.

## Install

- [Chrome Web Store](https://chromewebstore.google.com/detail/ejkdfdfnnnjfpcadkelcnobjnkcbeppb?utm_source=item-share-cb)
- [GitHub releases](https://github.com/kuberbassi/trackmark/releases)

Chrome Web Store installs update through Chrome. GitHub ZIP installs must be
updated manually.

## Build and test

See [BUILD.md](BUILD.md) for the short setup, test, and publishing steps.

```powershell
cd extension
npm ci
npm run check
npm run test:core
npm run test:youtube
```

## Project map

| Path | What it contains |
| --- | --- |
| `extension/src/` | YouTube playback engine and extension UI |
| `extension/core/` | Rust playback and signing logic |
| `site/src/` | Static project website |
| `.github/workflows/` | Website deployment and release builds |
| `BUILD.md` | Build and upload instructions |

## Privacy

Trackmark has no listening-data server. YouTube metadata is read to identify
music; scrobbles are sent directly to Last.fm. Last.fm session data stays in
Chrome storage. The extension's Last.fm application credentials are visible in
any distributed package and must not be treated as private.

See the [Trackmark privacy policy](https://trackmark.kuberbassi.com/privacy/).


Copyright © 2026 Kuber Bassi. Original project source code is licensed under the [GNU General Public License v3.0 only](LICENSE). Third-party components and assets retain their own licenses and notices.
