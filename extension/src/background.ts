import initWasm, {
  accumulate_played_seconds,
  scrobble_threshold_seconds,
  should_scrobble,
  sign_api_params,
} from './wasm/scrobble_core';
import type {
  ExtensionMessage,
  ExtensionStatus,
  PlayerSnapshot,
  QueuedScrobble,
  QueueSnapshot,
} from './shared';

const API_URL = 'https://ws.audioscrobbler.com/2.0/';
const SETTINGS_KEY = 'settings';
const QUEUE_KEY = 'scrobbleQueue';
const LAST_MESSAGE_KEY = 'lastMessage';
const CURRENT_PLAYBACK_KEY = 'currentPlayback';
const MAX_QUEUE_SIZE = 1000;
const DEFAULT_SCROBBLE_PERCENT = 50;
const playbackUpdateTasks = new Map<number, Promise<void>>();

interface Settings {
  sessionKey?: string;
  username?: string;
  pendingToken?: string;
  enabled?: boolean;
  scrobblePercent?: number;
}

interface PlaybackState extends PlayerSnapshot {
  playedSeconds: number;
  observedAtMilliseconds: number;
  scrobbled: boolean;
  nowPlayingSent: boolean;
  queueFull?: boolean;
}

interface LastFmError extends Error {
  code?: number;
}

const coreReady = initWasm(
  chrome.runtime.getURL('wasm/scrobble_core_bg.wasm'),
);

async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return (stored[SETTINGS_KEY] as Settings | undefined) ?? {};
}

async function setSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

function getScrobblePercent(settings: Settings): number {
  const percent = settings.scrobblePercent;
  if (typeof percent !== 'number' || !Number.isFinite(percent)) {
    return DEFAULT_SCROBBLE_PERCENT;
  }
  return Math.min(90, Math.max(10, Math.round(percent / 5) * 5));
}

async function getQueue(): Promise<QueuedScrobble[]> {
  const stored = await chrome.storage.local.get(QUEUE_KEY);
  return (stored[QUEUE_KEY] as QueuedScrobble[] | undefined) ?? [];
}

async function setLastMessage(message: string): Promise<void> {
  await chrome.storage.local.set({ [LAST_MESSAGE_KEY]: message });
}

function requireApiCredentials(): void {
  if (__LASTFM_API_KEY__.length !== 32 || __LASTFM_API_SECRET__.length !== 32) {
    throw new Error(
      'This build needs a valid 32-character Last.fm API key and secret. Set them in extension/.env.local and rebuild.',
    );
  }
}

async function lastFmRequest(
  params: Record<string, string>,
  authenticated = false,
): Promise<Record<string, unknown>> {
  await coreReady;
  requireApiCredentials();

  const settings = await getSettings();
  if (authenticated && !settings.sessionKey) {
    throw new Error('Connect a Last.fm account first.');
  }

  const signedParams: Record<string, string> = {
    ...params,
    api_key: __LASTFM_API_KEY__,
  };
  if (authenticated) {
    signedParams.sk = settings.sessionKey!;
  }
  signedParams.api_sig = sign_api_params(
    JSON.stringify(signedParams),
    __LASTFM_API_SECRET__,
  );
  signedParams.format = 'json';

  const response = await fetch(API_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: new URLSearchParams(signedParams),
  });

  let data: Record<string, unknown>;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new Error(`Last.fm returned an unreadable response (${response.status}).`);
  }

  if (!response.ok || data.error) {
    const error = new Error(
      typeof data.message === 'string'
        ? data.message
        : `Last.fm request failed (${response.status}).`,
    ) as LastFmError;
    error.code = typeof data.error === 'number' ? data.error : undefined;
    throw error;
  }
  return data;
}

async function beginAuthorization(): Promise<{ url: string }> {
  requireApiCredentials();
  const data = await lastFmRequest({ method: 'auth.gettoken' });
  const token = data.token;
  if (typeof token !== 'string' || !token) {
    throw new Error('Last.fm did not return an authorization token.');
  }

  const settings = await getSettings();
  await setSettings({ ...settings, pendingToken: token });
  return {
    url: `https://www.last.fm/api/auth/?api_key=${encodeURIComponent(__LASTFM_API_KEY__)}&token=${encodeURIComponent(token)}`,
  };
}

async function finishAuthorization(): Promise<{ username: string }> {
  const settings = await getSettings();
  if (!settings.pendingToken) {
    throw new Error('Start Last.fm authorization before finishing it.');
  }

  const data = await lastFmRequest({
    method: 'auth.getsession',
    token: settings.pendingToken,
  });
  const session = data.session as
    | { key?: unknown; name?: unknown }
    | undefined;
  if (typeof session?.key !== 'string' || typeof session.name !== 'string') {
    throw new Error('Last.fm did not return a valid user session.');
  }

  await setSettings({
    ...settings,
    sessionKey: session.key,
    username: session.name,
    pendingToken: undefined,
  });
  await setLastMessage(`Connected as ${session.name}.`);
  await flushQueue();
  return { username: session.name };
}

