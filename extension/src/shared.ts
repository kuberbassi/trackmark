export type MusicSource =
  | 'youtube-category'
  | 'youtube-music'
  | 'topic-description'
  | 'title-pattern';

function readErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (!error || typeof error !== 'object') return '';
  try {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' ? message : '';
  } catch {
    return '';
  }
}

export function getErrorMessage(
  error: unknown,
  fallback = 'Unexpected extension error.',
): string {
  return readErrorMessage(error).trim() || fallback;
}

export function isMusicSource(value: unknown): value is MusicSource {
  return (
    value === 'youtube-category' ||
    value === 'youtube-music' ||
    value === 'topic-description' ||
    value === 'title-pattern'
  );
}

export function isExtensionContextInvalidatedError(error: unknown): boolean {
  return readErrorMessage(error).includes('Extension context invalidated');
}

export interface ExtensionRuntimeMessenger {
  id?: string;
  sendMessage(message: object): Promise<unknown>;
}

export async function sendExtensionRuntimeMessage(
  getRuntime: () => ExtensionRuntimeMessenger | undefined,
  message: object,
): Promise<unknown> {
  try {
    const runtime = getRuntime();
    if (!runtime?.id) return undefined;
    return await runtime.sendMessage(message);
  } catch (error) {
    if (isExtensionContextInvalidatedError(error)) return undefined;
    throw error;
  }
}

export function hasPlaybackRestarted(
  ended: boolean,
  previousTimeSeconds: number,
  currentTimeSeconds: number,
  durationSeconds: number,
  wasPlaying: boolean,
): boolean {
  if (ended) return true;

  const restartedAtBeginning =
    previousTimeSeconds > 10 && currentTimeSeconds < 10;
  if (!restartedAtBeginning || !wasPlaying) return restartedAtBeginning;

  const endTolerance = Math.max(8, durationSeconds * 0.05);
  return (
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0 &&
    previousTimeSeconds >= durationSeconds - endTolerance
  );
}

export interface PlayerSnapshot {
  videoId: string;
  trackId: string;
  instanceId: string;
  observedAtMilliseconds: number;
  musicEligibility: 'pending' | 'allowed' | 'blocked' | 'unknown';
  musicSource: MusicSource | null;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  currentTimeSeconds: number;
  playbackRate: number;
  seeking: boolean;
  startedAtSeconds: number;
  playing: boolean;
  isAd: boolean;
}

export interface YouTubeMetadata {
  category: string | null;
  isMusic: boolean | null;
  musicSource: MusicSource | null;
  artist: string | null;
  title: string | null;
  album: string | null;
}

export type ScrobbleState = 'waiting' | 'queued' | 'scrobbled' | 'ignored';

export type ExtensionMessage =
  | { type: 'PLAYER_UPDATE'; payload: PlayerSnapshot }
  | { type: 'FETCH_YOUTUBE_METADATA'; videoId: string }
  | {
      type: 'SET_TRACK_LOVED';
      videoId: string;
      loved: boolean;
      artist: string;
      title: string;
    }
  | { type: 'GET_STATUS' }
  | { type: 'AUTH_BEGIN' }
  | { type: 'AUTH_FINISH' }
  | { type: 'SIGN_OUT' }
  | { type: 'SET_ENABLED'; enabled: boolean }
  | { type: 'SET_SCROBBLE_PERCENT'; percent: number }
  | { type: 'SET_LOVE_SYNC'; enabled: boolean }
  | { type: 'SET_BLOCKED_KEYWORDS'; keywords: string[] }
  | { type: 'GET_QUEUE' }
  | { type: 'REMOVE_QUEUE_ITEM'; id: string }
  | { type: 'RETRY_QUEUE' };

export interface QueuedScrobble {
  id: string;
  artist: string;
  title: string;
  album?: string;
  timestamp: number;
}

export interface QueueSnapshot {
  totalCount: number;
  tracks: QueuedScrobble[];
}

export interface ExtensionStatus {
  connected: boolean;
  username: string | null;
  pendingAuthorization: boolean;
  enabled: boolean;
  scrobblePercent: number;
  loveSyncEnabled: boolean;
  blockedKeywords: string[];
  queueCount: number;
  lastMessage: string;
  currentTrack: {
    title: string;
    artist: string;
    playing: boolean;
    currentTimeSeconds: number;
    durationSeconds: number;
    playedSeconds: number;
    thresholdSeconds: number | null;
    isAd: boolean;
    nowPlayingSent: boolean;
    scrobbleState: ScrobbleState;
    musicEligibility: PlayerSnapshot['musicEligibility'];
    musicSource: MusicSource | null;
  } | null;
}
