import { describe, expect, it } from 'vitest';
import {
  buildYoutubeEmbedUrl,
  detectYoutubeAspectRatio,
  parseYoutubeUrl,
  youtubeDimensions,
} from './youtubeUrl';

describe('detectYoutubeAspectRatio', () => {
  it('maps Shorts to 9:16', () => {
    expect(
      detectYoutubeAspectRatio('https://www.youtube.com/shorts/dQw4w9WgXcQ'),
    ).toBe('9:16');
  });

  it('returns 16:9 for double-slash shorts path', () => {
    expect(
      detectYoutubeAspectRatio('https://www.youtube.com/shorts//dQw4w9WgXcQ'),
    ).toBe('16:9');
  });

  it('maps youtube-nocookie.com shorts to 9:16', () => {
    expect(
      detectYoutubeAspectRatio(
        'https://www.youtube-nocookie.com/shorts/dQw4w9WgXcQ',
      ),
    ).toBe('9:16');
  });

  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
  ])('keeps the default 16:9 for %s', (url) => {
    expect(detectYoutubeAspectRatio(url)).toBe('16:9');
  });
});

describe('parseYoutubeUrl', () => {
  it('extracts videoId, startTime and aspectRatio from watch', () => {
    expect(
      parseYoutubeUrl(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s',
      ),
    ).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startTime: 90,
      aspectRatio: '16:9',
      isShorts: false,
    });
  });

  it('parses watch/?v= with trailing slash', () => {
    expect(parseYoutubeUrl('https://www.youtube.com/watch/?v=dQw4w9WgXcQ')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9',
      isShorts: false,
    });
  });

  it('extracts startTime for Shorts and computes 9:16', () => {
    expect(
      parseYoutubeUrl(
        'https://www.youtube.com/shorts/dQw4w9WgXcQ?t=42',
      ),
    ).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startTime: 42,
      aspectRatio: '9:16',
      isShorts: true,
    });
  });

  it('extracts startTime from shorts with t=5', () => {
    expect(parseYoutubeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ?t=5')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startTime: 5,
      aspectRatio: '9:16',
      isShorts: true,
    });
  });

  it('uses start as a fallback when t is absent/invalid', () => {
    expect(
      parseYoutubeUrl(
        'https://youtu.be/dQw4w9WgXcQ?t=bad&start=42',
      ),
    ).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startTime: 42,
      aspectRatio: '16:9',
      isShorts: false,
    });
  });

  it('extracts startTime from embed with start=30', () => {
    expect(parseYoutubeUrl('https://www.youtube.com/embed/dQw4w9WgXcQ?start=30')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      startTime: 30,
      aspectRatio: '16:9',
      isShorts: false,
    });
  });

  it('rejects non-YouTube and malformed URLs', () => {
    expect(parseYoutubeUrl('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseYoutubeUrl('not a url')).toBeNull();
    expect(parseYoutubeUrl('https://youtu.be/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(
      parseYoutubeUrl('https://www.youtube.com/watch//?v=dQw4w9WgXcQ'),
    ).toBeNull();
    expect(
      parseYoutubeUrl('https://www.youtube.com/watch/foo?v=dQw4w9WgXcQ'),
    ).toBeNull();
    expect(
      parseYoutubeUrl('https://www.youtube.com//watch?v=dQw4w9WgXcQ'),
    ).toBeNull();
  });
});

describe('buildYoutubeEmbedUrl', () => {
  it('maps startTime (seconds) to the start query parameter', () => {
    expect(buildYoutubeEmbedUrl('dQw4w9WgXcQ', { startTime: 75.9 })).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=75',
    );
  });

  it('keeps controls/fullscreen by default and maps false to controls=0/fs=0', () => {
    expect(buildYoutubeEmbedUrl('dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
    expect(
      buildYoutubeEmbedUrl('dQw4w9WgXcQ', { startTime: 15, controls: false }),
    ).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=15&controls=0',
    );
    expect(
      buildYoutubeEmbedUrl('dQw4w9WgXcQ', {
        startTime: 15,
        controls: false,
        allowFullscreen: false,
      }),
    ).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=15&controls=0&fs=0',
    );
  });
});

describe('youtubeDimensions', () => {
  it('saves a footprint matching the detected orientation', () => {
    expect(youtubeDimensions('16:9')).toEqual({ width: 640, height: 360 });
    expect(youtubeDimensions('9:16')).toEqual({ width: 360, height: 640 });
  });
});