async function signOut(): Promise<void> {
  const settings = await getSettings();
  await setSettings({
    ...settings,
    sessionKey: undefined,
    username: undefined,
    pendingToken: undefined,
  });
  await setLastMessage('Disconnected from Last.fm. Pending scrobbles were kept.');
}

function makeScrobbleParams(scrobbles: QueuedScrobble[]): Record<string, string> {
  const params: Record<string, string> = { method: 'track.scrobble' };
  scrobbles.slice(0, 50).forEach((scrobble, index) => {
    params[`artist[${index}]`] = scrobble.artist;
    params[`track[${index}]`] = scrobble.title;
    params[`timestamp[${index}]`] = String(scrobble.timestamp);
    if (scrobble.album) {
      params[`album[${index}]`] = scrobble.album;
    }
  });
  return params;
}

async function submitNowPlaying(track: PlayerSnapshot): Promise<void> {
  try {
    const params: Record<string, string> = {
      method: 'track.updateNowPlaying',
      artist: track.artist,
      track: track.title,
    };
    if (track.album) params.album = track.album;
    if (track.durationSeconds > 0) {
      params.duration = String(Math.round(track.durationSeconds));
    }
    await lastFmRequest(params, true);
  } catch (error) {
    if ((error as LastFmError).code === 9) {
      const settings = await getSettings();
      await setSettings({ ...settings, sessionKey: undefined, username: undefined });
    }
    await setLastMessage(
      `Now Playing was not sent: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
}

async function flushQueue(): Promise<void> {
  if (flushQueueInProgress) return flushQueueInProgress;
  flushQueueInProgress = flushQueueImpl();
  try {
    await flushQueueInProgress;
  } finally {
    flushQueueInProgress = null;
  }
}

let flushQueueInProgress: Promise<void> | null = null;

async function flushQueueImpl(): Promise<void> {
  const settings = await getSettings();
  if (!settings.sessionKey) return;

  const queue = await getQueue();
  if (queue.length === 0) return;

  let submitted = 0;
  let ignored = 0;
  for (const scrobble of queue.slice(0, 50)) {
    try {
      const data = await lastFmRequest(makeScrobbleParams([scrobble]), true);
      const response = data.scrobbles as
        | {
            '@attr'?: {
              accepted?: string | number;
              ignored?: string | number;
            };
          }
        | undefined;
      if (!response?.['@attr']) {
        throw new Error('Last.fm did not confirm the scrobble.');
      }

      const accepted = Number(response['@attr'].accepted ?? 0);
      const ignoredCount = Number(response['@attr'].ignored ?? 0);
      if (accepted + ignoredCount !== 1) {
        throw new Error('Last.fm did not confirm whether the track was accepted or ignored.');
      }

      const currentQueue = await getQueue();
      await chrome.storage.local.set({
        [QUEUE_KEY]: currentQueue.filter((entry) => entry.id !== scrobble.id),
      });
      submitted += accepted;
      ignored += ignoredCount;
    } catch (error) {
      const code = (error as LastFmError).code;
      if (code === 9) {
        const current = await getSettings();
        await setSettings({ ...current, sessionKey: undefined, username: undefined });
        await setLastMessage('Last.fm authorization expired. Reconnect to submit queued tracks.');
      } else if (code === 11 || code === 16 || code === undefined) {
        await setLastMessage(
          `Scrobble queue retained for retry: ${error instanceof Error ? error.message : 'network error'}`,
        );
      } else {
        const currentQueue = await getQueue();
        await chrome.storage.local.set({
          [QUEUE_KEY]: currentQueue.filter((entry) => entry.id !== scrobble.id),
        });
        await setLastMessage(
          `Last.fm rejected a track (error ${code}); it was removed and will not be retried.`,
        );
        continue;
      }
      return;
    }
  }
  if (submitted > 0 || ignored > 0) {
    const sentMessage =
      submitted > 0
        ? `Scrobbled ${submitted} track${submitted === 1 ? '' : 's'}.`
        : '';
    const ignoredMessage =
      ignored > 0
        ? ` Last.fm ignored ${ignored} track${ignored === 1 ? '' : 's'} (for example, filtered metadata).`
        : '';
    await setLastMessage(`${sentMessage}${ignoredMessage}`.trim());
  }
}

async function enqueueScrobble(track: PlaybackState): Promise<boolean> {
  const queue = await getQueue();
  if (queue.some((entry) => entry.id === track.instanceId)) return true;
  if (queue.length >= MAX_QUEUE_SIZE) return false;

  queue.push({
    id: track.instanceId,
    artist: track.artist,
    title: track.title,
    album: track.album || undefined,
    timestamp: Math.floor(track.startedAtSeconds),
  });
  await chrome.storage.local.set({ [QUEUE_KEY]: queue });
  await flushQueue();
  return true;
}

function validSnapshot(snapshot: PlayerSnapshot): boolean {
  return (
    typeof snapshot?.trackId === 'string' &&
    snapshot.trackId.length <= 2000 &&
    typeof snapshot?.instanceId === 'string' &&
    snapshot.instanceId.length <= 500 &&
    typeof snapshot?.title === 'string' &&
    typeof snapshot?.artist === 'string' &&
    typeof snapshot?.album === 'string' &&
    typeof snapshot?.durationSeconds === 'number' &&
    Number.isFinite(snapshot.durationSeconds) &&
    typeof snapshot?.currentTimeSeconds === 'number' &&
    Number.isFinite(snapshot.currentTimeSeconds) &&
    typeof snapshot?.playbackRate === 'number' &&
    Number.isFinite(snapshot.playbackRate) &&
    snapshot.playbackRate > 0 &&
    snapshot.playbackRate <= 4 &&
    typeof snapshot?.seeking === 'boolean' &&
    typeof snapshot?.startedAtSeconds === 'number' &&
    Number.isFinite(snapshot.startedAtSeconds) &&
    typeof snapshot?.playing === 'boolean' &&
    typeof snapshot?.isAd === 'boolean' &&
    snapshot.title.trim().length > 0 &&
    snapshot.artist.trim().length > 0 &&
    snapshot.title.length <= 500 &&
    snapshot.artist.length <= 500 &&
    snapshot.album.length <= 500
  );
}

async function handlePlayerUpdate(
  snapshot: PlayerSnapshot,
  tabId: number | undefined,
): Promise<void> {
  if (tabId === undefined || !validSnapshot(snapshot)) return;
  const pending = playbackUpdateTasks.get(tabId);
  const task = (pending
    ? pending.catch(async (error: unknown) => {
        await setLastMessage(
          `Previous playback update failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      })
    : Promise.resolve()
  ).then(
    () => processPlayerUpdate(snapshot, tabId),
  );
  playbackUpdateTasks.set(tabId, task);
  try {
    await task;
  } finally {
    if (playbackUpdateTasks.get(tabId) === task) {
      playbackUpdateTasks.delete(tabId);
    }
  }
}

