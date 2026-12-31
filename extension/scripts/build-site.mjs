import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const extensionDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryDir = path.resolve(extensionDir, '..');
const sourceDir = path.join(repositoryDir, 'site', 'src');
const outputDir = path.join(repositoryDir, 'site', 'dist');
const fontDir = path.join(extensionDir, 'node_modules', '@fontsource', 'barlow-condensed');

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

await build({
  entryPoints: [{ in: path.join(sourceDir, 'site.tsx'), out: 'site' }],
  outdir: outputDir,
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'esm',
  jsx: 'automatic',
  nodePaths: [path.join(extensionDir, 'node_modules')],
  loader: { '.woff': 'file', '.woff2': 'file' },
  assetNames: 'fonts/[name]',
});

await cp(path.join(sourceDir, 'index.html'), path.join(outputDir, 'index.html'));
await mkdir(path.join(outputDir, 'privacy'), { recursive: true });
await cp(
  path.join(sourceDir, 'privacy', 'index.html'),
  path.join(outputDir, 'privacy', 'index.html'),
);
await mkdir(path.join(outputDir, 'terms'), { recursive: true });
await cp(
  path.join(sourceDir, 'terms', 'index.html'),
  path.join(outputDir, 'terms', 'index.html'),
);
for (const file of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt']) {
  await cp(path.join(sourceDir, file), path.join(outputDir, file));
}
await mkdir(path.join(outputDir, 'assets'), { recursive: true });
await cp(
  path.join(extensionDir, 'assets', 'trackmark.svg'),
  path.join(outputDir, 'assets', 'trackmark.svg'),
);
await mkdir(path.join(outputDir, 'fonts'), { recursive: true });
await cp(path.join(fontDir, 'LICENSE'), path.join(outputDir, 'fonts', 'OFL.txt'));

console.log(`Built Trackmark website into ${outputDir}`);
