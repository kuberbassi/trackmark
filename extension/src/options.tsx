import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  ExtensionMessage,
  ExtensionStatus,
  QueueSnapshot,
} from './shared';
import { getErrorMessage } from './shared';

type SettingsTab = 'scrobbling' | 'queue' | 'account' | 'privacy';

const tabs: { id: SettingsTab; label: string }[] = [
  { id: 'scrobbling', label: 'Scrobbling' },
  { id: 'queue', label: 'Retry queue' },
  { id: 'account', label: 'Last.fm account' },
  { id: 'privacy', label: 'Privacy' },
];

async function send<T>(message: ExtensionMessage): Promise<T> {
  const response: unknown = await chrome.runtime.sendMessage(message);
  if (!response || typeof response !== 'object') {
    throw new Error('Trackmark did not return a response. Reload the extension and try again.');
  }
  if ('error' in response) {
    throw new Error(getErrorMessage(response.error, 'Trackmark request failed.'));
  }
  return response as T;
}

function OptionsApp() {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [activeTab, setActiveTab] = useState<SettingsTab>('scrobbling');
  const [status, setStatus] = useState<ExtensionStatus | null>(null);
  const [queue, setQueue] = useState<QueueSnapshot>({
    totalCount: 0,
    tracks: [],
  });
  const [thresholdPercent, setThresholdPercent] = useState(50);
  const [savedThresholdPercent, setSavedThresholdPercent] = useState(50);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [nextStatus, nextQueue] = await Promise.all([
        send<ExtensionStatus>({ type: 'GET_STATUS' }),
        send<QueueSnapshot>({ type: 'GET_QUEUE' }),
      ]);
      setStatus(nextStatus);
      setQueue(nextQueue);
      setThresholdPercent(nextStatus.scrobblePercent);
      setSavedThresholdPercent(nextStatus.scrobblePercent);
      setError(null);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function performAction(
    action: string,
    operation: () => Promise<void>,
  ): Promise<void> {
    setBusyAction(action);
    setError(null);
    try {
      await operation();
      await refresh();
    } catch (actionError) {
      setError(getErrorMessage(actionError));
    } finally {
      setBusyAction(null);
    }
  }

  const connect = () =>
    performAction('connect', async () => {
      const result = await send<{ url: string }>({ type: 'AUTH_BEGIN' });
      await chrome.tabs.create({ url: result.url });
    });

  const finishAuthorization = () =>
    performAction('finish-auth', async () => {
      await send({ type: 'AUTH_FINISH' });
    });

  const removeQueuedTrack = (id: string) =>
    performAction(`remove:${id}`, async () => {
      await send({ type: 'REMOVE_QUEUE_ITEM', id });
    });

  const saveThreshold = () =>
    performAction('threshold', async () => {
      await send({
        type: 'SET_SCROBBLE_PERCENT',
        percent: thresholdPercent,
      });
    });

  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 280, damping: 26 };

  return (
    <MotionConfig reducedMotion="user">
      <motion.main
        className="settings-shell"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={transition}
      >
        <header className="settings-header">
          <div className="topbar">
            <img className="brand-mark" src="assets/trackmark.svg" alt="" />
            <div>
              <h1>Trackmark</h1>
              <p>SETTINGS & PRIVACY</p>
            </div>
          </div>
          <p className="settings-lede">
            Tune your scrobble timing, manage retries, and see what stays on this
            device.
          </p>
        </header>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Settings sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`settings-nav-button${activeTab === tab.id ? ' active' : ''}`}
                aria-current={activeTab === tab.id ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
              >
                {activeTab === tab.id && (
                  <motion.span
                    className="nav-active-mark"
                    layoutId="settings-active-mark"
                    transition={transition}
                  />
                )}
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="settings-content">
            <AnimatePresence mode="wait" initial={false}>
              <motion.section
                key={activeTab}
                className="settings-panel"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={transition}
              >
                {activeTab === 'scrobbling' && (
                  <>
                    <div className="settings-section-heading">
                      <span className="section-label">PLAYBACK</span>
                      <h2>Scrobble timing</h2>
                      <p>
                        Choose how much of a track to hear before it is sent to
                        Last.fm.
                      </p>
                    </div>
                    <section className="card setting-card">
                      <div className="setting-card-heading">
                        <div>
                          <h3>Scrobble at</h3>
                          <p>
                            Tracks still scrobble after four minutes if that
                            comes first. Tracks shorter than 30 seconds are
                            ignored.
                          </p>
                        </div>
                        <output className="threshold-value">
                          {thresholdPercent}%
                        </output>
                      </div>
                      <input
                        className="threshold-slider"
                        type="range"
                        min="10"
                        max="90"
                        step="5"
                        value={thresholdPercent}
                        aria-label="Scrobble after this percentage of track length"
                        onChange={(event) =>
                          setThresholdPercent(Number(event.currentTarget.value))
                        }
                      />
                      <div className="range-labels" aria-hidden="true">
                        <span>10%</span>
                        <span>50%</span>
                        <span>90%</span>
                      </div>
                      <div className="setting-card-footer">
                        <span>
                          {thresholdPercent === savedThresholdPercent
                            ? 'Your setting is up to date.'
                            : 'You have an unsaved change.'}
                        </span>
                        <motion.button
                          type="button"
                          className="button button-primary settings-save"
                          disabled={
                            thresholdPercent === savedThresholdPercent ||
                            busyAction === 'threshold'
                          }
                          whileHover={
                            prefersReducedMotion ? undefined : { scale: 1.03 }
                          }
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.97 }
                          }
                          transition={transition}
                          onClick={() => void saveThreshold()}
                        >
                          {busyAction === 'threshold'
                            ? 'Saving…'
                            : 'Save timing'}
                        </motion.button>
                      </div>
                    </section>
                    <section className="card setting-card account-summary">
                      <div className="account-status">
                        <motion.span
                          className={`status-dot${status?.connected ? ' online' : ''}`}
                          animate={
                            status?.connected && !prefersReducedMotion
                              ? { scale: [1, 1.14, 1] }
                              : { scale: 1 }
                          }
                          transition={
                            status?.connected && !prefersReducedMotion
                              ? {
                                  duration: 2,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                }
                              : { duration: 0 }
                          }
                        />
                        <strong>
                          {status?.connected
                            ? `Connected to Last.fm as ${status.username ?? 'user'}`
                            : status?.pendingAuthorization
                              ? 'Authorization started'
                              : 'Last.fm not connected'}
                        </strong>
                      </div>
                      <p>
                        {status?.connected
                          ? 'Trackmark sends scrobbles directly from this browser.'
                          : 'Connect an account in the Last.fm section to start scrobbling.'}
                      </p>
                      {!status?.connected && (
                        <motion.button
                          type="button"
                          className="button button-primary settings-save"
                          disabled={busyAction !== null}
                          whileHover={
                            prefersReducedMotion ? undefined : { scale: 1.03 }
                          }
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.97 }
                          }
                          transition={transition}
                          onClick={() =>
                            status?.pendingAuthorization
                              ? void finishAuthorization()
                              : void connect()
                          }
                        >
                          {busyAction === 'connect'
                            ? 'Opening Last.fm…'
                            : busyAction === 'finish-auth'
                              ? 'Finishing…'
                              : status?.pendingAuthorization
                                ? 'Finish authorization'
                                : 'Connect Last.fm'}
                        </motion.button>
                      )}
                    </section>
                  </>
                )}

                {activeTab === 'queue' && (
                  <>
                    <div className="settings-section-heading">
                      <span className="section-label">LOCAL CACHE</span>
                      <h2>Retry queue</h2>
                      <p>
                        Tracks are kept here only when Last.fm cannot be reached
                        or temporarily rejects a request.
                      </p>
                    </div>
                    <section className="card setting-card queue-card">
                      <div className="queue-heading">
                        <div>
                          <h3>
                            {queue.totalCount} pending track
                            {queue.totalCount === 1 ? '' : 's'}
                          </h3>
                          <p>
                            {queue.totalCount > queue.tracks.length
                              ? `Showing the oldest ${queue.tracks.length}.`
                              : 'Retry up to 50 pending tracks; remaining tracks retry automatically.'}
                          </p>
                        </div>
                        <motion.button
                          type="button"
                          className="button button-primary"
                          disabled={
                            queue.totalCount === 0 ||
                            busyAction !== null ||
                            !status?.connected
                          }
                          whileHover={
                            prefersReducedMotion ? undefined : { scale: 1.03 }
                          }
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.97 }
                          }
                          transition={transition}
                          onClick={() =>
                            void performAction('retry', async () => {
                              await send<ExtensionStatus>({
                                type: 'RETRY_QUEUE',
                              });
                            })
                          }
                        >
                          {busyAction === 'retry'
                            ? 'Retrying…'
                            : !status?.connected && queue.totalCount > 0
                              ? 'Connect Last.fm first'
                            : 'Retry next 50'}
                        </motion.button>
                      </div>
                      {queue.tracks.length > 0 ? (
                        <motion.ul className="queue-list" layout>
                          <AnimatePresence mode="popLayout" initial={false}>
                            {queue.tracks.map((track) => (
                              <motion.li
                                key={track.id}
                                className="queue-item"
                                layout
                                initial={
                                  prefersReducedMotion
                                    ? false
                                    : { opacity: 0, y: 6 }
                                }
                                animate={{ opacity: 1, y: 0 }}
                                exit={
                                  prefersReducedMotion
                                    ? undefined
                                    : { opacity: 0, x: 12 }
                                }
                                transition={transition}
                              >
                                <div className="queue-track-copy">
                                  <strong>{track.title}</strong>
                                  <span>{track.artist}</span>
                                  {track.album && (
                                    <small>{track.album}</small>
                                  )}
                                </div>
                                <motion.button
                                  type="button"
                                  className="button button-quiet queue-remove"
                                  aria-label={`Remove ${track.title} by ${track.artist} from retry queue`}
                                  disabled={busyAction !== null}
                                  whileHover={
                                    prefersReducedMotion
                                      ? undefined
                                      : { scale: 1.04 }
                                  }
                                  whileTap={
                                    prefersReducedMotion
                                      ? undefined
                                      : { scale: 0.96 }
                                  }
                                  transition={transition}
                                  onClick={() =>
                                    void removeQueuedTrack(track.id)
                                  }
                                >
                                  Remove
                                </motion.button>
                              </motion.li>
                            ))}
                          </AnimatePresence>
                        </motion.ul>
                      ) : (
                        <motion.div
                          className="queue-empty"
                          initial={
                            prefersReducedMotion
                              ? false
                              : { opacity: 0, scale: 0.98 }
                          }
                          animate={{ opacity: 1, scale: 1 }}
                          transition={transition}
                        >
                          <span className="queue-empty-mark" aria-hidden="true">
                            ✓
                          </span>
                          <strong>Nothing waiting to scrobble</strong>
                          <span>
                            If Last.fm is temporarily unavailable, tracks will
                            appear here for retry.
                          </span>
                        </motion.div>
                      )}
                    </section>
                  </>
                )}

                {activeTab === 'account' && (
                  <>
                    <div className="settings-section-heading">
                      <span className="section-label">DESTINATION</span>
                      <h2>Last.fm account</h2>
                      <p>
                        One account, stored locally in this Chrome profile.
                      </p>
                    </div>
                    <section className="card setting-card">
                      <div className="account-status">
                        <motion.span
                          className={`status-dot${status?.connected ? ' online' : ''}`}
                          animate={{ scale: status?.connected ? [1, 1.14, 1] : 1 }}
                          transition={
                            status?.connected && !prefersReducedMotion
                              ? {
                                  duration: 2,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                }
                              : { duration: 0 }
                          }
                        />
                        <strong>
                          {status?.connected
                            ? `Connected as ${status.username ?? 'Last.fm user'}`
                            : status?.pendingAuthorization
                              ? 'Waiting for Last.fm authorization'
                              : 'Not connected'}
                        </strong>
                      </div>
                      <p>
                        Approve Trackmark on Last.fm, then return here and finish
                        the connection. Your session key stays in local
                        extension storage.
                      </p>
                      <div className="account-actions">
                        {!status?.connected && (
                          <motion.button
                            type="button"
                            className="button button-primary"
                            disabled={busyAction !== null}
                            whileHover={
                              prefersReducedMotion ? undefined : { scale: 1.03 }
                            }
                            whileTap={
                              prefersReducedMotion ? undefined : { scale: 0.97 }
                            }
                            transition={transition}
                            onClick={() =>
                              status?.pendingAuthorization
                                ? void finishAuthorization()
                                : void connect()
                            }
                          >
                            {status?.pendingAuthorization
                              ? 'Finish authorization'
                              : 'Connect Last.fm'}
                          </motion.button>
                        )}
                        {status?.connected && (
                          <motion.button
                            type="button"
                            className="button button-quiet"
                            disabled={busyAction !== null}
                            whileHover={
                              prefersReducedMotion ? undefined : { scale: 1.03 }
                            }
                            whileTap={
                              prefersReducedMotion ? undefined : { scale: 0.97 }
                            }
                            transition={transition}
                            onClick={() =>
                              void performAction('signout', async () => {
                                await send({ type: 'SIGN_OUT' });
                              })
                            }
                          >
                            {busyAction === 'signout'
                              ? 'Disconnecting…'
                              : 'Disconnect'}
                          </motion.button>
                        )}
                      </div>
                    </section>
                  </>
                )}

                {activeTab === 'privacy' && (
                  <>
                    <div className="settings-section-heading">
                      <span className="section-label">YOUR DATA</span>
                      <h2>Private by design</h2>
                      <p>
                        Your Last.fm session and retry queue stay in this
                        browser.
                      </p>
                    </div>
                    <section className="card setting-card privacy-list">
                      <div>
                        <strong>Stored on this browser</strong>
                        <p>
                          Last.fm session, preferences, current playback, and
                          retryable scrobbles are stored in Chrome extension
                          storage.
                        </p>
                      </div>
                      <div>
                        <strong>Sent directly to Last.fm</strong>
                        <p>
                          Qualified track metadata is submitted from the
                          extension to Last.fm. Trackmark does not relay it
                          through a server.
                        </p>
                      </div>
                      <div>
                        <strong>YouTube music metadata</strong>
                        <p>
                          Trackmark verifies YouTube videos using category,
                          YouTube Music recognition, official Topic metadata,
                          and strong song-title patterns. Unknown videos are
                          not scrobbled. Like or unlike a verified music
                          watch-page video to update its Last.fm love state.
                        </p>
                      </div>
                      <div>
                        <strong>YouTube music filtering</strong>
                        <p>
                          YouTube Music tracks and videos categorized as Music
                          can scrobble. Other or unverified YouTube categories
                          are ignored.
                        </p>
                      </div>
                    </section>
                  </>
                )}
              </motion.section>
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {!!error && (
                <motion.p
                  key={error}
                  className="error-message"
                  role="alert"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    prefersReducedMotion ? undefined : { opacity: 0, y: -4 }
                  }
                  transition={transition}
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>
            <p className="settings-footnote" role="status">
              {status?.lastMessage ??
                'Your settings and queue remain in this browser.'}
            </p>
            <p className="settings-footnote" style={{ marginTop: 8, opacity: 0.85 }}>
              Built by <strong>Kuber Bassi</strong> ·{' '}
              <a href="https://github.com/kuberbassi/trackmark" target="_blank" rel="noreferrer">GitHub</a> ·{' '}
              <a href="https://kuberbassi.com" target="_blank" rel="noreferrer">kuberbassi.com</a> ·{' '}
              <a href="mailto:me@kuberbassi.com">me@kuberbassi.com</a>
            </p>
          </div>
        </div>
      </motion.main>
    </MotionConfig>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing settings root element.');

createRoot(rootElement).render(<OptionsApp />);
