import { test } from '@playwright/test';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * TEMPORARY diagnostic probe (delete after the playback investigation).
 * Serves a real MP3 fixture at the intercepted stream route and dumps the
 * full runtime behavior of the REAL pipeline (transport + adapter + component).
 */
test('audio playback probe — dump pipeline behavior for real MP3 bytes', async ({ page }) => {
  const mp3 = readFileSync(join(HERE, '..', 'public', 'probe-tmp', 'probe-tone.mp3'));
  const requests: Array<{ url: string; range: string | null }> = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(`[browser-console-error] ${msg.text()}`);
  });
  page.on('pageerror', (err) => console.log(`[browser-pageerror] ${err}`));

  await page.route('**/api/v1/assets/*/stream', async (route) => {
    const req = route.request();
    requests.push({ url: req.url(), range: req.headers()['range'] ?? null });
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'audio/mpeg',
        'accept-ranges': 'bytes',
        'content-length': String(mp3.byteLength),
      },
      body: mp3,
    });
  });

  // NOTE: :3000 is the live vite dev server; :3002 is a stale preview build.
  await page.addInitScript((bytes: number[]) => {
    (window as unknown as { __mp3Bytes?: number[] }).__mp3Bytes = bytes;
  }, Array.from(mp3));
  await page.goto('http://localhost:3000/e2e/audio-playback-probe.html');
  await page.waitForFunction(() => window.__probe != null, null, { timeout: 15000 });
  // Let transport + peaks + wavesurfer settle.
  await page.waitForTimeout(9000);

  const dump = await page.evaluate(() => ({
    support: window.__probe?.support,
    snapshots: window.__probe?.snapshots,
    errors: window.__probe?.errors,
    mse: window.__probe?.mse,
    componentText: document.body.innerText.slice(0, 1200),
  }));
  console.log(`[probe-requests] count=${requests.length} ${JSON.stringify(requests)}`);
  console.log(`[probe-mse] ${JSON.stringify(dump.mse, null, 1)}`);
  console.log(`[probe-support] ${JSON.stringify(dump.support, null, 1)}`);
  console.log(`[probe-snapshots] ${JSON.stringify(dump.snapshots, null, 1)}`);
  console.log(`[probe-errors] ${JSON.stringify(dump.errors)}`);
  console.log(`[probe-component-text] ${JSON.stringify(dump.componentText)}`);

  // Attempt real playback through the handle: play, wait, read time.
  const playback = await page.evaluate(async () => {
    const handle = window.__probe?.handle;
    if (!handle) return { ok: false, reason: 'no-handle' };
    const before = { ...handle.getSnapshot() };
    await handle.play();
    await new Promise((r) => setTimeout(r, 2500));
    const during = { ...handle.getSnapshot() };
    handle.pause();
    await new Promise((r) => setTimeout(r, 300));
    const after = { ...handle.getSnapshot() };
    return { ok: true, before, during, after };
  });
  console.log(`[probe-playback] ${JSON.stringify(playback, null, 1)}`);
  console.log(`[probe-requests-final] count=${requests.length}`);
});
