import '@fontsource/barlow-condensed/latin-800-italic.css';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './site.css';

const githubUrl = 'https://github.com/kuberbassi/trackmark';
const releaseUrl = 'https://github.com/kuberbassi/trackmark/releases';
const downloadUrl =
  'https://github.com/kuberbassi/trackmark/releases/latest/download/trackmark.zip';
const tickerFeatures = [
  'LOCAL BY DESIGN',
  'PLAYBACK-AWARE',
  'RUST + WEBASSEMBLY',
  'LAST.FM ONLY',
];
const copyrightYear = new Date().getFullYear();
const copyrightYears =
  copyrightYear <= 2026 ? '2026' : `2026-${String(copyrightYear).slice(-2)}`;

function ChromeIcon() {
  return (
    <svg
      className="brand-icon chrome-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="11" fill="#fbbc04" />
      <path
        d="M12 1a11 11 0 0 1 9.53 5.5H12a5.5 5.5 0 0 0-4.76 2.75L4.5 4.75A11 11 0 0 1 12 1Z"
        fill="#ea4335"
      />
      <path
        d="M21.53 6.5A11 11 0 0 1 7 22l3.18-5.5a5.5 5.5 0 0 0 5.02-7.75h6.33Z"
        fill="#34a853"
      />
      <circle
        cx="12"
        cy="12"
        r="4.25"
        fill="#4285f4"
        stroke="#fff"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      className="brand-icon github-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M12 .5a12 12 0 0 0-3.8 23.38c.6.11.82-.26.82-.58v-2.05c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.74.08-.74 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49 1 .11-.78.42-1.3.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22 0 1.6-.01 2.9-.01 3.29 0 .32.22.69.83.58A12 12 0 0 0 12 .5Z"
      />
    </svg>
  );
}

function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 180, damping: 24, delay }
      }
    >
      {children}
    </motion.div>
  );
}

