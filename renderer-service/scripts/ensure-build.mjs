#!/usr/bin/env node
/**
 * Prevents the renderer-service from running a STALE build.
 *
 * `dist/` is gitignored, so a change in `src/` never reaches the artifact
 * that `npm start` executes. A stale artifact silently ignores the current
 * configuration — that is exactly how the CORS allow-list
 * (`CORS_ORIGINS` → `CORS_ORIGIN`) was lost: the running service answered
 * with one hardcoded origin instead of the configured list.
 *
 * The check compares the newest source file with the build output:
 * - the build is missing or older than the sources → rebuild (loudly, and the
 *   start fails if the build fails — a stale artifact is never used silently);
 * - the build is up to date → nothing to do (this is the case in the Docker
 *   image, where the build runs during the image build).
 */
import { readdirSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const serviceRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(serviceRoot, 'src');
const outFile = join(serviceRoot, 'dist', 'index.js');

/** Newest mtime (ms) of every file under a directory. */
function newestMtime(dir) {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      newest = Math.max(newest, newestMtime(full));
    } else if (entry.isFile()) {
      newest = Math.max(newest, statSync(full).mtimeMs);
    }
  }
  return newest;
}

const sourceTime = newestMtime(srcDir);
const buildTime = existsSync(outFile) ? statSync(outFile).mtimeMs : 0;

if (buildTime >= sourceTime && buildTime > 0) {
  console.log('[renderer-service] build is up to date');
  process.exit(0);
}

console.log('[renderer-service] sources are newer than dist/ — rebuilding');
const build = spawnSync('npm', ['run', 'build'], {
  cwd: serviceRoot,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (build.status !== 0) {
  console.error(
    '[renderer-service] build failed — refusing to start with a stale artifact. ' +
      'Run `npm install` (dev dependencies) and try again.',
  );
  process.exit(build.status ?? 1);
}
