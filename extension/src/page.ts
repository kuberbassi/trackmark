import type { YouTubeMetadata } from './shared';
import { hasPlaybackRestarted, isMusicSource } from './shared';
import {
  getYouTubeVideoTrackMetadata,
  parseYouTubeTitle,
} from './youtube-title';

(() => {
  const SOURCE = 'trackmark-youtube-page';
  const CLEANUP_KEY = '__trackmarkYoutubeCleanup';
  const UPDATE_INTERVAL_MS = 4000;
  const MIN_REPORT_INTERVAL_MS = 1000;
  const MUTATION_REPORT_INTERVAL_MS = 500;
  const isYouTubeMusic = window.location.hostname === 'music.youtube.com';
  let activeTrackKey = '';
  let instanceId = '';
  let startedAtSeconds = 0;
  let wasPlaying = false;
  let ended = false;
  let instanceStarted = false;
  let lastTimeSeconds = 0;
  let lastPayload = '';
  let lastReportAtMilliseconds = 0;
  let lastMutationReportAtMilliseconds = 0;
  let observer: MutationObserver | undefined;
  let intervalId: number | undefined;
  const metadataByVideoId = new Map<string, YouTubeMetadata>();
  const pendingMetadata = new Set<string>();
  const lastMetadataRequestAt = new Map<string, number>();
  const metadataTimeouts = new Map<string, number>();
  const attachedVideoListeners = new Map<
    HTMLVideoElement,
    Map<string, EventListener>
  >();
  const pageWindow = window as Window & {
    [CLEANUP_KEY]?: () => void;
  };
  pageWindow[CLEANUP_KEY]?.();

  function getVideo(): HTMLVideoElement | null {
    return (
      document.querySelector<HTMLVideoElement>(
        'ytd-miniplayer[active] video, #movie_player video',
      ) ?? document.querySelector<HTMLVideoElement>('video')
    );
  }

  function getVideoId(): string {
    if (!isYouTubeMusic) {
      const miniPlayerHref = document.querySelector<HTMLAnchorElement>(
        'ytd-miniplayer[active] [selected] a',
      )?.href;
      if (miniPlayerHref) {
        const miniPlayerId = new URL(miniPlayerHref, window.location.origin)
          .searchParams.get('v');
        if (miniPlayerId) return miniPlayerId;
      }

      const watchFlexyId = document
        .querySelector('ytd-watch-flexy')
        ?.getAttribute('video-id');
      if (watchFlexyId) return watchFlexyId;
    }

    return new URLSearchParams(window.location.search).get('v') ?? '';
  }

  function getText(selectors: string[]): string {
    for (const selector of selectors) {
      const text = document.querySelector(selector)?.textContent?.trim();
      if (text) return text;
    }
    return '';
  }

  function getRawTitle(): string {
    const mediaSessionTitle = isYouTubeMusic
      ? navigator.mediaSession?.metadata?.title?.trim()
      : '';
    if (mediaSessionTitle) return mediaSessionTitle;

    const selectors = isYouTubeMusic
      ? ['ytmusic-player-bar .title', 'ytmusic-miniplayer .title']
      : [
          '#title h1 yt-formatted-string',
          'ytd-watch-metadata h1',
          '.html5-video-player .ytp-title-link',
        ];
    const pageTitle = getText(selectors);
    if (pageTitle) return pageTitle;
    return isYouTubeMusic
      ? navigator.mediaSession?.metadata?.title?.trim() ?? ''
      : '';
  }

  function getRawArtist(): string {
    const mediaSessionArtist = isYouTubeMusic
      ? navigator.mediaSession?.metadata?.artist?.trim()
      : '';
    if (mediaSessionArtist) {
      return mediaSessionArtist.replace(/\s+-\s+Topic$/i, '').trim();
    }

    const selectors = isYouTubeMusic
      ? ['ytmusic-player-bar .byline', 'ytmusic-miniplayer .byline']
      : [
          '#owner #channel-name yt-formatted-string',
          'ytd-channel-name a',
          '#upload-info #channel-name',
        ];
    const element = selectors
      .map((selector) => document.querySelector(selector))
      .find((candidate) => candidate?.textContent?.trim());
    const artist =
      element?.querySelector('a')?.textContent?.trim() ??
      element?.textContent?.trim() ??
      '';
    if (artist) {
      const bylineArtist = isYouTubeMusic
        ? artist.split(/\s*[·•]\s*/, 1)[0].trim()
        : artist;
      return bylineArtist.replace(/\s+-\s+Topic$/i, '').trim();
    }
    return isYouTubeMusic
      ? mediaSessionArtist ?? ''
      : '';
  }

  function getYouTubeChannelName(): string {
    const selectors = [
      'ytd-watch-metadata #owner #channel-name a',
      'ytd-watch-metadata #owner #channel-name yt-formatted-string',
      'ytd-watch-metadata ytd-channel-name #text',
      '#owner #channel-name a',
      '#owner #channel-name yt-formatted-string',
      '#owner #channel-name #text',
      'ytd-channel-name #text',
      '#upload-info #channel-name a',
      '#upload-info #channel-name yt-formatted-string',
      '#upload-info #channel-name',
    ];
    const element = selectors
      .map((selector) => document.querySelector(selector))
      .find((candidate) => candidate?.textContent?.trim());
    return (
      element?.querySelector('a')?.textContent?.trim() ??
      element?.textContent?.trim() ??
      ''
    );
  }

  function getDescription(): string {
    return getText([
      '#description-inline-expander',
      '#description',
      'ytd-text-inline-expander',
    ]);
  }

  function cleanMetadata(value: string): string {
    return value
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/^\s*(?:\d{1,2}[.)]|\(\d{1,2}\)\.)\s*/, '')
      .trim();
  }

  function parseTimestamp(value: string): number | null {
    const match = value.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const hours = match[1] ? Number(match[1]) : 0;
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    return hours * 3600 + minutes * 60 + seconds;
  }

  function findChapter(
    video: HTMLVideoElement,
    description: string,
  ): { start: number; duration: number; title: string } | null {
    const chapterElement = document.querySelector(
      '.html5-video-player .ytp-chapter-title-content',
    );
    const visibleTitle = chapterElement?.textContent?.trim();
    if (
      !visibleTitle ||
      /^in this video$/i.test(visibleTitle) ||
      document.querySelector('.ytp-chapter-title-content.sponsorBlock-segment-title')
    ) {
      return null;
    }

    const chapters = description
      .split(/\r?\n/)
      .map((line) => {
        const match = line.match(
          /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s*(?:[-–—]\s*)?(.+?)\s*$/,
        );
        const start = match ? parseTimestamp(match[1]) : null;
        return start === null ? null : { start, title: match?.[2] ?? '' };
      })
      .filter((chapter): chapter is { start: number; title: string } => chapter !== null)
      .sort((left, right) => left.start - right.start);

    if (chapters.length < 2) return null;
    let activeIndex = -1;
    for (let index = 0; index < chapters.length; index += 1) {
      if (chapters[index].start <= video.currentTime) activeIndex = index;
      else break;
    }
    if (activeIndex < 0) return null;

    const active = chapters[activeIndex];
    const end =
      chapters[activeIndex + 1]?.start ??
      (Number.isFinite(video.duration) ? video.duration : 0);
    const duration = end - active.start;
    if (duration <= 0) return null;
    return {
      start: active.start,
      duration,
      title: active.title || visibleTitle,
    };
  }

  function requestYouTubeMetadata(videoId: string): void {
    const cached = metadataByVideoId.get(videoId);
    if (
      pendingMetadata.has(videoId) ||
      (cached &&
        (cached.isMusic !== null ||
          Date.now() - (lastMetadataRequestAt.get(videoId) ?? 0) < 30_000))
    ) {
      return;
    }
    pendingMetadata.add(videoId);
    lastMetadataRequestAt.set(videoId, Date.now());
    window.postMessage(
      { source: SOURCE, type: 'YOUTUBE_METADATA_REQUEST', videoId },
      window.location.origin,
    );
    const timeoutId = window.setTimeout(() => {
      metadataTimeouts.delete(videoId);
      if (!pendingMetadata.delete(videoId)) return;
      cacheMetadata(videoId, {
        category: null,
        isMusic: null,
        musicSource: null,
        artist: null,
        title: null,
        album: null,
      });
      report(true);
    }, 35_000);
    metadataTimeouts.set(videoId, timeoutId);
  }

  function cacheMetadata(videoId: string, metadata: YouTubeMetadata): void {
    metadataByVideoId.set(videoId, metadata);
    if (metadataByVideoId.size <= 200) return;
    const oldestVideoId = metadataByVideoId.keys().next().value;
    if (!oldestVideoId) return;
    metadataByVideoId.delete(oldestVideoId);
    lastMetadataRequestAt.delete(oldestVideoId);
    pendingMetadata.delete(oldestVideoId);
    const timeoutId = metadataTimeouts.get(oldestVideoId);
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    metadataTimeouts.delete(oldestVideoId);
  }

  function handleMetadataResult(event: MessageEvent<unknown>): void {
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
      videoId?: unknown;
      metadata?: unknown;
    };
    if (
      message.source !== SOURCE ||
      message.type !== 'YOUTUBE_METADATA_RESULT' ||
      typeof message.videoId !== 'string' ||
      !message.metadata ||
      typeof message.metadata !== 'object'
    ) {
      return;
    }

    const metadata = message.metadata as Partial<YouTubeMetadata>;
    const timeoutId = metadataTimeouts.get(message.videoId);
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    metadataTimeouts.delete(message.videoId);
    pendingMetadata.delete(message.videoId);
    cacheMetadata(message.videoId, {
      category: typeof metadata.category === 'string' ? metadata.category : null,
      isMusic: typeof metadata.isMusic === 'boolean' ? metadata.isMusic : null,
      musicSource: isMusicSource(metadata.musicSource)
        ? metadata.musicSource
        : null,
      artist: typeof metadata.artist === 'string' ? metadata.artist : null,
      title: typeof metadata.title === 'string' ? metadata.title : null,
      album: typeof metadata.album === 'string' ? metadata.album : null,
    });
    report(true);
  }
  window.addEventListener('message', handleMetadataResult);

  function readSnapshot(): Record<string, unknown> | null {
    const video = getVideo();
    if (!video) return null;

    const videoId = getVideoId();
    if (!isYouTubeMusic && !videoId) return null;

    const metadata = isYouTubeMusic ? undefined : metadataByVideoId.get(videoId);
    if (!isYouTubeMusic && !metadata) requestYouTubeMetadata(videoId);
    const description = isYouTubeMusic ? '' : getDescription();
    const chapter = isYouTubeMusic ? null : findChapter(video, description);
    const parsedChapter = chapter ? parseYouTubeTitle(chapter.title) : null;
    const videoTrack = isYouTubeMusic
      ? null
      : getYouTubeVideoTrackMetadata(
          getRawTitle(),
          getYouTubeChannelName(),
        );
    const title = isYouTubeMusic
      ? cleanMetadata(getRawTitle())
      : chapter
        ? cleanMetadata(parsedChapter?.title || chapter.title)
        : videoTrack?.title ?? '';
    const artist = isYouTubeMusic
      ? cleanMetadata(getRawArtist())
      : videoTrack?.artist ?? '';
    const album =
      (isYouTubeMusic ? navigator.mediaSession?.metadata?.album?.trim() : '') ||
      metadata?.album ||
      '';
    const trackId = chapter
      ? `${videoId}:${chapter.start}`
      : videoId || `${artist}\u0000${title}`;

    if (!title || !artist || !trackId) return null;

    const musicEligibility = isYouTubeMusic
      ? 'allowed'
      : !metadata
        ? 'pending'
        : metadata.isMusic === true
          ? 'allowed'
          : metadata.isMusic === false
            ? 'blocked'
            : 'unknown';
    const isAd = Boolean(
      document.querySelector(
        'ytmusic-miniplayer.advertisement, .ytmusic-player-bar.advertisement, ytmusic-player-bar #ad-badge, .html5-video-player.ad-showing, #movie_player.ad-showing',
      ),
    );
    const nowPlaying = !video.paused && !video.ended;
    const isPlaying = nowPlaying && !isAd;
    const currentTimeSeconds = chapter
      ? Math.max(0, video.currentTime - chapter.start)
      : video.currentTime;
    const durationSeconds = chapter ? chapter.duration : video.duration;

    if (trackId !== activeTrackKey) {
      activeTrackKey = trackId;
      instanceId = crypto.randomUUID();
      startedAtSeconds = 0;
      instanceStarted = false;
      ended = false;
      lastTimeSeconds = currentTimeSeconds;
    } else if (
      isPlaying &&
      hasPlaybackRestarted(
        ended,
        lastTimeSeconds,
        currentTimeSeconds,
        durationSeconds,
        wasPlaying,
      )
    ) {
      instanceId = crypto.randomUUID();
      startedAtSeconds = 0;
      instanceStarted = false;
      ended = false;
    }

    if (isPlaying && !instanceStarted) {
      startedAtSeconds = Math.floor(Date.now() / 1000);
      instanceStarted = true;
    }

    if (video.ended) ended = true;
    wasPlaying = isPlaying;
    lastTimeSeconds = currentTimeSeconds;

    return {
      videoId,
      trackId,
      instanceId,
      musicEligibility,
      musicSource: isYouTubeMusic ? 'youtube-music' : metadata?.musicSource ?? null,
      title,
      artist,
      album,
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : 0,
      currentTimeSeconds: Number.isFinite(currentTimeSeconds)
        ? currentTimeSeconds
        : 0,
      playbackRate: Number.isFinite(video.playbackRate) ? video.playbackRate : 1,
      seeking: video.seeking,
      startedAtSeconds,
      playing: isPlaying,
      isAd,
    };
  }

  function report(force = false): void {
    const now = Date.now();
    if (!force && now - lastReportAtMilliseconds < MIN_REPORT_INTERVAL_MS) {
      return;
    }
    const payload = readSnapshot();
    if (!payload) return;
    const serialized = JSON.stringify(payload);
    if (!force && serialized === lastPayload) return;
    lastPayload = serialized;
    lastReportAtMilliseconds = now;
    window.postMessage(
      {
        source: SOURCE,
        type: 'PLAYER_UPDATE',
        payload: { ...payload, observedAtMilliseconds: now },
      },
      window.location.origin,
    );
  }

  function attachVideoEvents(): void {
    const video = getVideo();
    if (!video) return;
    for (const [attachedVideo, listeners] of attachedVideoListeners) {
      if (attachedVideo === video) return;
      for (const [eventName, listener] of listeners) {
        attachedVideo.removeEventListener(eventName, listener);
      }
      attachedVideoListeners.delete(attachedVideo);
    }
    const listeners = new Map<string, EventListener>();
    for (const eventName of [
      'play',
      'playing',
      'pause',
      'ended',
      'loadedmetadata',
      'seeking',
      'seeked',
      'timeupdate',
    ]) {
      const listener: EventListener = () =>
        report(eventName !== 'timeupdate');
      listeners.set(eventName, listener);
      video.addEventListener(eventName, listener);
    }
    attachedVideoListeners.set(video, listeners);
  }

  function initialize(): void {
    attachVideoEvents();
    report(true);
    if (intervalId === undefined) {
      intervalId = window.setInterval(() => {
        attachVideoEvents();
        report();
      }, UPDATE_INTERVAL_MS);
    }
  }

  let updateQueued = false;
  let updateFrameId: number | undefined;
  observer = new MutationObserver(() => {
    if (
      updateQueued ||
      Date.now() - lastMutationReportAtMilliseconds <
        MUTATION_REPORT_INTERVAL_MS
    ) {
      return;
    }
    updateQueued = true;
    updateFrameId = window.requestAnimationFrame(() => {
      updateFrameId = undefined;
      updateQueued = false;
      const now = Date.now();
      if (now - lastMutationReportAtMilliseconds < MUTATION_REPORT_INTERVAL_MS) {
        return;
      }
      lastMutationReportAtMilliseconds = now;
      attachVideoEvents();
      report();
    });
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  window.addEventListener('yt-navigate-finish', initialize);
  document.addEventListener('yt-page-data-updated', initialize);
  initialize();

  const cleanup = () => {
    observer?.disconnect();
    if (intervalId !== undefined) window.clearInterval(intervalId);
    if (updateFrameId !== undefined) {
      window.cancelAnimationFrame(updateFrameId);
    }
    for (const [video, listeners] of attachedVideoListeners) {
      for (const [eventName, listener] of listeners) {
        video.removeEventListener(eventName, listener);
      }
    }
    attachedVideoListeners.clear();
    for (const timeoutId of metadataTimeouts.values()) {
      window.clearTimeout(timeoutId);
    }
    metadataTimeouts.clear();
    window.removeEventListener('message', handleMetadataResult);
    window.removeEventListener('yt-navigate-finish', initialize);
    document.removeEventListener('yt-page-data-updated', initialize);
    window.removeEventListener('pagehide', cleanup);
    if (pageWindow[CLEANUP_KEY] === cleanup) {
      delete pageWindow[CLEANUP_KEY];
    }
  };
  pageWindow[CLEANUP_KEY] = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
})();
