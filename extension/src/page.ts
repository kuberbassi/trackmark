(() => {
  const SOURCE = 'ytmusic-lastfm-page';
  const CLEANUP_KEY = '__ytMusicLastFmCleanup';
  const UPDATE_INTERVAL_MS = 4000;
  const MIN_REPORT_INTERVAL_MS = 1000;
  let activeTrackKey = '';
  let instanceId = '';
  let startedAtSeconds = 0;
  let wasPlaying = false;
  let ended = false;
  let instanceStarted = false;
  let lastTimeSeconds = 0;
  let lastPayload = '';
  let lastReportAtMilliseconds = 0;
  let observer: MutationObserver | undefined;
  let intervalId: number | undefined;
  const pageWindow = window as Window & {
    [CLEANUP_KEY]?: () => void;
  };
  pageWindow[CLEANUP_KEY]?.();

  function getVideo(): HTMLVideoElement | null {
    return document.querySelector('video');
  }

  function readSnapshot(): Record<string, unknown> | null {
    const video = getVideo();
    if (!video) return null;

    const metadata = navigator.mediaSession?.metadata;
    const titleElement = document.querySelector(
      'ytmusic-player-bar .title, ytmusic-miniplayer .title',
    );
    const bylineElement = document.querySelector(
      'ytmusic-player-bar .byline, ytmusic-miniplayer .byline',
    );
    const title =
      metadata?.title?.trim() || titleElement?.textContent?.trim() || '';
    const artist =
      metadata?.artist?.trim() ||
      bylineElement?.querySelector('a')?.textContent?.trim() ||
      bylineElement?.textContent?.trim() ||
      '';
    const album = metadata?.album?.trim() || '';
    const videoId =
      new URLSearchParams(window.location.search).get('v') ?? '';
    const trackId = videoId || `${artist}\u0000${title}`;

    if (!title || !artist || !trackId) return null;

    const nowPlaying = !video.paused && !video.ended;
    const isAd = Boolean(
      document.querySelector(
        'ytmusic-miniplayer.advertisement, .ytmusic-player-bar.advertisement, ytmusic-player-bar #ad-badge',
      ),
    );
    const isPlaying = nowPlaying && !isAd;

    if (trackId !== activeTrackKey) {
      activeTrackKey = trackId;
      instanceId = crypto.randomUUID();
      startedAtSeconds = 0;
      instanceStarted = false;
      ended = false;
      lastTimeSeconds = video.currentTime;
    } else if (
      isPlaying &&
      !wasPlaying &&
      (ended || (lastTimeSeconds > 10 && video.currentTime < 2))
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
    lastTimeSeconds = video.currentTime;

    return {
      trackId,
      instanceId,
      title,
      artist,
      album,
      durationSeconds: Number.isFinite(video.duration) ? video.duration : 0,
      currentTimeSeconds: Number.isFinite(video.currentTime)
        ? video.currentTime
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
      { source: SOURCE, payload },
      window.location.origin,
    );
  }

  function attachVideoEvents(): void {
    const video = getVideo();
    if (!video || video.dataset.lastfmListener === '1') return;
    video.dataset.lastfmListener = '1';
    const videoEvents = [
      'play',
      'playing',
      'pause',
      'ended',
      'loadedmetadata',
      'seeking',
      'seeked',
    ];
    for (const eventName of videoEvents) {
      video.addEventListener(eventName, () => report(true));
    }
  }

  function initialize(): void {
    attachVideoEvents();
    report(true);
    if (intervalId === undefined) {
      intervalId = window.setInterval(() => {
        attachVideoEvents();
        report(true);
      }, UPDATE_INTERVAL_MS);
    }
  }

  let updateQueued = false;
  observer = new MutationObserver(() => {
    if (updateQueued) return;
    updateQueued = true;
    window.requestAnimationFrame(() => {
      updateQueued = false;
      attachVideoEvents();
      report();
    });
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  initialize();

  const cleanup = () => {
    observer?.disconnect();
    if (intervalId !== undefined) window.clearInterval(intervalId);
    window.removeEventListener('pagehide', cleanup);
  };
  pageWindow[CLEANUP_KEY] = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
})();