async function processPlayerUpdate(
  snapshot: PlayerSnapshot,
  tabId: number,
): Promise<void> {
  const key = `playback:${tabId}`;
  const stored = await chrome.storage.session.get(key);
  const previous = stored[key] as PlaybackState | undefined;
  const now = Date.now();
  const samePlay = previous?.instanceId === snapshot.instanceId;
  const state: PlaybackState = samePlay
    ? {
        ...previous,
        ...snapshot,
        playedSeconds: previous.playedSeconds,
        observedAtMilliseconds: now,
        scrobbled: previous.scrobbled,
        nowPlayingSent: previous.nowPlayingSent,
      }
    : {
        ...snapshot,
        playedSeconds: 0,
        observedAtMilliseconds: now,
        scrobbled: false,
        nowPlayingSent: false,
      };

  if (previous && samePlay) {
    await coreReady;
    state.playedSeconds = accumulate_played_seconds(
      previous.playedSeconds,
      previous.currentTimeSeconds,
      previous.observedAtMilliseconds,
      previous.playing,
      previous.isAd,
      previous.playbackRate,
      previous.seeking,
      snapshot.currentTimeSeconds,
      now,
      snapshot.isAd,
      snapshot.playbackRate,
      snapshot.seeking,
    );
  }

  await chrome.storage.session.set({ [key]: state });
  await chrome.storage.session.set({ [CURRENT_PLAYBACK_KEY]: state });

  if (state.queueFull) {
    if ((await getQueue()).length >= MAX_QUEUE_SIZE) return;
    state.queueFull = false;
    await chrome.storage.session.set({ [key]: state });
  }

  if (snapshot.isAd || !snapshot.title.trim() || !snapshot.artist.trim()) return;

  const settings = await getSettings();
  if (
    snapshot.playing &&
    !state.nowPlayingSent &&
    settings.enabled !== false &&
    settings.sessionKey
  ) {
    state.nowPlayingSent = true;
    await chrome.storage.session.set({ [key]: state });
    await submitNowPlaying(snapshot);
  }

  if (settings.enabled === false || state.scrobbled) return;
  await coreReady;
  if (
    should_scrobble(
      snapshot.durationSeconds,
      state.playedSeconds,
      state.scrobbled,
      getScrobblePercent(settings),
    )
  ) {
    state.scrobbled = true;
    await chrome.storage.session.set({ [key]: state });
    if (!(await enqueueScrobble(state))) {
      state.scrobbled = false;
      state.queueFull = true;
      await chrome.storage.session.set({ [key]: state });
      await setLastMessage(
        'Scrobble queue is full. The current track will be queued after older tracks are submitted.',
      );
    }
  }
}

