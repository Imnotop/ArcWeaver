/**
 * Cross-platform copy script for Next.js standalone build.
 * Works on Windows, macOS, and Linux.
 *
 * After `next build` with `output: "standalone"`, the static assets
 * and public folder need to be copied into the standalone output directory.
 */
import { cpSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const standaloneDir = join(root, '.next', 'standalone');
const staticSrc = join(root, '.next', 'static');
const staticDest = join(standaloneDir, '.next', 'static');
const publicSrc = join(root, 'public');
const publicDest = join(standaloneDir, 'public');

if (!existsSync(standaloneDir)) {
  console.log('[copy-assets] No standalone directory found, skipping copy.');
  process.exit(0);
}

try {
  mkdirSync(dirname(staticDest), { recursive: true });
  cpSync(staticSrc, staticDest, { recursive: true });
  console.log('[copy-assets] Copied .next/static -> .next/standalone/.next/static');

  cpSync(publicSrc, publicDest, { recursive: true });
  console.log('[copy-assets] Copied public -> .next/standalone/public');
} catch (err) {
  console.error('[copy-assets] Copy failed:', err);
  process.exit(1);
}
