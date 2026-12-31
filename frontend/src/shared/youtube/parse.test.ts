import { describe, expect, it } from 'vitest';
import {
  getEmbedUrl,
  getThumbnailUrl,
  isYoutubeHost,
  parseYouTubeUrl,
  type ParsedYouTubeUrl,
  type ThumbnailQuality,
} from './parse';

function expectParsed(
  url: string,
  expected: Omit<ParsedYouTubeUrl, 'startTime'> & { startTime?: number },
): void {
  const actual = parseYouTubeUrl(url);
  expect(actual).not.toBeNull();
  expect(actual!.videoId).toBe(expected.videoId);
  expect(actual!.isShorts).toBe(expected.isShorts);
  if (expected.startTime === undefined) {
    expect(actual!.startTime).toBeUndefined();
  } else {
    expect(actual!.startTime).toBe(expected.startTime);
  }
}

describe('isYoutubeHost', () => {
  it.each([
    'youtube.com',
    'm.youtube.com',
    'www.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
    'youtu.be',
  ])('accepts %s', (host) => {
    expect(isYoutubeHost(host)).toBe(true);
  });

  it.each([
    'youtube.com.evil.com',
    'evil-youtube.com',
    'notyoutube.com',
    'vimeo.com',
    'example.com',
  ])('rejects %s', (host) => {
    expect(isYoutubeHost(host)).toBe(false);
  });
});

describe('parseYouTubeUrl', () => {
  describe('valid links', () => {
    it('watch?v=', () => {
      expectParsed('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('watch/?v= with trailing slash', () => {
      expectParsed('https://www.youtube.com/watch/?v=dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('watch with m.youtube.com host', () => {
      expectParsed('https://m.youtube.com/watch?v=dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('youtu.be/<id>', () => {
      expectParsed('https://youtu.be/dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('youtu.be/<id>/ with trailing slash', () => {
      expectParsed('https://youtu.be/dQw4w9WgXcQ/', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('shorts/<id> → isShorts: true', () => {
      expectParsed('https://www.youtube.com/shorts/dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: true,
      });
    });

    it('youtube-nocookie.com/shorts/<id> → isShorts: true', () => {
      expectParsed(
        'https://www.youtube-nocookie.com/shorts/dQw4w9WgXcQ',
        {
          videoId: 'dQw4w9WgXcQ',
          isShorts: true,
        },
      );
    });

    it('embed/<id>', () => {
      expectParsed('https://www.youtube.com/embed/dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('youtube-nocookie.com watch', () => {
      expectParsed(
        'https://www.youtube-nocookie.com/watch?v=dQw4w9WgXcQ',
        {
          videoId: 'dQw4w9WgXcQ',
          isShorts: false,
        },
      );
    });

    it('11-char id with hyphen and underscore', () => {
      expectParsed('https://youtu.be/AbCdEfGhIjK', {
        videoId: 'AbCdEfGhIjK',
        isShorts: false,
      });
    });
  });

  describe('timecodes (t / start, query or fragment)', () => {
    it('plain seconds t=120', () => {
      expectParsed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=120', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 120,
      });
    });

    it('t=120s', () => {
      expectParsed('https://youtu.be/dQw4w9WgXcQ?t=120s', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 120,
      });
    });

    it('t=2m10s → 130', () => {
      expectParsed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=2m10s', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 130,
      });
    });

    it('t=1h2m3s → 3723', () => {
      expectParsed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 3723,
      });
    });

    it('start=42 fallback when t absent', () => {
      expectParsed('https://youtu.be/dQw4w9WgXcQ?start=42', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 42,
      });
    });

    it('embed with start=30', () => {
      expectParsed('https://www.youtube.com/embed/dQw4w9WgXcQ?start=30', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 30,
      });
    });

    it('shorts with t=5', () => {
      expectParsed(
        'https://www.youtube.com/shorts/dQw4w9WgXcQ?t=5',
        {
          videoId: 'dQw4w9WgXcQ',
          isShorts: true,
          startTime: 5,
        },
      );
    });

    it('no time parameter → startTime omitted', () => {
      expectParsed('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
      });
    });

    it('fragment #t=60', () => {
      expectParsed('https://www.youtube.com/watch?v=dQw4w9WgXcQ#t=60', {
        videoId: 'dQw4w9WgXcQ',
        isShorts: false,
        startTime: 60,
      });
    });

    it('query t=10 takes precedence over fragment #t=60', () => {
      expectParsed(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10#t=60',
        {
          videoId: 'dQw4w9WgXcQ',
          isShorts: false,
          startTime: 10,
        },
      );
    });
  });

  describe('negative cases', () => {
    it.each([
      '',
      '   ',
      'not a url',
      'ftp://youtube.com/watch?v=dQw4w9WgXcQ',
      'javascript:alert(1)',
      'https://vimeo.com/123456789',
      'https://example.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
      'https://evil-youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/watch?v=toolongvideoid',
      'https://www.youtube.com/watch?v=bad id!',
      'https://www.youtube.com/watch?v=',
      'https://www.youtube.com/shorts/',
      'https://www.youtube.com/embed/',
      'https://www.youtube.com/watch//?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch/foo?v=dQw4w9WgXcQ',
      'https://www.youtube.com//watch?v=dQw4w9WgXcQ',
      'https://youtu.be//dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ/foo',
      'https://www.youtube.com/shorts//dQw4w9WgXcQ',
      'https://www.youtube.com/embed//dQw4w9WgXcQ',
    ])('rejects %s', (url) => {
      expect(parseYouTubeUrl(url)).toBeNull();
    });
  });
});

