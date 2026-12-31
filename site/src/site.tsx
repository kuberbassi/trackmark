import '@fontsource/barlow-condensed/latin-800-italic.css';
import {
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
  useReducedMotion,
} from 'framer-motion';
import Lenis from 'lenis';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { MotionValue } from 'framer-motion';
import { createRoot } from 'react-dom/client';
import './site.css';

const githubUrl = 'https://github.com/kuberbassi/trackmark';
const releaseRepo = 'kuberbassi/trackmark';
const releaseUrl = 'https://github.com/kuberbassi/trackmark/releases';
const latestReleaseUrl = 'https://github.com/kuberbassi/trackmark/releases/latest';
const chromeWebStoreUrl =
  'https://chromewebstore.google.com/detail/ejkdfdfnnnjfpcadkelcnobjnkcbepp?utm_source=item-share-cb';

function trustedReleaseAssetUrl(asset: { browser_download_url?: string }): string {
  if (typeof asset.browser_download_url !== 'string') return '';
  try {
    const url = new URL(asset.browser_download_url);
    return url.origin === 'https://github.com' &&
      url.pathname.startsWith(`/${releaseRepo}/releases/download/`)
      ? url.href
      : '';
  } catch {
    return '';
  }
}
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

// Phosphor Icons, MIT license: https://github.com/phosphor-icons/core
function PhosphorGitHub() {
  return <svg className="footer-icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.31,75.68A59.78,59.78,0,0,0,202.93,28,8,8,0,0,0,196,24a59.75,59.75,0,0,0-48,24H124A59.75,59.75,0,0,0,76,24a8,8,0,0,0-6.93,4,59.78,59.78,0,0,0-5.38,47.68A58.14,58.14,0,0,0,56,104v8a56.06,56.06,0,0,0,48.44,55.47A39.8,39.8,0,0,0,96,192v8H72a24,24,0,0,1-24-24A40,40,0,0,0,8,136a8,8,0,0,0,0,16,24,24,0,0,1,24,24,40,40,0,0,0,40,40H96v16a8,8,0,0,0,16,0V192a24,24,0,0,1,48,0v40a8,8,0,0,0,16,0V192a39.8,39.8,0,0,0-8.44-24.53A56.06,56.06,0,0,0,216,112v-8A58.14,58.14,0,0,0,208.31,75.68ZM200,112a40,40,0,0,1-40,40H112a40,40,0,0,1-40-40v-8a41.74,41.74,0,0,1,6.9-22.48A8,8,0,0,0,80,73.83a43.81,43.81,0,0,1,.79-33.58,43.88,43.88,0,0,1,32.32,20.06A8,8,0,0,0,119.82,64h32.35a8,8,0,0,0,6.74-3.69,43.87,43.87,0,0,1,32.32-20.06A43.81,43.81,0,0,1,192,73.83a8.09,8.09,0,0,0,1,7.65A41.72,41.72,0,0,1,200,104Z" /></svg>;
}

