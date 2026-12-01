import Lenis from 'lenis';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import {
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './site.css';
import 'lenis/dist/lenis.css';

const githubUrl = 'https://github.com/kuberbassi/trackmark';
const releaseUrl = 'https://github.com/kuberbassi/trackmark/releases';
const downloadUrl =
  'https://github.com/kuberbassi/trackmark/releases/latest/download/trackmark.zip';
const chromeStoreUrl: string | null = null;
const copyrightYear = new Date().getFullYear();
const copyrightYears =
  copyrightYear <= 2026 ? '2026' : `2026-${String(copyrightYear).slice(-2)}`;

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

  useEffect(() => {
    if (reduceMotion) return;
    const lenis = new Lenis({
      autoRaf: true,
      anchors: true,
      smoothWheel: true,
      lerp: 0.09,
    });
    return () => lenis.destroy();
  }, [reduceMotion]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="site-shell">
        <nav className="site-nav" aria-label="Main navigation">
          <a className="site-brand" href="#top" aria-label="Trackmark home">
            <img src="./assets/trackmark.svg" alt="" />
            <span>TRACKMARK</span>
          </a>
          <div className="site-nav-links">
            <a href="#how-it-works">How it works</a>
            <a href="#why-trackmark">Why Trackmark</a>
            <a href="#install">Install</a>
          </div>
          <a className="nav-cta" href={githubUrl} target="_blank" rel="noreferrer">
            GitHub <span aria-hidden="true">↗</span>
          </a>
        </nav>

        <main id="top">
          <section className="hero-section">
            <div className="hero-glow" aria-hidden="true" />
            <motion.div
              className="orbit orbit-one"
              aria-hidden="true"
              animate={
                reduceMotion
                  ? undefined
                  : { y: [0, -16, 0], rotate: [0, 5, 0] }
              }
              transition={{
                duration: 8,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
            <motion.div
              className="orbit orbit-two"
              aria-hidden="true"
              animate={reduceMotion ? undefined : { y: [0, 14, 0] }}
              transition={{
                duration: 6,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: 0.5,
              }}
            />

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
                  href={releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub releases <span aria-hidden="true">↗</span>
                </a>
                <a
                  className="button button-outline hero-button"
                  href={githubUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View source <span aria-hidden="true">↗</span>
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
              aria-label="Trackmark playback preview"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 130, damping: 18, delay: 0.12 }
              }
            >
              <div className="art-topline">
                <span className="art-indicator" />
                LIVE FROM YOUR BROWSER
                <span className="art-menu">···</span>
              </div>
              <div className="art-track">
                <div className="art-cover">
                  <img src="./assets/trackmark.svg" alt="" />
                </div>
                <div className="art-track-copy">
                  <span className="art-label">NOW PLAYING</span>
                  <strong>Everyday Sounds</strong>
                  <span>Trackmark Sessions</span>
                </div>
                <div className="art-equalizer" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((bar) => (
                    <motion.span
                      key={bar}
                      animate={
                        reduceMotion
                          ? { scaleY: 0.55 }
                          : { scaleY: [0.35, 1, 0.5, 0.85, 0.35] }
                      }
                      transition={{
                        duration: 1.1 + bar * 0.12,
                        repeat: Infinity,
                        ease: 'easeInOut',
                        delay: bar * 0.08,
                      }}
                    />
                  ))}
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
                <span>LISTENING TIME COUNTS</span>
                <strong>01:42 <i>/</i> 02:56</strong>
              </div>
              <motion.div
                className="scrobble-stamp"
                animate={
                  reduceMotion
                    ? undefined
                    : { rotate: [-5, -2, -5], y: [0, -4, 0] }
                }
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
              >
                <span>LOCAL</span>
                <strong>SCROBBLE</strong>
                <span>NO SERVER NEEDED</span>
              </motion.div>
            </motion.div>
          </section>

          <section className="ticker" aria-label="Trackmark features">
            <div className="ticker-track">
              {[0, 1].map((copy) => (
                <span key={copy} aria-hidden={copy === 1}>
                  LOCAL BY DESIGN <i>✳</i> PLAYBACK-AWARE <i>✳</i> RUST + WEBASSEMBLY{' '}
                  <i>✳</i> LAST.FM ONLY <i>✳</i>
                </span>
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
                <div className="feature-symbol symbol-play" aria-hidden="true">
                  ▶
                </div>
                <h3>Playback, not guesswork.</h3>
                <p>
                  Scrobbles are based on observed playback time, excluding
                  pauses, ads, and large seek jumps.
                </p>
              </Reveal>
              <Reveal className="feature-card" delay={0.1}>
                <span className="feature-number">02</span>
                <div className="feature-symbol symbol-wave" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <h3>Rust core. Browser speed.</h3>
                <p>
                  The listening rules and request signing run in a compact
                  WebAssembly core inside the extension.
                </p>
              </Reveal>
              <Reveal className="feature-card" delay={0.16}>
                <span className="feature-number">03</span>
                <div className="feature-symbol symbol-lock" aria-hidden="true">
                  <span />
                </div>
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
                {chromeStoreUrl ? (
                  <a href={chromeStoreUrl} target="_blank" rel="noreferrer">
                    Install from Chrome Web Store{' '}
                    <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <p>
                    The official listing will be linked here after Google
                    reviews and approves it.
                  </p>
                )}
              </Reveal>
              <Reveal className="install-card">
                <span className="install-tag">GITHUB RELEASE</span>
                <h3>Direct ZIP</h3>
                <p>
                  Download the ZIP from a release, extract it, then load the
                  folder in Chrome. GitHub installs need manual updates.
                </p>
                <a href={downloadUrl} target="_blank" rel="noreferrer">
                  Download latest ZIP <span aria-hidden="true">↓</span>
                </a>
                <a href={releaseUrl} target="_blank" rel="noreferrer">
                  Release details <span aria-hidden="true">↗</span>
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
                  GitHub releases <span aria-hidden="true">↗</span>
                </a>
                <a
                  className="button button-dark-outline"
                  href={githubUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View on GitHub
                </a>
              </div>
            </Reveal>
          </section>
        </main>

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
            <a href={githubUrl} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="#install">Install</a>
            <a href="https://kuberbassi.com" target="_blank" rel="noreferrer">
              kuberbassi.com
            </a>
            <a href="./privacy/">Privacy</a>
            <a href="mailto:me@kuberbassi.com">me@kuberbassi.com</a>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(<LandingPage />);
