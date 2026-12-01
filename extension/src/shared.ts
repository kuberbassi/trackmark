export interface PlayerSnapshot {
  trackId: string;
  instanceId: string;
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

export type ExtensionMessage =
  | { type: 'PLAYER_UPDATE'; payload: PlayerSnapshot }
  | { type: 'GET_STATUS' }
  | { type: 'AUTH_BEGIN' }
  | { type: 'AUTH_FINISH' }
  | { type: 'SIGN_OUT' }
  | { type: 'SET_ENABLED'; enabled: boolean }
  | { type: 'SET_SCROBBLE_PERCENT'; percent: number }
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
  queueCount: number;
  lastMessage: string;
  currentTrack: {
    title: string;
    artist: string;
    playing: boolean;
    playedSeconds: number;
    thresholdSeconds: number | null;
    isAd: boolean;
  } | null;
}
