/**
 * Pre-setup script — ensures .env file exists before first run.
 * Works on Windows, macOS, and Linux.
 *
 * If .env is missing, copies .env.example → .env automatically.
 */
import { existsSync, copyFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const envFile = join(root, '.env');
const envExample = join(root, '.env.example');

if (!existsSync(envFile)) {
  if (existsSync(envExample)) {
    copyFileSync(envExample, envFile);
    console.log('[pre-setup] Created .env from .env.example');
  } else {
    console.warn('[pre-setup] Warning: Neither .env nor .env.example found.');
    console.warn('[pre-setup] You may need to create .env manually with DATABASE_URL.');
  }
} else {
  console.log('[pre-setup] .env already exists, skipping.');
}
