import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ExtensionMessage, ExtensionStatus } from './shared';

async function send<T>(message: ExtensionMessage): Promise<T> {
  const response = (await chrome.runtime.sendMessage(message)) as
    | T
    | { error: string };
  if (response && typeof response === 'object' && 'error' in response) {
    throw new Error(response.error);
  }
  return response as T;
}

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

function formatSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function TrackmarkPopup() {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [status, setStatus] = useState<ExtensionStatus | null>(null);
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enabled = enabledOverride ?? status?.enabled ?? true;
  const connected = status?.connected ?? false;
  const reducedTransition = { duration: 0 };
  const springTransition = prefersReducedMotion
    ? reducedTransition
    : { type: 'spring' as const, stiffness: 320, damping: 28 };

  const refresh = useCallback(async () => {
    try {
      const nextStatus = await send<ExtensionStatus>({ type: 'GET_STATUS' });
      setStatus(nextStatus);
      setEnabledOverride((override) =>
        override === nextStatus.enabled ? null : override,
      );
      setError(null);
    } catch (requestError) {
      setError(messageFromError(requestError));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function performAction(
    action: string,
    operation: () => Promise<void>,
  ): Promise<void> {
    setBusyAction(action);
    setError(null);
    try {
      await operation();
    } catch (actionError) {
      setError(messageFromError(actionError));
    } finally {
      setBusyAction(null);
    }
  }

  async function toggleEnabled(): Promise<void> {
    if (!status || busyAction) return;
    const nextEnabled = !enabled;
    setEnabledOverride(nextEnabled);
    setBusyAction('toggle');
    setError(null);
    try {
      await send({ type: 'SET_ENABLED', enabled: nextEnabled });
      const nextStatus = await send<ExtensionStatus>({ type: 'GET_STATUS' });
      setStatus(nextStatus);
      setEnabledOverride(null);
    } catch (actionError) {
      setEnabledOverride(null);
      setError(messageFromError(actionError));
    } finally {
      setBusyAction(null);
    }
  }

  const track = status?.currentTrack ?? null;
  const progress =
    track?.thresholdSeconds === null || !track
      ? 0
      : Math.min(100, (track.playedSeconds / track.thresholdSeconds) * 100);
  const queueLabel = !status || status.queueCount === 0
    ? 'Queue empty'
    : `${status.queueCount} scrobble${status.queueCount === 1 ? '' : 's'} queued`;
  const playbackState = !track
    ? 'Idle'
    : track.isAd
      ? 'Advertisement'
      : track.playing
        ? 'Playing'
        : 'Paused';
  const authLabel = !status
    ? 'Checking Last.fm…'
    : connected
      ? `Connected as ${status.username ?? 'Last.fm user'}`
      : status.pendingAuthorization
        ? 'Authorization started'
        : 'Not connected';

  return (
    <MotionConfig reducedMotion="user">
      <motion.main
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springTransition}
      >
        <motion.header
          className="topbar"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springTransition, delay: prefersReducedMotion ? 0 : 0.03 }}
        >
          <img className="brand-mark" src="assets/trackmark.svg" alt="" />
          <div>
            <h1>Trackmark</h1>
            <p>LAST.FM SCROBBLER · DESKTOP</p>
          </div>
          <motion.button
            type="button"
            className="icon-button"
            aria-label="Open settings"
            title="Open settings"
            whileHover={prefersReducedMotion ? undefined : { rotate: 8, scale: 1.06 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
            transition={springTransition}
            onClick={() => void chrome.runtime.openOptionsPage()}
          >
            ···
          </motion.button>
        </motion.header>

        <motion.section
          layout
          className="card account-card"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springTransition, delay: prefersReducedMotion ? 0 : 0.08 }}
        >
          <div className="account-status">
            <motion.span
              className={`status-dot${connected ? ' online' : ''}`}
              animate={
                connected && !prefersReducedMotion
                  ? { scale: [1, 1.14, 1] }
                  : { scale: 1 }
              }
              transition={
                connected && !prefersReducedMotion
                  ? { duration: 2, repeat: Infinity, ease: 'easeInOut' }
                  : reducedTransition
              }
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={authLabel}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={springTransition}
              >
                {authLabel}
              </motion.span>
            </AnimatePresence>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {!status ? (
              <motion.button
                key="checking"
                type="button"
                className="button button-primary"
                disabled
                initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -5 }}
                transition={springTransition}
              >
                Checking connection
              </motion.button>
            ) : connected ? (
              <motion.button
                key="disconnect"
                type="button"
                className="button button-quiet"
                disabled={busyAction !== null}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.015 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -5 }}
                transition={springTransition}
                onClick={() =>
                  void performAction('signout', async () => {
                    await send({ type: 'SIGN_OUT' });
                    await refresh();
                  })
                }
              >
                {busyAction === 'signout' ? 'Disconnecting…' : 'Disconnect'}
              </motion.button>
            ) : status.pendingAuthorization ? (
              <motion.button
                key="finish-auth"
                type="button"
                className="button button-primary"
                disabled={busyAction !== null}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.015 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -5 }}
                transition={springTransition}
                onClick={() =>
                  void performAction('finish-auth', async () => {
                    await send({ type: 'AUTH_FINISH' });
                    await refresh();
                  })
                }
              >
                {busyAction === 'finish-auth'
                  ? 'Finishing authorization…'
                  : 'Finish authorization'}
              </motion.button>
            ) : (
              <motion.button
                key="connect"
                type="button"
                className="button button-primary"
                disabled={busyAction !== null}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.015 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -5 }}
                transition={springTransition}
                onClick={() =>
                  void performAction('auth', async () => {
                    const result = await send<{ url: string }>({
                      type: 'AUTH_BEGIN',
                    });
                    await chrome.tabs.create({ url: result.url });
                    await refresh();
                  })
                }
              >
                {busyAction === 'auth' ? 'Opening Last.fm…' : 'Connect Last.fm'}
              </motion.button>
            )}
          </AnimatePresence>
        </motion.section>

        <motion.section
          layout
          className="card track-card"
          aria-live="polite"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springTransition, delay: prefersReducedMotion ? 0 : 0.14 }}
        >
          <div className="section-label">NOW PLAYING</div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={track ? `${track.title}\u0000${track.artist}` : 'waiting'}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={springTransition}
            >
              <p className="track-title">
                {track?.title || 'Waiting for YouTube Music'}
              </p>
              <p className="track-artist">
                {track?.artist || 'Open music.youtube.com and start a track.'}
              </p>
            </motion.div>
          </AnimatePresence>
          <div className="progress-row">
            <span>{playbackState}</span>
            <span>
              {track?.thresholdSeconds !== null && track
                ? `${formatSeconds(track.playedSeconds)} / ${formatSeconds(track.thresholdSeconds)}`
                : track
                  ? 'Duration unavailable'
                  : ''}
            </span>
          </div>
          <div className="progress-track">
            <motion.div
              id="progress-fill"
              animate={{ width: `${progress}%` }}
              transition={
                prefersReducedMotion
                  ? reducedTransition
                  : { type: 'spring', stiffness: 120, damping: 24 }
              }
            />
          </div>
          <AnimatePresence initial={false}>
            {track?.isAd && (
              <motion.p
                className="small-note"
                initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
                transition={springTransition}
              >
                Ads are never scrobbled.
              </motion.p>
            )}
          </AnimatePresence>
        </motion.section>

        <motion.section
          className="controls-row"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springTransition, delay: prefersReducedMotion ? 0 : 0.2 }}
        >
          <div className="toggle-card">
            <div className="toggle-copy">
              <strong>Auto scrobble</strong>
              <small id="toggle-description">When playback qualifies</small>
            </div>
            <motion.button
              type="button"
              className="switch"
              role="switch"
              aria-label="Auto scrobble"
              aria-describedby="toggle-description"
              aria-checked={enabled}
              disabled={!status || busyAction === 'toggle'}
              animate={{
                backgroundColor: enabled ? '#ed3028' : '#c7c0b7',
              }}
              whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              transition={springTransition}
              onClick={() => void toggleEnabled()}
            >
              <motion.span
                className="switch-thumb"
                animate={{ x: enabled ? 24 : 0 }}
                transition={
                  prefersReducedMotion
                    ? reducedTransition
                    : { type: 'spring', stiffness: 560, damping: 32 }
                }
              />
            </motion.button>
          </div>
        </motion.section>

        <motion.section
          layout
          className="footer-row"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springTransition, delay: prefersReducedMotion ? 0 : 0.24 }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={queueLabel}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={springTransition}
            >
              {queueLabel}
            </motion.span>
          </AnimatePresence>
          <AnimatePresence>
            {!!status?.queueCount && connected && (
              <motion.button
                type="button"
                className="text-button"
                disabled={busyAction === 'retry'}
                initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.9 }}
                whileHover={prefersReducedMotion ? undefined : { x: 2 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                transition={springTransition}
                onClick={() =>
                  void performAction('retry', async () => {
                    setStatus(
                      await send<ExtensionStatus>({ type: 'RETRY_QUEUE' }),
                    );
                  })
                }
              >
                {busyAction === 'retry' ? 'Retrying…' : 'Retry'}
              </motion.button>
            )}
          </AnimatePresence>
        </motion.section>
        <AnimatePresence initial={false}>
          {!!status?.lastMessage && (
            <motion.p
              key={status.lastMessage}
              className="message"
              role="status"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={springTransition}
            >
              {status.lastMessage}
            </motion.p>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {!!error && (
            <motion.p
              key={error}
              className="error-message"
              role="alert"
              initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={springTransition}
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </motion.main>
    </MotionConfig>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing popup root element.');

createRoot(rootElement).render(<TrackmarkPopup />);
