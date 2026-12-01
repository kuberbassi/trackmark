import type {
  ExtensionStatus,
  PlayerSnapshot,
  YouTubeMetadata,
} from './shared';
import {
  getErrorMessage,
  isMusicSource,
  sendExtensionRuntimeMessage,
} from './shared';

const PAGE_SOURCE = 'trackmark-youtube-page';
const youtubeMetadata = new Map<string, YouTubeMetadata>();
const metadataRequests = new Set<string>();
const lastMetadataRequestAt = new Map<string, number>();
let latestSnapshot: PlayerSnapshot | undefined;

async function sendRuntimeMessage(message: object): Promise<unknown> {
  return sendExtensionRuntimeMessage(() => chrome.runtime, message);
}

function readYouTubeMetadata(value: unknown): YouTubeMetadata {
  if (!value || typeof value !== 'object') {
    return {
      category: null,
      isMusic: null,
      musicSource: null,
      artist: null,
      title: null,
      album: null,
    };
  }
  const metadata = value as Partial<YouTubeMetadata>;
  return {
    category: typeof metadata.category === 'string' ? metadata.category : null,
    isMusic: typeof metadata.isMusic === 'boolean' ? metadata.isMusic : null,
    musicSource: isMusicSource(metadata.musicSource)
      ? metadata.musicSource
      : null,
    artist: typeof metadata.artist === 'string' ? metadata.artist : null,
    title: typeof metadata.title === 'string' ? metadata.title : null,
    album: typeof metadata.album === 'string' ? metadata.album : null,
  };
}

let statusHost: HTMLElement | null = null;
let statusLabel: HTMLSpanElement | null = null;
let statusSource: HTMLSpanElement | null = null;
let lastStatusText = '';
let lastPlayerUpdateError = '';

function renderYouTubeStatus(status: ExtensionStatus): void {
  if (
    window.location.hostname !== 'www.youtube.com' &&
    window.location.hostname !== 'music.youtube.com'
  ) {
    return;
  }
  const titleElement =
    document.querySelector<HTMLElement>(
      'ytd-watch-metadata h1, ytmusic-player-bar .title',
    );
  if (!titleElement) return;

  if (!statusHost || !statusHost.isConnected) {
    statusHost = document.createElement('span');
    statusHost.style.cssText = 'display:inline-flex;margin-top:5px;max-width:100%;';
    const shadow = statusHost.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent =
      ':host{font:500 11px/1.35 Arial,sans-serif;color:#fff} .badge{display:inline-flex;align-items:center;gap:6px;border:1px solid #ffffff30;border-radius:999px;background:#171717d9;padding:4px 9px} .dot{width:6px;height:6px;border-radius:50%;background:#ed3028;flex:none} .source{color:#c9c4bd}';
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.setAttribute('role', 'status');
    badge.setAttribute('aria-live', 'polite');
    const dot = document.createElement('span');
    dot.className = 'dot';
    const label = document.createElement('span');
    const source = document.createElement('span');
    source.className = 'source';
    badge.append(dot, label, source);
    shadow.append(style, badge);
    statusLabel = label;
    statusSource = source;
  }

  if (statusHost.parentElement !== titleElement.parentElement) {
    titleElement.insertAdjacentElement('afterend', statusHost);
  } else if (titleElement.nextElementSibling !== statusHost) {
    titleElement.insertAdjacentElement('afterend', statusHost);
  }

  const track = status.currentTrack;
  const label = !track
    ? 'Waiting for playback'
    : track.isAd
      ? 'Advertisement · not scrobbling'
      : track.musicEligibility === 'pending'
        ? 'Checking music recognition'
        : track.musicEligibility === 'unknown'
          ? 'Music verification unavailable'
          : track.musicEligibility === 'blocked'
            ? 'Not recognized as music'
            : track.scrobbleState === 'scrobbled'
              ? 'Scrobbled to Last.fm'
              : track.scrobbleState === 'ignored'
                ? 'Ignored by Last.fm'
                : track.scrobbleState === 'queued'
                  ? 'Queued for Last.fm'
                  : track.nowPlayingSent
                    ? 'Now Playing on Last.fm'
                    : !status.enabled
                      ? 'Auto scrobble paused'
                    : track.playing
                      ? 'Playing · scrobbling enabled'
                      : 'Paused';
  const source =
    track?.musicSource === 'youtube-category'
      ? 'Music category'
      : track?.musicSource === 'youtube-music'
        ? 'YouTube Music'
        : track?.musicSource === 'topic-description'
          ? 'Topic metadata'
          : track?.musicSource === 'title-pattern'
            ? 'Song title pattern'
          : '';
  const fullText = `Trackmark: ${label}${source ? ` · ${source}` : ''}`;
  if (fullText !== lastStatusText) {
    if (statusLabel) statusLabel.textContent = label;
    if (statusSource) statusSource.textContent = source ? `· ${source}` : '';
    statusHost.title = fullText;
    lastStatusText = fullText;
  }
}

function publishMetadata(videoId: string, metadata: YouTubeMetadata): void {
  youtubeMetadata.set(videoId, metadata);
  if (youtubeMetadata.size > 200) {
    const oldestVideoId = youtubeMetadata.keys().next().value;
    if (oldestVideoId) youtubeMetadata.delete(oldestVideoId);
  }
  metadataRequests.delete(videoId);
  window.postMessage(
    {
      source: PAGE_SOURCE,
      type: 'YOUTUBE_METADATA_RESULT',
      videoId,
      metadata,
    },
    window.location.origin,
  );
}