function LandingPage() {
  const reduceMotion = useReducedMotion();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) {
        window.clearTimeout(toastTimer.current);
      }
    },
    [],
  );

  function showStoreComingSoon() {
    setToastMessage('Chrome Web Store listing coming soon. GitHub ZIP is available now.');
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
    }
    toastTimer.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimer.current = null;
    }, 3600);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="site-shell">
        <nav className="site-nav" aria-label="Main navigation">
          <a className="site-brand" href="#top" aria-label="Trackmark home">
            <img src="./assets/trackmark.svg" alt="" />
            <span>TRACKMARK</span>
          </a>
          <div className="site-nav-links">
            <a href="#why-trackmark">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#install">Install</a>
          </div>
          <a
            className="nav-cta"
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
          >
            <GitHubIcon />
            GitHub <span className="arrow-icon" aria-hidden="true">↗</span>
          </a>
        </nav>

        <main id="top">
          <section className="hero-section">
            <div className="hero-glow" aria-hidden="true" />
            <div className="orbit orbit-one" aria-hidden="true" />
            <div className="orbit orbit-two" aria-hidden="true" />

            <div className="hero-copy">
              <motion.p
                className="eyebrow"
                initial={reduceMotion ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.5 }}
              >
                YOUTUBE MUSIC + YOUTUBE <span>×</span> LAST.FM
              </motion.p>
              <motion.h1
                initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 160, damping: 20, delay: 0.08 }
                }
              >
                Every play.
                <br />
                <em>Remembered.</em>
              </motion.h1>
              <motion.p
                className="hero-description"
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.5, delay: 0.18 }}
              >
                A small, local-first Chrome extension that scrobbles verified
                music from YouTube Music and YouTube. Nothing to host. Nothing
                to sync.
              </motion.p>
              <motion.div
                className="hero-actions"
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.45, delay: 0.26 }}
              >
                <a
                  className="button button-primary hero-button"
                  href={downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ChromeIcon />
                  Download for Chrome{' '}
                  <span className="arrow-icon" aria-hidden="true">
                    ↓
                  </span>
                </a>
                <a
                  className="button button-outline hero-button"
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <GitHubIcon />
                  Release packages{' '}
                  <span className="arrow-icon" aria-hidden="true">
                    ↗
                  </span>
                </a>
              </motion.div>
              <motion.p
                className="hero-footnote"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.5, delay: 0.4 }}
              >
                Chrome desktop <span>·</span> Music only <span>·</span> Last.fm
              </motion.p>
            </div>

            <motion.div
              className="hero-art"
              role="img"
              aria-label="Illustrative Trackmark extension preview with a connected Last.fm account, sample track, and auto-scrobble setting"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 130, damping: 18, delay: 0.12 }
              }
            >
              <div className="art-topline">
                <div className="art-brand">
                  <img src="./assets/trackmark.svg" alt="" />
                  <span>
                    <strong>TRACKMARK</strong>
                    <small>LAST.FM SCROBBLER</small>
                  </span>
                </div>
                <span className="art-preview-tag">PREVIEW</span>
              </div>
              <div className="art-account-card">
                <span className="art-connected-dot" />
                <span className="art-account-copy">
                  <strong>Connected to Last.fm</strong>
                  <small>Your browser is linked</small>
                </span>
                <span className="art-menu" aria-hidden="true">···</span>
              </div>
              <div className="art-track">
                <div className="art-cover">
                  <svg viewBox="0 0 80 80" aria-hidden="true">
                    <path d="M14 53 29 37l10 9 12-18 17 25" />
                    <circle cx="57" cy="19" r="5" />
                  </svg>
                </div>
                <div className="art-track-copy">
                  <span className="art-label">NOW PLAYING</span>
                  <strong>Everyday Sounds</strong>
                  <span>Trackmark Sessions</span>
                </div>
                <div className="art-equalizer" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              </div>
              <div className="art-progress">
                <motion.span
                  initial={{ width: reduceMotion ? '58%' : '0%' }}
                  animate={{ width: '58%' }}
                  transition={{ duration: reduceMotion ? 0 : 1.2, delay: 0.4 }}
                />
              </div>
              <div className="art-bottomline">
                <span>PLAYING · SCROBBLE ELIGIBLE</span>
                <strong>01:42 <i>/</i> 02:56</strong>
              </div>
              <div className="art-toggle-card">
                <span className="art-toggle-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M4 10v4m4-8v12m4-9v6m4-11v16m4-10v4" />
                  </svg>
                </span>
                <span className="art-toggle-copy">
                  <strong>Auto scrobble</strong>
                  <small>When playback qualifies</small>
                </span>
                <span className="art-switch" aria-hidden="true">
                  <i />
                </span>
              </div>
              <div className="art-meta-row">
                <span>Queue empty</span>
                <span>Verified by YouTube Music</span>
              </div>
            </motion.div>
          </section>

          <section className="ticker" aria-label="Trackmark highlights">
            <span className="sr-only">
              Local by design. Playback-aware. Rust and WebAssembly. Last.fm only.
            </span>
            <div className="ticker-track" aria-hidden="true">
              {[0, 1].map((copy) => (
                <div className="ticker-group" key={copy}>
                  {[0, 1].map((repeat) => (
                    <span className="ticker-set" key={repeat}>
                      {tickerFeatures.map((feature) => (
                        <span className="ticker-pair" key={feature}>
                          <span>{feature}</span>
                          <i>✳</i>
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </section>

          <section id="why-trackmark" className="content-section feature-section">
            <Reveal className="section-intro">
              <span className="section-kicker">SMALL TOOL. REAL LISTENING.</span>
              <h2>
                Built for the way
                <br />
                <em>you actually listen.</em>
              </h2>
              <p>
                Trackmark watches the player, not your history. Paused time,
                ads, and big seek jumps do not count as listening.
              </p>
            </Reveal>
            <div className="feature-grid">
              <Reveal className="feature-card feature-card-red" delay={0.04}>
                <span className="feature-number">01</span>
                <svg
                  className="feature-symbol"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  />
                  <path d="m20 16 13 8-13 8z" fill="currentColor" />
                </svg>
                <h3>Playback, not guesswork.</h3>
                <p>
                  Scrobbles are based on observed playback time, excluding
                  pauses, ads, and large seek jumps.
                </p>
              </Reveal>
              <Reveal className="feature-card" delay={0.1}>
                <span className="feature-number">02</span>
                <svg
                  className="feature-symbol"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    d="M8 20v8m8-16v24m8-18v12m8-20v28m8-16v8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
                <h3>Rust core. Browser speed.</h3>
                <p>
                  The listening rules and request signing run in a compact
                  WebAssembly core inside the extension.
                </p>
              </Reveal>
              <Reveal className="feature-card" delay={0.16}>
                <span className="feature-number">03</span>
                <svg
                  className="feature-symbol"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    d="M24 5 39 11v11c0 10-6 17-15 21C15 39 9 32 9 22V11z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="m17 23 5 5 10-11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <h3>Your data stays yours.</h3>
                <p>
                  Your Last.fm session and retry queue stay in local browser
                  storage. Trackmark has no account server.
                </p>
              </Reveal>
            </div>
          </section>

          <section id="how-it-works" className="how-section">
            <div className="content-section how-inner">
              <Reveal className="section-intro">
                <span className="section-kicker">THREE STEPS. THAT'S IT.</span>
                <h2>
                  Press play.
                  <br />
                  <em>We'll remember.</em>
                </h2>
              </Reveal>
              <div className="steps-grid">
                {[
                  {
                    number: '01',
                    title: 'Connect Last.fm',
                    body: 'Authorize Trackmark once. Your session is saved only in this browser.',
                  },
                  {
                    number: '02',
                    title: 'Play music on YouTube',
                    body: 'Category, YouTube Music, Topic metadata, and song-title signals verify music. Unknown videos are skipped.',
                  },
                  {
                    number: '03',
                    title: 'Keep your history',
                    body: 'Qualifying tracks go straight to Last.fm. If the network drops, they queue for retry.',
                  },
                ].map((step, index) => (
                  <Reveal key={step.number} className="step-card" delay={index * 0.08}>
                    <span className="step-number">{step.number}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          <section id="install" className="content-section install-section">
            <Reveal className="install-heading">
              <span className="section-kicker">YOUR NEXT LISTEN STARTS HERE</span>
              <h2>
                Pick your
                <br />
                <em>way to install.</em>
              </h2>
            </Reveal>
            <div className="install-grid">
              <Reveal className="install-card install-card-store">
                <span className="install-tag">COMING SOON</span>
                <h3>Chrome Web Store</h3>
                <p>
                  The official listing is being prepared. Check back soon.
                </p>
                <button
                  className="store-button"
                  type="button"
                  onClick={showStoreComingSoon}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M4 9h16v11H4zM3 9l2-5h14l2 5M8 9v3m8-3v3M9 20v-6h6v6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                    <ChromeIcon />
                  Chrome Web Store
                  <span className="arrow-icon" aria-hidden="true">
                    ↗
                  </span>
                </button>
              </Reveal>
              <Reveal className="install-card">
                <span className="install-tag">GITHUB RELEASE</span>
                <h3>Direct ZIP</h3>
                <p>
                  Download the ZIP from a release, extract it, then load the
                  folder in Chrome. GitHub installs need manual updates.
                </p>
                <a href={downloadUrl} target="_blank" rel="noreferrer">
                  <GitHubIcon />
                  Download latest ZIP{' '}
                  <span className="arrow-icon" aria-hidden="true">
                    ↓
                  </span>
                </a>
                <a href={releaseUrl} target="_blank" rel="noreferrer">
                  <GitHubIcon />
                  Release details{' '}
                  <span className="arrow-icon" aria-hidden="true">
                    ↗
                  </span>
                </a>
              </Reveal>
            </div>
            <p className="install-note">
              Choose the latest release to find the ZIP. Chrome updates Store
              installs automatically after the Store listing is live.
            </p>
          </section>

          <section className="final-cta">
            <div className="final-cta-glow" aria-hidden="true" />
            <Reveal className="final-cta-content">
              <span className="section-kicker">NO SERVER. NO SYNC. JUST MUSIC.</span>
              <h2>
                Your music has
                <br />
                <em>a memory now.</em>
              </h2>
              <div className="hero-actions">
                <a
                  className="button button-paper"
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <GitHubIcon />
                  GitHub releases{' '}
                  <span className="arrow-icon" aria-hidden="true">
                    ↗
                  </span>
                </a>
                <a
                  className="button button-dark-outline"
                  href={githubUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <GitHubIcon />
                  View on GitHub
                </a>
              </div>
            </Reveal>
          </section>
        </main>

        <AnimatePresence>
          {toastMessage && (
            <motion.div
              key="store-coming-soon"
              className="site-toast"
              role="status"
              aria-live="polite"
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 16, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10, scale: 0.98 }
              }
              transition={{ duration: reduceMotion ? 0 : 0.2 }}
            >
              <span className="toast-mark" aria-hidden="true">✓</span>
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>

        <footer className="site-footer">
          <div className="footer-identity">
            <a className="site-brand" href="#top">
              <img src="./assets/trackmark.svg" alt="" />
              <span>TRACKMARK</span>
            </a>
            <span className="footer-copyright">
              © {copyrightYears}{' '}
              <a href="https://kuberbassi.com" target="_blank" rel="noreferrer">
                Kuber Bassi
              </a>{' '}
              · Trackmark
            </span>
          </div>
          <div className="footer-links">
            <a href="#install">Install</a>
            <a href="./privacy/">Privacy</a>
            <a href="mailto:me@kuberbassi.com">me@kuberbassi.com</a>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(<LandingPage />);
