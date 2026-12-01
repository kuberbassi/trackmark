import type { PlayerSnapshot } from './shared';

const PAGE_SOURCE = 'ytmusic-lastfm-page';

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
    payload?: unknown;
  };
  if (message.source !== PAGE_SOURCE || !message.payload) return;

  void chrome.runtime
    .sendMessage({
      type: 'PLAYER_UPDATE',
      payload: message.payload as PlayerSnapshot,
    })
    .catch(() => {
      // The service worker may be starting after the page message.
    });
});
