import { createRoot } from 'react-dom/client';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { SchoolPointAudioPlayer, createAudioPlaybackHandle } from '../src/shared/audio';
import type { AudioPlaybackHandle, AudioPlaybackSnapshot } from '../src/shared/audio';

/**
 * TEMPORARY diagnostic harness (delete after the playback investigation).
 * Mounts the REAL playback pipeline against a Playwright-intercepted
 * stream route serving real fixture bytes.
 */

export const PROBE_UUID = 'probe-mp3-uuid';

declare global {
  interface Window {
    __probe?: {
      snapshots: AudioPlaybackSnapshot[];
      handle: AudioPlaybackHandle | null;
      support: Record<string, { isTypeSupported: boolean; canPlayType: string }>;
      errors: string[];
      mse?: Record<string, unknown>;
    };
    __mp3Bytes?: number[];
  }
}

const MIME_CANDIDATES = [
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'audio/webm',
  'audio/mpeg;codecs="mp3"',
  'audio/mp4;codecs="mp4a.40.2"',
  'audio/webm;codecs="opus"',
];

function buildSupportTable(): Record<string, { isTypeSupported: boolean; canPlayType: string }> {
  const out: Record<string, { isTypeSupported: boolean; canPlayType: string }> = {};
  const el = document.createElement('audio');
  for (const mime of MIME_CANDIDATES) {
    let supported = false;
    try {
      supported = MediaSource.isTypeSupported(mime);
    } catch {
      supported = false;
    }
    out[mime] = { isTypeSupported: supported, canPlayType: el.canPlayType(mime) };
  }
  return out;
}

/** Direct MSE behavior for audio/mpeg: addSourceBuffer, mode set, real append. */
async function runMseDiagnostics(): Promise<void> {
  const report: Record<string, unknown> = {};
  const bytes = window.__mp3Bytes ? new Uint8Array(window.__mp3Bytes) : null;
  report.byteLength = bytes ? bytes.length : 0;

  for (const mode of ['segments', 'sequence']) {
    const entry: Record<string, unknown> = { mode };
    const ms = new MediaSource();
    const audio = document.createElement('audio');
    audio.muted = true;
    const url = URL.createObjectURL(ms);
    audio.src = url;
    try {
      await new Promise<void>((resolve, reject) => {
        const to = setTimeout(() => reject(new Error('sourceopen-timeout')), 5000);
        ms.addEventListener('sourceopen', () => {
          clearTimeout(to);
          resolve();
        }, { once: true });
      });
      entry.sourceopen = true;
      let sb: SourceBuffer | null = null;
      try {
        sb = ms.addSourceBuffer('audio/mpeg');
        entry.addSourceBuffer = 'ok';
      } catch (e) {
        entry.addSourceBuffer = 'throw:' + (e instanceof Error ? e.name + ':' + e.message : String(e));
      }
      if (sb) {
        try {
          sb.mode = mode as SourceBufferMode;
          entry.modeSet = 'ok:' + sb.mode;
        } catch (e) {
          entry.modeSet = 'throw:' + (e instanceof Error ? e.name + ':' + e.message : String(e));
        }
        if (bytes) {
          try {
            const done = new Promise<void>((resolve, reject) => {
              const to = setTimeout(() => reject(new Error('updateend-timeout')), 8000);
              sb!.addEventListener('updateend', () => { clearTimeout(to); resolve(); }, { once: true });
              sb!.addEventListener('error', () => { clearTimeout(to); reject(new Error('sb-error-event')); }, { once: true });
            });
            sb.appendBuffer(bytes.buffer.slice(0, Math.min(bytes.byteLength, 65536)));
            await done;
            entry.append64k = 'ok';
          } catch (e) {
            entry.append64k = 'throw:' + (e instanceof Error ? e.name + ':' + e.message : String(e));
          }
        }
      }
      try {
        if (ms.readyState === 'open') ms.endOfStream();
        entry.endOfStream = 'ok';
      } catch (e) {
        entry.endOfStream = 'throw:' + (e instanceof Error ? e.name + ':' + e.message : String(e));
      }
      entry.duration = audio.duration;
    } catch (e) {
      entry.fatal = e instanceof Error ? e.name + ':' + e.message : String(e);
    } finally {
      URL.revokeObjectURL(url);
    }
    report[mode] = entry;
  }
  if (window.__probe) window.__probe.mse = report;
}

function Probe() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [support] = useState(buildSupportTable);

  useEffect(() => {
    window.__probe = window.__probe ?? { snapshots: [], handle: null, support, errors: [] };
    window.__probe.support = support;
    void runMseDiagnostics();
    const container = containerRef.current;
    if (!container) return;

    window.addEventListener('error', (e) => {
      if (window.__probe) window.__probe.errors.push('window-error: ' + e.message);
    });

    const handle = createAudioPlaybackHandle({
      container,
      sourceUrl: `/api/v1/assets/${PROBE_UUID}/stream`,
    });
    window.__probe.handle = handle;
    const unsubscribe = (handle as unknown as { subscribe: (l: () => void) => () => void }).subscribe(() => {
      const snap = handle.getSnapshot();
      const log = window.__probe?.snapshots;
      if (log && (log.length === 0 || JSON.stringify(log[log.length - 1]) !== JSON.stringify(snap))) {
        log.push({ ...snap });
      }
    });
    // Record the initial snapshot too.
    window.__probe.snapshots.push({ ...handle.getSnapshot() });

    return () => {
      unsubscribe();
      handle.destroy();
      window.__probe!.handle = null;
    };
  }, [support]);

  return (
    <div>
      <h2>Audio playback probe (temporary)</h2>
      <pre id="mse-support">{JSON.stringify(support, null, 1)}</pre>
      <h3>Direct handle (wavesurferAdapter + transport)</h3>
      <div id="probe-handle-container" ref={containerRef} style={{ height: 48 }} />
      <div id="probe-handle-state">handle mounted</div>
      <h3>Real component (SchoolPointAudioPlayer)</h3>
      <SchoolPointAudioPlayer assetUuid={PROBE_UUID} title="probe-tone.mp3" />
    </div>
  );
}

window.addEventListener('load', () => {
  // Auth token so buildStreamHeaders() succeeds (route is intercepted anyway).
  localStorage.setItem('sp.auth.access-token.v1', 'probe-token');
  const rootEl = document.getElementById('root');
  if (rootEl == null) throw new Error('probe harness: #root missing');
  createRoot(rootEl).render(
    <StrictMode>
      <Probe />
    </StrictMode>,
  );
});