function PhosphorMail() {
  return <svg className="footer-icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM203.43,64,128,133.15,52.57,64ZM216,192H40V74.19l82.59,75.71a8,8,0,0,0,10.82,0L216,74.19V192Z" /></svg>;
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

const qualificationSteps = [
  {
    number: '01',
    title: 'Listen for real playback.',
    body: 'The browser observer follows the player position and state. Pauses, ads, and large seek jumps do not add listening time.',
  },
  {
    number: '02',
    title: 'Earn the scrobble.',
    body: 'The Rust core counts observed playback against your 10–90% setting, capped at four minutes. Tracks of 30 seconds or less are skipped.',
  },
  {
    number: '03',
    title: 'Check that it is music.',
    body: 'YouTube Music uses its track metadata. Regular YouTube videos need music signals; the video title and channel name identify the track without guessing from a generic title.',
  },
  {
    number: '04',
    title: 'Send, or keep it queued.',
    body: 'The extension signs and sends the scrobble directly to Last.fm. Temporary failures stay in Chrome storage and are retried on a five-minute alarm. Reconnect if your Last.fm session expires.',
  },
];

function QualificationStep({
  step,
  index,
  progress,
}: {
  step: (typeof qualificationSteps)[number];
  index: number;
  progress: MotionValue<number>;
}) {
  const start = index / qualificationSteps.length;
  const end = (index + 0.78) / qualificationSteps.length;
  const opacity = useTransform(progress, [start, end], [0.48, 1]);
  const x = useTransform(progress, [start, end], [16, 0]);

  return (
    <motion.article className="qualification-step" style={{ opacity, x }}>
      <span className="qualification-node" aria-hidden="true">
        {step.number}
      </span>
      <div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
      </div>
    </motion.article>
  );
}

function QualificationFlow() {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.75', 'end 0.7'],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 24,
    mass: 0.2,
  });

  return (
    <section
      id="how-it-works"
      className="qualification-section"
      ref={sectionRef}
    >
      <div className="content-section qualification-inner">
        <div className="qualification-intro">
          <h2>
            A play has to
            <br />
            <em>earn its place.</em>
          </h2>
          <p>
            Trackmark checks the listening, the music, and the delivery path
            before a play reaches your Last.fm history.
          </p>
        </div>
        <div className="qualification-timeline">
          <div className="qualification-rail" aria-hidden="true">
            <motion.span style={{ scaleY: progress }} />
          </div>
          <div className="qualification-steps">
            {qualificationSteps.map((step, index) => (
              <QualificationStep
                key={step.number}
                step={step}
                index={index}
                progress={progress}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function LandingPage() {
  const reduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const [compactHeader, setCompactHeader] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(latestReleaseUrl);

  useEffect(() => {
    let active = true;
    fetch(`https://api.github.com/repos/${releaseRepo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.assets)) return;
        const patterns = [/-chrome-extension\.zip$/i, /-edge-extension\.zip$/i, /^trackmark\.zip$/i];
        for (const pattern of patterns) {
          const match = data.assets.find(
            (a: { name?: string; browser_download_url?: string }) =>
              pattern.test(a.name || '') && trustedReleaseAssetUrl(a)
          );
          if (match) {
            setDownloadUrl(trustedReleaseAssetUrl(match));
            return;
          }
        }
        if (typeof data.html_url === 'string' && data.html_url.startsWith(`${releaseUrl}/`)) {
          setDownloadUrl(data.html_url);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const update = () => setCompactHeader((current) => current ? window.scrollY > 24 : window.scrollY > 80);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const lenis = new Lenis({ duration: 1.05, smoothWheel: true, anchors: true });
    let frame = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      frame = window.requestAnimationFrame(raf);
    };
    frame = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, []);

  const { scrollYProgress } = useScroll();
  const pageProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    mass: 0.12,
  });
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroArtY = useTransform(heroProgress, [0, 1], [0, 38]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="site-shell">
        <motion.div
          className="page-scroll-progress"
          style={{ scaleX: pageProgress }}
          aria-hidden="true"
        />
        <div className="site-nav-slot"><nav className={`site-nav${compactHeader ? ' is-compact' : ''}`} aria-label="Main navigation">
          <a className="site-brand" href="#top" aria-label="Trackmark home">
            <img src="./assets/trackmark.svg" alt="" />
            <span>Trackmark</span>
          </a>
          <div className="site-nav-links" aria-hidden={compactHeader} inert={compactHeader}>
            <a href="#why-trackmark">Features</a>
            <a href="#how-it-works">The process</a>
            <a href="#install">Install</a>
          </div>
          <a
            className="nav-cta"
            tabIndex={compactHeader ? -1 : undefined}
            aria-hidden={compactHeader}
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
          >
            <GitHubIcon />
            GitHub <span className="arrow-icon" aria-hidden="true">↗</span>
          </a>
        </nav></div>

        <main id="top">
          <section className="hero-section" ref={heroRef}>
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
                  href={chromeWebStoreUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ChromeIcon />
                  Install from Chrome Web Store{' '}
                  <span className="arrow-icon" aria-hidden="true">
                    ↗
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
              style={{ y: heroArtY }}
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
                    <strong>Trackmark</strong>
                    <small>Last.fm scrobbler</small>
                  </span>
                </div>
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
                  <span className="art-label">Now playing</span>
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


          <section id="why-trackmark" className="content-section feature-section">
            <Reveal className="section-intro">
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
                  The Rust/WebAssembly core counts listening and signs requests. The browser extension observes playback, stores the queue, and talks to Last.fm.
                </p>
              </Reveal>
              <Reveal className="feature-card" delay={0.16}>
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

          <QualificationFlow />

          <section className="how-section">
            <div className="content-section how-inner">
              <Reveal className="section-intro">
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
                    body: 'YouTube Music track data is read directly. Regular YouTube videos need music signals before they are accepted.',
                  },
                  {
                    number: '03',
                    title: 'Keep your history',
                    body: 'Qualifying tracks go straight to Last.fm. If a request fails temporarily, it waits in your local retry queue.',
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
              <h2>
                Pick your
                <br />
                <em>way to install.</em>
              </h2>
            </Reveal>
            <div className="install-grid">
              <Reveal className="install-card install-card-store">
                <h3>Chrome Web Store</h3>
                <p>
                  Install the official extension and receive updates
                  automatically through Chrome.
                </p>
                <motion.a
                  className="store-button"
                  href={chromeWebStoreUrl}
                  target="_blank"
                  rel="noreferrer"
                  whileHover={reduceMotion ? undefined : { scale: 1.025, y: -2 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                >
                  <ChromeIcon />
                  Chrome Web Store
                  <motion.span
                    className="arrow-icon"
                    aria-hidden="true"
                    animate={reduceMotion ? undefined : { x: [0, 3, 0] }}
                    transition={
                      reduceMotion
                        ? undefined
                        : { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
                    }
                  >
                    ↗
                  </motion.span>
                </motion.a>
              </Reveal>
              <Reveal className="install-card">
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
              Chrome updates Store installs automatically. GitHub ZIP installs
              must be updated manually.
            </p>
          </section>

          <section className="final-cta">
            <div className="final-cta-glow" aria-hidden="true" />
            <Reveal className="final-cta-content">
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
                  href={chromeWebStoreUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ChromeIcon />
                  Chrome Web Store
                </a>
              </div>
            </Reveal>
          </section>
        </main>

        <footer className="site-footer">
          <div className="footer-identity">
            <a className="site-brand" href="#top">
              <img src="./assets/trackmark.svg" alt="" />
              <span>Trackmark</span>
            </a>
            <span className="footer-copyright">
              © {copyrightYears}{' '}
              <a href="https://kuberbassi.com" target="_blank" rel="noreferrer">
                Kuber Bassi
              </a>
            </span>
          </div>
          <div className="footer-links">
            <a href="./privacy/">Privacy</a>
            <a href="./terms/">Terms</a>
            <a className="footer-icon-link" href={githubUrl} target="_blank" rel="noreferrer" aria-label="View on GitHub"><PhosphorGitHub /></a>
            <a className="footer-icon-link" href="mailto:me@kuberbassi.com" aria-label="Email me@kuberbassi.com"><PhosphorMail /></a>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(<LandingPage />);
