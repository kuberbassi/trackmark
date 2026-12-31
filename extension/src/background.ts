import initWasm, {
  accumulate_played_seconds,
  scrobble_threshold_seconds,
  should_scrobble,
  sign_api_params,
} from './wasm/scrobble_core';
import { getYouTubeMetadata } from './youtube-metadata';
import type {
  ExtensionMessage,
  ExtensionStatus,
  PlayerSnapshot,
  QueuedScrobble,
  QueueSnapshot,
  ScrobbleState,
} from './shared';
import { getErrorMessage, isMusicSource } from './shared';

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
  loveSyncEnabled?: boolean;
  blockedKeywords?: string[];
}

interface PlaybackState extends PlayerSnapshot {
  playedSeconds: number;
  observedAtMilliseconds: number;
  scrobbled: boolean;
  nowPlayingSent: boolean;
  nowPlayingAttemptAtMilliseconds: number;
  scrobbleState: ScrobbleState;
  queueFull?: boolean;
}

interface LastFmError extends Error {
  code?: number;
}

function getLastFmErrorCode(error: unknown): number | undefined {
  if (!isRecord(error)) return undefined;
  const code = error.code;
  return typeof code === 'number' && Number.isFinite(code) ? code : undefined;
}

const coreReady = initWasm(
  chrome.runtime.getURL('wasm/scrobble_core_bg.wasm'),
);
void coreReady.catch((error: unknown) => {
  console.error('Trackmark could not initialize its playback engine.', error);
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStoredSettings(value: unknown): value is Settings {
  if (!isRecord(value)) return false;
  return (
    (value.sessionKey === undefined || typeof value.sessionKey === 'string') &&
    (value.username === undefined || typeof value.username === 'string') &&
    (value.pendingToken === undefined || typeof value.pendingToken === 'string') &&
    (value.enabled === undefined || typeof value.enabled === 'boolean') &&
    (value.scrobblePercent === undefined ||
      (typeof value.scrobblePercent === 'number' &&
        Number.isFinite(value.scrobblePercent))) &&
    (value.loveSyncEnabled === undefined ||
      typeof value.loveSyncEnabled === 'boolean') &&
    (value.blockedKeywords === undefined ||
      (Array.isArray(value.blockedKeywords) &&
        value.blockedKeywords.every((item) => typeof item === 'string')))
  );
}

function isQueuedScrobble(value: unknown): value is QueuedScrobble {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= 500 &&
    typeof value.artist === 'string' &&
    value.artist.trim().length > 0 &&
    value.artist.length <= 500 &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    value.title.length <= 500 &&
    (value.album === undefined ||
      (typeof value.album === 'string' && value.album.length <= 500)) &&
    typeof value.timestamp === 'number' &&
    Number.isFinite(value.timestamp) &&
    value.timestamp >= 0
  );
}

async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  const settings = stored[SETTINGS_KEY];
  if (settings === undefined) return {};
  if (!isStoredSettings(settings)) {
    throw new Error('Stored Trackmark settings are invalid. Review or reset them in extension storage.');
  }
  return settings;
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
  const queue = stored[QUEUE_KEY];
  if (queue === undefined) return [];
  if (!Array.isArray(queue) || !queue.every(isQueuedScrobble)) {
    throw new Error('Stored scrobble queue is invalid. Trackmark kept the saved data unchanged.');
  }
  return queue;
}

async function setLastMessage(message: string): Promise<void> {
  await chrome.storage.local.set({ [LAST_MESSAGE_KEY]: message });
}

async function updatePlaybackFeedback(
  instanceId: string,
  feedback: Partial<
    Pick<PlaybackState, 'nowPlayingSent' | 'scrobbleState'>
  >,
): Promise<void> {
  const stored = await chrome.storage.session.get(null);
  const updates: Record<string, PlaybackState> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (
      (key === CURRENT_PLAYBACK_KEY || key.startsWith('playback:')) &&
      value &&
      typeof value === 'object' &&
      (value as PlaybackState).instanceId === instanceId
    ) {
      updates[key] = { ...(value as PlaybackState), ...feedback };
    }
  }
  if (Object.keys(updates).length) {
    await chrome.storage.session.set(updates);
  }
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

  let responseData: unknown;
  try {
    responseData = await response.json();
  } catch {
    throw new Error(`Last.fm returned an unreadable response (${response.status}).`);
  }
  if (!isRecord(responseData)) {
    throw new Error(`Last.fm returned an invalid response (${response.status}).`);
  }
  const data = responseData;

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