describe('getThumbnailUrl', () => {
  const videoId = 'dQw4w9WgXcQ';
  const base = `https://i.ytimg.com/vi/${videoId}`;

  it('default priority is maxresdefault', () => {
    const result = getThumbnailUrl(videoId);
    expect(result.url).toBe(`${base}/maxresdefault.jpg`);
    expect(result.fallbacks).toEqual([
      `${base}/sddefault.jpg`,
      `${base}/hqdefault.jpg`,
    ]);
    expect(result.urls).toEqual([
      `${base}/maxresdefault.jpg`,
      `${base}/sddefault.jpg`,
      `${base}/hqdefault.jpg`,
    ]);
  });

  it('requested quality becomes the priority', () => {
    const result = getThumbnailUrl(videoId, 'hqdefault');
    expect(result.url).toBe(`${base}/hqdefault.jpg`);
    expect(result.fallbacks).toEqual([
      `${base}/maxresdefault.jpg`,
      `${base}/sddefault.jpg`,
    ]);
  });

  it('invalid videoId throws', () => {
    expect(() => getThumbnailUrl('short')).toThrow('Invalid videoId');
  });

  it('unknown quality throws', () => {
    expect(() =>
      getThumbnailUrl(videoId, 'default' as ThumbnailQuality),
    ).toThrow('Unknown thumbnail quality');
  });
});

describe('getEmbedUrl', () => {
  const videoId = 'dQw4w9WgXcQ';
  const base = `https://www.youtube-nocookie.com/embed/${videoId}`;

  it('uses youtube-nocookie.com domain', () => {
    expect(getEmbedUrl(videoId).startsWith(base)).toBe(true);
  });

  it('always emits rel=0 and modestbranding=1', () => {
    const url = getEmbedUrl(videoId);
    expect(url).toContain('rel=0');
    expect(url).toContain('modestbranding=1');
  });

  it('no options → rel, modestbranding, controls=1, fs=1', () => {
    expect(getEmbedUrl(videoId)).toBe(
      `${base}?rel=0&modestbranding=1&controls=1&fs=1`,
    );
  });

  it('startTime > 0 adds start', () => {
    expect(getEmbedUrl(videoId, { startTime: 75 })).toBe(
      `${base}?rel=0&modestbranding=1&start=75&controls=1&fs=1`,
    );
  });

  it('startTime 0 or negative → no start=', () => {
    expect(getEmbedUrl(videoId, { startTime: 0 })).not.toContain('start=');
    expect(getEmbedUrl(videoId, { startTime: -5 })).not.toContain('start=');
  });

  it('startTime NaN → no start=', () => {
    expect(getEmbedUrl(videoId, { startTime: NaN })).not.toContain('start=');
  });

  it('startTime Infinity → no start=', () => {
    expect(getEmbedUrl(videoId, { startTime: Infinity })).not.toContain(
      'start=',
    );
  });

  it('controls=false → controls=0', () => {
    expect(getEmbedUrl(videoId, { controls: false })).toContain(
      'controls=0',
    );
  });

  it('allowFullscreen=false → fs=0', () => {
    expect(getEmbedUrl(videoId, { allowFullscreen: false })).toContain(
      'fs=0',
    );
  });

  it('all options combined', () => {
    expect(
      getEmbedUrl(videoId, {
        startTime: 15,
        controls: false,
        allowFullscreen: false,
      }),
    ).toBe(`${base}?rel=0&modestbranding=1&start=15&controls=0&fs=0`);
  });

  it('invalid videoId throws', () => {
    expect(() => getEmbedUrl('short')).toThrow('Invalid videoId');
  });
});