function getCurrentYouTubeVideoId(): string {
  const videoId =
    new URLSearchParams(window.location.search).get('v') ??
    window.location.pathname.match(/^\/(?:shorts|live)\/([\w-]{11})/)?.[1] ??
    '';
  return /^[\w-]{11}$/.test(videoId) ? videoId : '';
}

function handleYouTubeLikeClick(event: MouseEvent): void {
  if (
    !event.isTrusted ||
    window.location.hostname !== 'www.youtube.com' ||
    !(event.target instanceof Element)
  ) {
    return;
  }
  const button = event.target.closest<HTMLButtonElement>(
    'ytd-watch-metadata like-button-view-model button[aria-pressed]',
  );
  if (!button) return;

  const videoId = getCurrentYouTubeVideoId();
  const wasLoved = button.getAttribute('aria-pressed') === 'true';
  window.setTimeout(() => {
    const currentButton = document.querySelector<HTMLButtonElement>(
      'ytd-watch-metadata like-button-view-model button[aria-pressed]',
    );
    const snapshot = latestSnapshot;
    if (
      !videoId ||
      getCurrentYouTubeVideoId() !== videoId ||
      !currentButton ||
      (currentButton.getAttribute('aria-pressed') === 'true') === wasLoved ||
      youtubeMetadata.get(videoId)?.isMusic !== true ||
      snapshot?.videoId !== videoId ||
      snapshot.musicEligibility !== 'allowed' ||
      !snapshot.artist.trim() ||
      !snapshot.title.trim()
    ) {
      return;
    }

    void sendRuntimeMessage({
      type: 'SET_TRACK_LOVED',
      videoId,
      loved: currentButton.getAttribute('aria-pressed') === 'true',
      artist: snapshot.artist,
      title: snapshot.title,
    })
      .then((response: unknown) => {
        if (response && typeof response === 'object' && 'error' in response) {
          console.warn(
            'Trackmark could not sync the Last.fm love state:',
            response.error,
          );
        }
      })
      .catch((error: unknown) => {
        console.warn('Trackmark could not sync the Last.fm love state.', error);
      });
  }, 500);
}

document.addEventListener('click', handleYouTubeLikeClick, true);

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (
    event.source !== window ||
    event.origin !== window.location.origin ||
    !event.data ||
    typeof event.data !== 'object'
  ) {
    return;
  }

  const message = event.data as {
    source?: unknown;
    type?: unknown;
    payload?: unknown;
    videoId?: unknown;
    metadata?: unknown;
  };
  if (message.source !== PAGE_SOURCE) return;

  if (
    message.type === 'YOUTUBE_METADATA_REQUEST' &&
    window.location.hostname === 'www.youtube.com' &&
    typeof message.videoId === 'string' &&
    /^[\w-]{11}$/.test(message.videoId) &&
    !metadataRequests.has(message.videoId) &&
    (!youtubeMetadata.has(message.videoId) ||
      (youtubeMetadata.get(message.videoId)?.isMusic === null &&
        Date.now() - (lastMetadataRequestAt.get(message.videoId) ?? 0) >=
          30_000))
  ) {
    const videoId = message.videoId;
    metadataRequests.add(videoId);
    lastMetadataRequestAt.set(videoId, Date.now());
    void sendRuntimeMessage({ type: 'FETCH_YOUTUBE_METADATA', videoId })
      .then((response: unknown) => {
        publishMetadata(videoId, readYouTubeMetadata(response));
      })
      .catch((error: unknown) => {
        console.warn('Trackmark could not verify this YouTube video.', error);
        publishMetadata(videoId, {
          category: null,
          isMusic: null,
          musicSource: null,
          artist: null,
          title: null,
          album: null,
        });
      });
    return;
  }

  if (message.type !== 'PLAYER_UPDATE' || !message.payload) return;

  const snapshot = message.payload as PlayerSnapshot;
  const isYouTube = window.location.hostname === 'www.youtube.com';
  const trustedMetadata = isYouTube
    ? youtubeMetadata.get(snapshot.videoId)
    : undefined;
  const musicEligibility = !isYouTube
    ? snapshot.musicEligibility
    : !trustedMetadata
      ? 'pending'
      : trustedMetadata.isMusic === true
        ? 'allowed'
        : trustedMetadata.isMusic === false
          ? 'blocked'
          : 'unknown';

  const enrichedSnapshot: PlayerSnapshot = {
    ...snapshot,
    musicEligibility,
    title:
      snapshot.trackId === snapshot.videoId
        ? trustedMetadata?.title || snapshot.title
        : snapshot.title,
    artist:
      snapshot.trackId === snapshot.videoId
        ? trustedMetadata?.artist || snapshot.artist
        : snapshot.artist,
    musicSource: isYouTube
      ? trustedMetadata?.musicSource ?? null
      : snapshot.musicSource,
  };
  latestSnapshot = enrichedSnapshot;

  void sendRuntimeMessage({
    type: 'PLAYER_UPDATE',
    payload: enrichedSnapshot,
  })
    .then((response: unknown) => {
      lastPlayerUpdateError = '';
      if (
        response &&
        typeof response === 'object' &&
        'currentTrack' in response
      ) {
        renderYouTubeStatus(response as ExtensionStatus);
      }
    })
    .catch((error: unknown) => {
      const message = getErrorMessage(error);
      if (message !== lastPlayerUpdateError) {
        console.warn('Trackmark could not report YouTube playback state.', error);
        lastPlayerUpdateError = message;
      }
    });
});
