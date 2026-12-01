import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Resvg } from '@resvg/resvg-js';

const extensionDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(extensionDir, 'dist');

async function loadBuildEnv() {
  const env = {
    LASTFM_API_KEY: process.env.LASTFM_API_KEY ?? '',
    LASTFM_API_SECRET: process.env.LASTFM_API_SECRET ?? '',
  };
  const envPath = path.join(extensionDir, '.env.local');

  try {
    const contents = await readFile(envPath, 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*(LASTFM_API_KEY|LASTFM_API_SECRET)\s*=\s*(.*?)\s*$/);
      if (match && !env[match[1]]) {
        env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return env;
}

const credentials = await loadBuildEnv();
if (
  process.argv.includes('--require-credentials') &&
  (credentials.LASTFM_API_KEY.length !== 32 ||
    credentials.LASTFM_API_SECRET.length !== 32)
) {
  throw new Error(
    'Release packaging requires 32-character LASTFM_API_KEY and LASTFM_API_SECRET values in .env.local or the environment.',
  );
}

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const wasmDir = path.join(extensionDir, 'src', 'wasm');
for (const requiredFile of ['scrobble_core.js', 'scrobble_core_bg.wasm']) {
  try {
    await readFile(path.join(wasmDir, requiredFile));
  } catch {
    throw new Error('WASM output missing. Run "npm run build:wasm" first.');
  }
}

await build({
  entryPoints: [
    { in: path.join(extensionDir, 'src', 'background.ts'), out: 'background' },
    { in: path.join(extensionDir, 'src', 'content.ts'), out: 'content' },
    { in: path.join(extensionDir, 'src', 'page.ts'), out: 'page' },
    { in: path.join(extensionDir, 'src', 'popup.tsx'), out: 'popup' },
    { in: path.join(extensionDir, 'src', 'options.tsx'), out: 'options' },
  ],
  outdir: outputDir,
  bundle: true,
  platform: 'browser',
  target: 'chrome116',
  format: 'esm',
  entryNames: '[name]',
  chunkNames: 'chunks/[name]-[hash]',
  define: {
    __LASTFM_API_KEY__: JSON.stringify(credentials.LASTFM_API_KEY),
    __LASTFM_API_SECRET__: JSON.stringify(credentials.LASTFM_API_SECRET),
  },
});

const contentJs = path.join(outputDir, 'content.js');
const contentSource = await readFile(contentJs, 'utf8');
if (/^\s*import\s/m.test(contentSource)) {
  throw new Error('The content script must be bundled without ES module imports.');
}

await cp(path.join(extensionDir, 'manifest.json'), path.join(outputDir, 'manifest.json'));
await cp(path.join(extensionDir, 'src', 'ui.css'), path.join(outputDir, 'ui.css'));
await cp(path.join(extensionDir, 'src', 'popup.html'), path.join(outputDir, 'popup.html'));
await cp(path.join(extensionDir, 'src', 'options.html'), path.join(outputDir, 'options.html'));
const assetsDir = path.join(extensionDir, 'assets');
const svgPath = path.join(assetsDir, 'trackmark.svg');
const logoSvg = await readFile(svgPath, 'utf8');
for (const size of [16, 48, 128]) {
  const icon = new Resvg(logoSvg, {
    fitTo: { mode: 'width', value: size },
  }).render();
  await writeFile(path.join(outputDir, `icon${size}.png`), icon.asPng());
}
await mkdir(path.join(outputDir, 'assets'), { recursive: true });
await cp(svgPath, path.join(outputDir, 'assets', 'trackmark.svg'));
await mkdir(path.join(outputDir, 'fonts'), { recursive: true });
await cp(
  path.join(
    extensionDir,
    'node_modules',
    '@fontsource',
    'barlow-condensed',
    'files',
    'barlow-condensed-latin-800-italic.woff2',
  ),
  path.join(outputDir, 'fonts', 'barlow-condensed-latin-800-italic.woff2'),
);
await cp(
  path.join(extensionDir, 'node_modules', '@fontsource', 'barlow-condensed', 'LICENSE'),
  path.join(outputDir, 'fonts', 'OFL.txt'),
);
await mkdir(path.join(outputDir, 'wasm'), { recursive: true });
await cp(wasmDir, path.join(outputDir, 'wasm'), { recursive: true });

const files = (await readdir(outputDir)).sort();
console.log(`Built extension into ${outputDir}\n${files.join('\n')}`);