async function submitNowPlaying(track: PlayerSnapshot): Promise<boolean> {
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
    await setLastMessage('Now Playing updated on Last.fm.');
    return true;
  } catch (error) {
    if (getLastFmErrorCode(error) === 9) {
      const settings = await getSettings();
      await setSettings({ ...settings, sessionKey: undefined, username: undefined });
    }
    await setLastMessage(
      `Now Playing was not sent: ${getErrorMessage(error, 'unknown error')}`,
    );
    return false;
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
  let feedbackError = '';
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
      try {
        await updatePlaybackFeedback(scrobble.id, {
          scrobbleState: accepted > 0 ? 'scrobbled' : 'ignored',
        });
      } catch (error) {
        feedbackError =
          getErrorMessage(error, 'Could not update the playback status.');
      }
      submitted += accepted;
      ignored += ignoredCount;
    } catch (error) {
      const code = getLastFmErrorCode(error);
      if (code === 9) {
        const current = await getSettings();
        await setSettings({ ...current, sessionKey: undefined, username: undefined });
        await setLastMessage('Last.fm authorization expired. Reconnect to submit queued tracks.');
      } else if (code === 11 || code === 16 || code === undefined) {
        await setLastMessage(
          `Scrobble queue retained for retry: ${getErrorMessage(error, 'network error')}`,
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
  if (feedbackError) {
    await setLastMessage(
      `Last.fm accepted the response, but Trackmark could not refresh playback status: ${feedbackError}`,
    );
  } else if (submitted > 0 || ignored > 0) {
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

function validSnapshot(value: unknown): value is PlayerSnapshot {
  if (!isRecord(value)) return false;
  const snapshot = value;
  return (
    typeof snapshot.videoId === 'string' &&
    snapshot.videoId.length <= 100 &&
    typeof snapshot.trackId === 'string' &&
    snapshot.trackId.length <= 2000 &&
    typeof snapshot.instanceId === 'string' &&
    snapshot.instanceId.length <= 500 &&
    typeof snapshot.observedAtMilliseconds === 'number' &&
    Number.isFinite(snapshot.observedAtMilliseconds) &&
    typeof snapshot.title === 'string' &&
    typeof snapshot.artist === 'string' &&
    typeof snapshot.album === 'string' &&
    (snapshot.musicSource === null || isMusicSource(snapshot.musicSource)) &&
    typeof snapshot.durationSeconds === 'number' &&
    Number.isFinite(snapshot.durationSeconds) &&
    snapshot.durationSeconds >= 0 &&
    typeof snapshot.currentTimeSeconds === 'number' &&
    Number.isFinite(snapshot.currentTimeSeconds) &&
    snapshot.currentTimeSeconds >= 0 &&
    typeof snapshot.playbackRate === 'number' &&
    Number.isFinite(snapshot.playbackRate) &&
    snapshot.playbackRate > 0 &&
    snapshot.playbackRate <= 4 &&
    typeof snapshot.seeking === 'boolean' &&
    typeof snapshot.startedAtSeconds === 'number' &&
    Number.isFinite(snapshot.startedAtSeconds) &&
    snapshot.startedAtSeconds >= 0 &&
    typeof snapshot.playing === 'boolean' &&
    typeof snapshot.isAd === 'boolean' &&
    typeof snapshot.musicEligibility === 'string' &&
    ['pending', 'allowed', 'blocked', 'unknown'].includes(
      snapshot.musicEligibility,
    ) &&
    snapshot.title.trim().length > 0 &&
    snapshot.artist.trim().length > 0 &&
    snapshot.title.length <= 500 &&
    snapshot.artist.length <= 500 &&
    snapshot.album.length <= 500
  );
}

function isExtensionMessage(value: unknown): value is ExtensionMessage {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'PLAYER_UPDATE':
      return validSnapshot(value.payload);
    case 'FETCH_YOUTUBE_METADATA':
      return (
        typeof value.videoId === 'string' &&
        /^[\w-]{11}$/.test(value.videoId)
      );
    case 'SET_TRACK_LOVED':
      return (
        typeof value.videoId === 'string' &&
        /^[\w-]{11}$/.test(value.videoId) &&
        typeof value.loved === 'boolean' &&
        typeof value.artist === 'string' &&
        typeof value.title === 'string' &&
        value.artist.trim().length > 0 &&
        value.artist.length <= 500 &&
        value.title.trim().length > 0 &&
        value.title.length <= 500
      );
    case 'GET_STATUS':
    case 'AUTH_BEGIN':
    case 'AUTH_FINISH':
    case 'SIGN_OUT':
    case 'GET_QUEUE':
    case 'RETRY_QUEUE':
      return true;
    case 'SET_ENABLED':
      return typeof value.enabled === 'boolean';
    case 'SET_SCROBBLE_PERCENT':
      return (
        typeof value.percent === 'number' &&
        Number.isInteger(value.percent) &&
        value.percent >= 10 &&
        value.percent <= 90 &&
        value.percent % 5 === 0
      );
    case 'SET_LOVE_SYNC':
      return typeof value.enabled === 'boolean';
    case 'SET_BLOCKED_KEYWORDS':
      return Array.isArray(value.keywords) && value.keywords.length <= 50;
    case 'REMOVE_QUEUE_ITEM':
      return (
        typeof value.id === 'string' &&
        value.id.length > 0 &&
        value.id.length <= 500
      );
    default:
      return false;
  }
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
          `Previous playback update failed: ${getErrorMessage(error, 'unknown error')}`,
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
  const observedAt = snapshot.observedAtMilliseconds;
  const samePlay = previous?.instanceId === snapshot.instanceId;
  if (
    samePlay &&
    previous &&
    observedAt <= previous.observedAtMilliseconds
  ) {
    return;
  }
  const state: PlaybackState = samePlay
    ? {
        ...previous,
        ...snapshot,
        playedSeconds: previous.playedSeconds,
        observedAtMilliseconds: observedAt,
        scrobbled: previous.scrobbled,
        nowPlayingSent: previous.nowPlayingSent,
        nowPlayingAttemptAtMilliseconds:
          previous.nowPlayingAttemptAtMilliseconds ?? 0,
        scrobbleState: previous.scrobbleState ?? 'waiting',
      }
    : {
        ...snapshot,
        playedSeconds: 0,
        observedAtMilliseconds: observedAt,
        scrobbled: false,
        nowPlayingSent: false,
        nowPlayingAttemptAtMilliseconds: 0,
        scrobbleState: 'waiting',
      };

  const musicEligible = snapshot.musicEligibility === 'allowed';
  if (previous && samePlay && musicEligible) {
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
      observedAt,
      snapshot.isAd,
      snapshot.playbackRate,
      snapshot.seeking,
    );
  } else if (!musicEligible) {
    state.playedSeconds = 0;
  }

  await chrome.storage.session.set({ [key]: state });
  await chrome.storage.session.set({ [CURRENT_PLAYBACK_KEY]: state });

  if (state.queueFull) {
    if ((await getQueue()).length >= MAX_QUEUE_SIZE) return;
    state.queueFull = false;
    await chrome.storage.session.set({ [key]: state });
  }

  if (
    !musicEligible ||
    snapshot.isAd ||
    !snapshot.title.trim() ||
    !snapshot.artist.trim()
  ) {
    return;
  }

  const settings = await getSettings();
  const combinedText = `${snapshot.title} ${snapshot.artist}`.toLowerCase();
  if (
    Array.isArray(settings.blockedKeywords) &&
    settings.blockedKeywords.some((kw) => {
      const cleaned = kw.trim().toLowerCase();
      return cleaned.length > 0 && combinedText.includes(cleaned);
    })
  ) {
    return;
  }
  if (
    snapshot.playing &&
    !state.nowPlayingSent &&
    now - state.nowPlayingAttemptAtMilliseconds >= 30_000 &&
    settings.enabled !== false &&
    settings.sessionKey
  ) {
    state.nowPlayingAttemptAtMilliseconds = now;
    await chrome.storage.session.set({ [key]: state });
    if (await submitNowPlaying(snapshot)) {
      state.nowPlayingSent = true;
      await chrome.storage.session.set({ [key]: state });
      try {
        await updatePlaybackFeedback(state.instanceId, { nowPlayingSent: true });
      } catch (error) {
        await setLastMessage(
          `Now Playing was sent, but Trackmark could not refresh playback status: ${getErrorMessage(error, 'unknown error')}`,
        );
      }
    }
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
    state.scrobbleState = 'queued';
    await chrome.storage.session.set({ [key]: state });
    const currentPlayback = (await chrome.storage.session.get(
      CURRENT_PLAYBACK_KEY,
    ))[CURRENT_PLAYBACK_KEY] as PlaybackState | undefined;
    if (currentPlayback?.instanceId === state.instanceId) {
      await chrome.storage.session.set({ [CURRENT_PLAYBACK_KEY]: state });
    }
    if (!(await enqueueScrobble(state))) {
      state.scrobbled = false;
      state.scrobbleState = 'waiting';
      state.queueFull = true;
      await chrome.storage.session.set({ [key]: state });
      await updatePlaybackFeedback(state.instanceId, {
        scrobbleState: 'waiting',
      });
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
    loveSyncEnabled: settings.loveSyncEnabled !== false,
    blockedKeywords: Array.isArray(settings.blockedKeywords)
      ? settings.blockedKeywords.slice(0, 50)
      : [],
    queueCount: queue.length,
    lastMessage:
      (messageData[LAST_MESSAGE_KEY] as string | undefined) ??
      'Ready when music is playing on YouTube.',
    currentTrack: playback
      ? {
          title: playback.title,
          artist: playback.artist,
          playing: playback.playing,
          currentTimeSeconds: playback.currentTimeSeconds,
          durationSeconds: playback.durationSeconds,
          playedSeconds: playback.playedSeconds,
          thresholdSeconds: threshold >= 0 ? threshold : null,
          isAd: playback.isAd,
          nowPlayingSent: playback.nowPlayingSent,
          scrobbleState: playback.scrobbleState ?? 'waiting',
          musicEligibility: playback.musicEligibility,
          musicSource: playback.musicSource ?? null,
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

function requireExtensionPageSender(
  sender: chrome.runtime.MessageSender,
): void {
  const extensionOrigin = chrome.runtime.getURL('');
  if (
    sender.id !== chrome.runtime.id ||
    typeof sender.url !== 'string' ||
    !sender.url.startsWith(extensionOrigin)
  ) {
    throw new Error('This action is only allowed from Trackmark extension pages.');
  }
}

function isSupportedYouTubeUrl(url: string | undefined): boolean {
  return Boolean(
    url?.startsWith('https://www.youtube.com/') ||
      url?.startsWith('https://music.youtube.com/'),
  );
}

async function handleMessage(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (sender.id !== chrome.runtime.id) {
    throw new Error('Untrusted message sender.');
  }
  switch (message.type) {
    case 'FETCH_YOUTUBE_METADATA': {
      const tabUrl = sender.tab?.url;
      if (
        !tabUrl?.startsWith('https://www.youtube.com/') ||
        !/^[\w-]{11}$/.test(message.videoId)
      ) {
        throw new Error('YouTube metadata can only be requested for a YouTube video.');
      }
      return getYouTubeMetadata(message.videoId);
    }
    case 'SET_TRACK_LOVED': {
      const tabUrl = sender.tab?.url;
      if (
        !tabUrl?.startsWith('https://www.youtube.com/') ||
        !/^[\w-]{11}$/.test(message.videoId) ||
        typeof message.loved !== 'boolean' ||
        typeof message.artist !== 'string' ||
        typeof message.title !== 'string' ||
        !message.artist.trim() ||
        !message.title.trim() ||
        message.artist.length > 500 ||
        message.title.length > 500
      ) {
        throw new Error('Invalid YouTube track love action.');
      }

      const activeSettings = await getSettings();
      if (activeSettings.loveSyncEnabled === false) {
        return { ok: true, skipped: true };
      }
      const metadata = await getYouTubeMetadata(message.videoId);
      if (metadata.isMusic !== true) {
        throw new Error('Last.fm love sync requires verified music metadata.');
      }
      await lastFmRequest(
        {
          method: message.loved ? 'track.love' : 'track.unlove',
          artist: message.artist,
          track: message.title,
        },
        true,
      );
      await setLastMessage(
        `${message.loved ? 'Loved' : 'Unloved'} ${message.title} on Last.fm.`,
      );
      return { ok: true };
    }
    case 'PLAYER_UPDATE':
      if (!isSupportedYouTubeUrl(sender.tab?.url)) {
        throw new Error('Playback updates are only accepted from YouTube or YouTube Music.');
      }
      await handlePlayerUpdate(message.payload, sender.tab?.id);
      return getStatus();
    case 'GET_STATUS':
      requireExtensionPageSender(sender);
      return getStatus();
    case 'AUTH_BEGIN':
      requireExtensionPageSender(sender);
      return beginAuthorization();
    case 'AUTH_FINISH':
      requireExtensionPageSender(sender);
      return finishAuthorization();
    case 'SIGN_OUT':
      requireExtensionPageSender(sender);
      await signOut();
      return { ok: true };
    case 'SET_ENABLED': {
      requireExtensionPageSender(sender);
      const settings = await getSettings();
      await setSettings({ ...settings, enabled: message.enabled });
      await setLastMessage(
        message.enabled ? 'Automatic scrobbling enabled.' : 'Automatic scrobbling paused.',
      );
      return { ok: true };
    }
    case 'SET_SCROBBLE_PERCENT': {
      requireExtensionPageSender(sender);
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
    case 'SET_LOVE_SYNC': {
      requireExtensionPageSender(sender);
      const settings = await getSettings();
      await setSettings({ ...settings, loveSyncEnabled: Boolean(message.enabled) });
      await setLastMessage(
        message.enabled
          ? 'YouTube Like to Last.fm Love sync enabled.'
          : 'YouTube Like to Last.fm Love sync disabled.',
      );
      return { ok: true };
    }
    case 'SET_BLOCKED_KEYWORDS': {
      requireExtensionPageSender(sender);
      const cleaned = Array.isArray(message.keywords)
        ? message.keywords
            .map((k) => String(k).trim())
            .filter(Boolean)
            .slice(0, 50)
        : [];
      const settings = await getSettings();
      await setSettings({ ...settings, blockedKeywords: cleaned });
      await setLastMessage(
        cleaned.length > 0
          ? `Ignoring ${cleaned.length} keyword${cleaned.length === 1 ? '' : 's'} when scrobbling.`
          : 'Blocklist cleared.',
      );
      return { ok: true };
    }
    case 'GET_QUEUE':
      requireExtensionPageSender(sender);
      return getQueueSnapshot();
    case 'REMOVE_QUEUE_ITEM': {
      requireExtensionPageSender(sender);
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
      requireExtensionPageSender(sender);
      await flushQueue();
      return getStatus();
    default:
      throw new Error('Unsupported Trackmark message.');
  }
}

function respondSafely(
  sendResponse: (response: unknown) => void,
  response: unknown,
): void {
  try {
    sendResponse(response);
  } catch (error) {
    console.warn('Trackmark could not respond to an extension message.', error);
  }
}

function reportBackgroundFailure(operation: string, error: unknown): void {
  const message = `${operation}: ${getErrorMessage(error)}`;
  console.error(message, error);
  void setLastMessage(message).catch((storageError: unknown) => {
    console.error('Trackmark could not save the background error message.', storageError);
  });
}

function monitorBackgroundTask(
  operation: string,
  start: () => Promise<unknown>,
): void {
  try {
    void start().catch((error: unknown) => {
      reportBackgroundFailure(operation, error);
    });
  } catch (error) {
    reportBackgroundFailure(operation, error);
  }
}

chrome.runtime.onMessage.addListener(
  (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) => {
    void (async () => {
      try {
        if (!isExtensionMessage(message)) {
          throw new Error('Invalid Trackmark extension message.');
        }
        respondSafely(sendResponse, await handleMessage(message, sender));
      } catch (error) {
        const messageText = getErrorMessage(error);
        try {
          await setLastMessage(messageText);
        } catch (storageError) {
          console.error('Trackmark could not save an extension error.', storageError);
        }
        respondSafely(sendResponse, { error: messageText });
      }
    })();
    return true;
  },
);

chrome.runtime.onInstalled.addListener(() => {
  monitorBackgroundTask(
    'Could not schedule scrobble queue retries',
    () => chrome.alarms.create('queue-retry', { periodInMinutes: 5 }),
  );
});

chrome.runtime.onStartup.addListener(() => {
  monitorBackgroundTask(
    'Could not schedule scrobble queue retries',
    () => chrome.alarms.create('queue-retry', { periodInMinutes: 5 }),
  );
  monitorBackgroundTask('Could not retry the scrobble queue', flushQueue);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'queue-retry') {
    monitorBackgroundTask('Could not retry the scrobble queue', flushQueue);
  }
});
