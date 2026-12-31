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
  const [loveSyncEnabled, setLoveSyncEnabled] = useState(true);
  const [blockedInput, setBlockedInput] = useState('');
  const [savedBlockedInput, setSavedBlockedInput] = useState('');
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
      setLoveSyncEnabled(nextStatus.loveSyncEnabled !== false);
      const nextBlocked = (nextStatus.blockedKeywords ?? []).join(', ');
      setBlockedInput(nextBlocked);
      setSavedBlockedInput(nextBlocked);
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

  const toggleLoveSync = () =>
    performAction('love-sync', async () => {
      const next = !loveSyncEnabled;
      await send({ type: 'SET_LOVE_SYNC', enabled: next });
      setLoveSyncEnabled(next);
    });

  const saveBlockedKeywords = () =>
    performAction('blocked', async () => {
      const keywords = blockedInput
        .split(/[,\n]/)
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 50);
      await send({ type: 'SET_BLOCKED_KEYWORDS', keywords });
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
                    <section className="card setting-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
                        <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                          <strong>Sync YouTube Likes to Last.fm</strong>
                          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', opacity: 0.78 }}>
                            Automatically love or unlove verified music tracks when you like them on YouTube.
                          </p>
                        </div>
                        <button
                          type="button"
                          className={`button ${loveSyncEnabled ? 'button-primary' : 'button-quiet'}`}
                          style={{ width: 'auto', minWidth: 72, flex: '0 0 auto' }}
                          aria-pressed={loveSyncEnabled}
                          disabled={busyAction !== null}
                          onClick={() => void toggleLoveSync()}
                        >
                          {loveSyncEnabled ? 'On' : 'Off'}
                        </button>
                      </div>
                    </section>
                    <section className="card setting-card">
                      <strong style={{ display: 'block', marginBottom: 4 }}>Ignore keywords or channels</strong>
                      <p style={{ margin: '0 0 10px', fontSize: '0.84rem', opacity: 0.78 }}>
                        Comma-separated words skipped if found in a video title or channel (e.g. tutorial, review, reaction).
                      </p>
                      <input
                        type="text"
                        value={blockedInput}
                        onChange={(e) => setBlockedInput(e.target.value)}
                        placeholder="tutorial, guitar lesson, reaction"
                        style={{
                          width: '100%',
                          height: 40,
                          borderRadius: 10,
                          padding: '0 12px',
                          border: '1px solid rgba(32, 26, 20, 0.22)',
                          background: 'rgba(255, 255, 255, 0.8)',
                          color: 'inherit',
                          font: 'inherit',
                          boxSizing: 'border-box',
                        }}
                      />
                      <div className="setting-card-footer">
                        <span>
                          {blockedInput === savedBlockedInput
                            ? 'Filter list is up to date.'
                            : 'You have unsaved filter changes.'}
                        </span>
                        <button
                          type="button"
                          className="button button-primary settings-save"
                          disabled={blockedInput === savedBlockedInput || busyAction === 'blocked'}
                          onClick={() => void saveBlockedKeywords()}
                        >
                          {busyAction === 'blocked' ? 'Saving…' : 'Save filters'}
                        </button>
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
            <div className="dev-credits" aria-label="Developer credits">
              <a className="dev-credits-author" href="https://kuberbassi.com" target="_blank" rel="noreferrer" title="kuberbassi.com">
                <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216ZM96,128a32,32,0,0,0,57.6,19.2,8,8,0,0,1,12.8,9.61,48,48,0,1,1,0-57.62,8,8,0,0,1-12.8,9.61A32,32,0,0,0,96,128Z" /></svg>
                <span>Kuber Bassi</span>
              </a>
              <div className="dev-credits-actions">
                <a className="dev-icon-btn" href="https://trackmark.kuberbassi.com/" target="_blank" rel="noreferrer" aria-label="Trackmark website" title="trackmark.kuberbassi.com">
                  <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M128,24h0A104,104,0,1,0,232,128,104.12,104.12,0,0,0,128,24Zm88,104a87.61,87.61,0,0,1-3.33,24H174.16a157.44,157.44,0,0,0,0-48h38.51A87.61,87.61,0,0,1,216,128ZM102,168H154a115.11,115.11,0,0,1-26,45A115.27,115.27,0,0,1,102,168Zm-3.9-16a140.84,140.84,0,0,1,0-48h59.88a140.84,140.84,0,0,1,0,48ZM40,128a87.61,87.61,0,0,1,3.33-24H81.84a157.44,157.44,0,0,0,0,48H43.33A87.61,87.61,0,0,1,40,128ZM154,88H102a115.11,115.11,0,0,1,26-45A115.27,115.27,0,0,1,154,88Zm52.33,0H170.71a135.28,135.28,0,0,0-22.3-45.6A88.29,88.29,0,0,1,206.37,88ZM107.59,42.4A135.28,135.28,0,0,0,85.29,88H49.63A88.29,88.29,0,0,1,107.59,42.4ZM49.63,168H85.29a135.28,135.28,0,0,0,22.3,45.6A88.29,88.29,0,0,1,49.63,168Zm98.78,45.6a135.28,135.28,0,0,0,22.3-45.6h35.66A88.29,88.29,0,0,1,148.41,213.6Z" /></svg>
                </a>
                <a className="dev-icon-btn" href="https://github.com/kuberbassi/trackmark" target="_blank" rel="noreferrer" aria-label="Trackmark on GitHub" title="GitHub">
                  <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.31,75.68A59.78,59.78,0,0,0,202.93,28,8,8,0,0,0,196,24a59.75,59.75,0,0,0-48,24H124A59.75,59.75,0,0,0,76,24a8,8,0,0,0-6.93,4,59.78,59.78,0,0,0-5.38,47.68A58.14,58.14,0,0,0,56,104v8a56.06,56.06,0,0,0,48.44,55.47A39.8,39.8,0,0,0,96,192v8H72a24,24,0,0,1-24-24A40,40,0,0,0,8,136a8,8,0,0,0,0,16,24,24,0,0,1,24,24,40,40,0,0,0,40,40H96v16a8,8,0,0,0,16,0V192a24,24,0,0,1,48,0v40a8,8,0,0,0,16,0V192a39.8,39.8,0,0,0-8.44-24.53A56.06,56.06,0,0,0,216,112v-8A58.14,58.14,0,0,0,208.31,75.68ZM200,112a40,40,0,0,1-40,40H112a40,40,0,0,1-40-40v-8a41.74,41.74,0,0,1,6.9-22.48A8,8,0,0,0,80,73.83a43.81,43.81,0,0,1,.79-33.58,43.88,43.88,0,0,1,32.32,20.06A8,8,0,0,0,119.82,64h32.35a8,8,0,0,0,6.74-3.69,43.87,43.87,0,0,1,32.32-20.06A43.81,43.81,0,0,1,192,73.83a8.09,8.09,0,0,0,1,7.65A41.72,41.72,0,0,1,200,104Z" /></svg>
                </a>
                <a className="dev-icon-btn" href="mailto:me@kuberbassi.com" aria-label="Email me@kuberbassi.com" title="me@kuberbassi.com">
                  <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM203.43,64,128,133.15,52.57,64ZM216,192H40V74.19l82.59,75.71a8,8,0,0,0,10.82,0L216,74.19V192Z" /></svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </motion.main>
    </MotionConfig>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing settings root element.');

createRoot(rootElement).render(<OptionsApp />);