async function getStatus(): Promise<ExtensionStatus> {
  await coreReady;
  const [settings, queue, messageData, playbackData] = await Promise.all([
    getSettings(),
    getQueue(),
    chrome.storage.local.get(LAST_MESSAGE_KEY),
    chrome.storage.session.get(CURRENT_PLAYBACK_KEY),
  ]);
  const playback = playbackData[CURRENT_PLAYBACK_KEY] as
    | PlaybackState
    | undefined;
  const scrobblePercent = getScrobblePercent(settings);
  const threshold =
    playback && playback.durationSeconds > 0
      ? scrobble_threshold_seconds(
          playback.durationSeconds,
          scrobblePercent,
        )
      : -1;

  return {
    connected: Boolean(settings.sessionKey),
    username: settings.username ?? null,
    pendingAuthorization: Boolean(settings.pendingToken),
    enabled: settings.enabled !== false,
    scrobblePercent,
    queueCount: queue.length,
    lastMessage:
      (messageData[LAST_MESSAGE_KEY] as string | undefined) ??
      'Ready when YouTube Music is playing.',
    currentTrack: playback
      ? {
          title: playback.title,
          artist: playback.artist,
          playing: playback.playing,
          playedSeconds: playback.playedSeconds,
          thresholdSeconds: threshold >= 0 ? threshold : null,
          isAd: playback.isAd,
        }
      : null,
  };
}

async function getQueueSnapshot(): Promise<QueueSnapshot> {
  const tracks = await getQueue();
  return {
    totalCount: tracks.length,
    tracks: tracks.slice(0, 50),
  };
}

async function handleMessage(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  switch (message.type) {
    case 'PLAYER_UPDATE':
      await handlePlayerUpdate(message.payload, sender.tab?.id);
      return { ok: true };
    case 'GET_STATUS':
      return getStatus();
    case 'AUTH_BEGIN':
      return beginAuthorization();
    case 'AUTH_FINISH':
      return finishAuthorization();
    case 'SIGN_OUT':
      await signOut();
      return { ok: true };
    case 'SET_ENABLED': {
      const settings = await getSettings();
      await setSettings({ ...settings, enabled: message.enabled });
      await setLastMessage(
        message.enabled ? 'Automatic scrobbling enabled.' : 'Automatic scrobbling paused.',
      );
      return { ok: true };
    }
    case 'SET_SCROBBLE_PERCENT': {
      if (
        !Number.isInteger(message.percent) ||
        message.percent < 10 ||
        message.percent > 90 ||
        message.percent % 5 !== 0
      ) {
        throw new Error('Scrobble threshold must be between 10% and 90%.');
      }
      const settings = await getSettings();
      await setSettings({ ...settings, scrobblePercent: message.percent });
      await setLastMessage(
        `Scrobble threshold set to ${message.percent}% of track length.`,
      );
      return { ok: true };
    }
    case 'GET_QUEUE':
      return getQueueSnapshot();
    case 'REMOVE_QUEUE_ITEM': {
      if (!message.id || message.id.length > 500) {
        throw new Error('Invalid pending scrobble identifier.');
      }
      if (flushQueueInProgress) await flushQueueInProgress;
      const queue = await getQueue();
      const nextQueue = queue.filter((entry) => entry.id !== message.id);
      if (nextQueue.length === queue.length) {
        throw new Error('That pending scrobble is no longer in the queue.');
      }
      await chrome.storage.local.set({ [QUEUE_KEY]: nextQueue });
      await setLastMessage('Removed the pending scrobble from the retry queue.');
      return getStatus();
    }
    case 'RETRY_QUEUE':
      await flushQueue();
      return getStatus();
  }
}

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) => {
    void handleMessage(message, sender)
      .then(sendResponse)
      .catch(async (error: unknown) => {
        const messageText =
          error instanceof Error ? error.message : 'Unexpected extension error.';
        await setLastMessage(messageText);
        sendResponse({ error: messageText });
      });
    return true;
  },
);

chrome.runtime.onInstalled.addListener(() => {
  void chrome.alarms.create('queue-retry', { periodInMinutes: 5 });
});

chrome.runtime.onStartup.addListener(() => {
  void chrome.alarms.create('queue-retry', { periodInMinutes: 5 });
  void flushQueue();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'queue-retry') void flushQueue();
});
