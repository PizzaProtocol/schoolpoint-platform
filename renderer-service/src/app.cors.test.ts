/**
 * CORS contract of the renderer-service (the frontend calls it from the
 * browser, the backend does not proxy it).
 *
 * The regression these tests guard against: the running service answered with
 * a FIXED `Access-Control-Allow-Origin` instead of the origin of the request,
 * so every origin except that one was rejected by the browser with
 * "the value of 'Access-Control-Allow-Origin' does not match the supplied
 * origin" — and the configured `CORS_ORIGINS` list was ignored entirely.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from './app.js';

const ALLOWED_ORIGINS = ['http://localhost:3000', 'http://localhost:5173'];

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp({ allowedOrigins: ALLOWED_ORIGINS });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

/** Preflight for `POST /render/pdf` with the headers the frontend sends. */
function preflight(origin: string): Promise<Response> {
  return fetch(`${baseUrl}/render/pdf`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,authorization',
    },
  });
}

describe('renderer-service CORS', () => {
  it('allows the configured origin http://localhost:5173', async () => {
    const response = await preflight('http://localhost:5173');

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('allows the configured origin http://localhost:3000', async () => {
    const response = await preflight('http://localhost:3000');

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
  });

  it('answers the preflight with the methods and headers the export needs', async () => {
    const response = await preflight('http://localhost:5173');

    const methods = response.headers.get('access-control-allow-methods') ?? '';
    expect(methods).toContain('POST');
    const headers = (response.headers.get('access-control-allow-headers') ?? '').toLowerCase();
    expect(headers).toContain('content-type');
    expect(headers).toContain('authorization');
    expect(response.headers.get('access-control-allow-credentials')).toBe('true');
  });

  it('never answers with a wildcard or a duplicated origin header', async () => {
    for (const origin of ALLOWED_ORIGINS) {
      const response = await preflight(origin);
      const value = response.headers.get('access-control-allow-origin');
      // A duplicated header would arrive comma-joined.
      expect(value).toBe(origin);
      expect(value).not.toBe('*');
    }
  });

  it('does not grant a foreign origin', async () => {
    const response = await preflight('http://evil.example');

    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(response.headers.get('access-control-allow-origin')).not.toBe('*');
  });

  it('renders a PDF for a request that passed the preflight', async () => {
    const preflightResponse = await preflight('http://localhost:5173');
    expect(preflightResponse.status).toBe(204);

    const response = await fetch(`${baseUrl}/render/pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        html: '<!DOCTYPE html><html><body><h1>Урок</h1><p>2 + 2 = ____</p></body></html>',
        filename: 'cors-check',
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');

    const buffer = Buffer.from(await response.arrayBuffer());
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  }, 60_000);
});
