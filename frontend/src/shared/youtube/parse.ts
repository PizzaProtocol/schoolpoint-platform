/**
 * YT-2 — общие утилиты парсинга YouTube-ссылок и генерации URL обложек/плеера.
 *
 * Единственный источник истины для работы с YouTube-ссылками на фронтенде.
 * Не зависит от других модулей проекта.
 */

/** Набор хостов, которые считаются валидными YouTube-доменами (точное совпадение). */
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'www.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/** Стандартный 11-символьный YouTube videoId. */
export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Проверяет, является ли hostname хостом YouTube (точное совпадение). */
export function isYoutubeHost(hostname: string): boolean {
  return YOUTUBE_HOSTS.has(hostname.toLowerCase());
}

/**
 * Нормализует pathname URL в сегменты пути.
 *
 * Удаляет ведущие и завершающие слэши, затем разделяет на '/' без удаления
 * пустых внутренних сегментов (так `shorts//<id>` даёт ['shorts', '', '<id>']).
 *
 * @param pathname URL pathname.
 */
export function getPathSegments(pathname: string): string[] {
  return pathname.replace(/^\/+/, '').replace(/\/+$/, '').split('/');
}

/**
 * Парсит временной параметр YouTube (`t` или `start`) из query или фрагмента.
 *
 * Поддерживаемые формы: `120`, `120s`, `2m10s`, `1h2m3s`, `1h`, `2m`.
 * Невалидные/отрицательные значения → `null` (никакого мусорного startTime).
 */
function parseTimeParam(raw: string | null): number | null {
  if (raw == null || raw.trim().length === 0) return null;
  const value = raw.trim();

  // Число (сек), опционально с суффиксом s.
  const plain = /^(\d+)s?$/.exec(value);
  if (plain) {
    const seconds = Number(plain[1]);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
  }

  // h/m/s композиция, например 2m10s, 1h2m3s, 1h, 2m.
  const hms = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (hms && (hms[1] != null || hms[2] != null || hms[3] != null)) {
    const hours = Number(hms[1] ?? 0);
    const minutes = Number(hms[2] ?? 0);
    const seconds = Number(hms[3] ?? 0);
    const total = hours * 3600 + minutes * 60 + seconds;
    return total >= 0 ? total : null;
  }

  return null;
}

/**
 * Извлекает startTime из query и/или фрагмента URL.
 * Приоритет: query t → query start → фрагмент #t= → фрагмент #start=.
 */
function extractStartTime(parsed: URL): number | null {
  const fromQuery =
    parseTimeParam(parsed.searchParams.get('t')) ??
    parseTimeParam(parsed.searchParams.get('start'));
  if (fromQuery != null) return fromQuery;

  const hash = parsed.hash.replace(/^#/, '');
  if (hash.length > 0) {
    const hashParams = new URLSearchParams(hash);
    return (
      parseTimeParam(hashParams.get('t')) ??
      parseTimeParam(hashParams.get('start'))
    );
  }
  return null;
}

/**
 * Результат парсинга YouTube-ссылки.
 */
export interface ParsedYouTubeUrl {
  videoId: string;
  /** Seconds from the beginning of the video (omitted when not present). */
  startTime?: number;
  isShorts: boolean;
}

/**
 * Парсит YouTube-ссылку (watch / youtu.be / shorts / embed) и возвращает
 * videoId, опциональный startTime и признак Shorts.
 *
 * Возвращает `null` для не-YouTube доменов, подделок (youtube.com.evil.com и т.п.),
 * пустых/некорректных URL и битых videoId (не 11 символов). URL с двойным
 * слэшем в `pathname` (`watch//`, `//watch`, `youtu.be//<id>`) отклоняются
 * целиком.
 */
export function parseYouTubeUrl(url: string): ParsedYouTubeUrl | null {
  const input = url.trim();
  if (input.length === 0) return null;

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase();
  if (!isYoutubeHost(host)) return null;

  // Пустые сегменты пути (`watch//`, `youtu.be//<id>`) невалидны.
  if (parsed.pathname.includes('//')) return null;

  const segments = getPathSegments(parsed.pathname);

  let videoId: string | null = null;
  let isShorts = false;

  if (host === 'youtu.be') {
    videoId = segments.length === 1 ? segments[0] ?? null : null;
  } else if (segments[0] === 'watch' && segments.length === 1) {
    videoId = parsed.searchParams.get('v') ?? null;
  } else if (segments[0] === 'shorts' && segments[1]?.length > 0) {
    videoId = segments[1];
    isShorts = true;
  } else if (segments[0] === 'embed' && segments[1]?.length > 0) {
    videoId = segments[1];
  }

  if (videoId == null || !VIDEO_ID_RE.test(videoId)) return null;

  const startTime = extractStartTime(parsed);
  const result: ParsedYouTubeUrl = { videoId, isShorts };
  if (startTime != null && startTime >= 0) {
    result.startTime = startTime;
  }
  return result;
}

/** Качество обложки YouTube. */
export type ThumbnailQuality = 'maxresdefault' | 'sddefault' | 'hqdefault';

/**
 * Результат сборки цепочки фолбэков обложек YouTube.
 *
 * `url` — приоритетный адрес (запрошенное качество, иначе `maxresdefault`).
 * `fallbacks` — запасные URL в порядке приоритета фолбэка (без приоритетного).
 * `urls` — вся цепочка от приоритетного к последнему запасному.
 */
export interface ThumbnailResult {
  /** Приоритетный URL (запрошенное качество, иначе maxresdefault). */
  url: string;
  /** Запасные URL в порядке приоритета фолбэка (без приоритетного). */
  fallbacks: string[];
  /** Все URL целиком (приоритетный + запасные). */
  urls: string[];
}

/**
 * Строит цепочку фолбэков обложек YouTube: maxresdefault → sddefault → hqdefault.
 *
 * Переданное качество становится приоритетным URL; остальные идут в `fallbacks`.
 * `urls` — вся цепочка от приоритетного.
 *
 * @param videoId 11-символьный YouTube videoId.
 * @param quality Запрошенное качество (по умолчанию `maxresdefault`).
 * @throws {Error} Если `videoId` невалиден или `quality` не входит в цепочку фолбэков.
 */

export function getThumbnailUrl(
  videoId: string,
  quality: ThumbnailQuality = 'maxresdefault',
): ThumbnailResult {
  if (!VIDEO_ID_RE.test(videoId)) {
    throw new Error('Invalid videoId');
  }

  const base = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}`;
  const chain: ThumbnailQuality[] = [
    'maxresdefault',
    'sddefault',
    'hqdefault',
  ];

  if (!chain.includes(quality)) {
    throw new Error(`Unknown thumbnail quality: ${quality}`);
  }

  const urls = chain.map((q) => `${base}/${q}.jpg`);
  const priority = urls[chain.indexOf(quality)];
  const fallbacks = urls.filter((u) => u !== priority);

  return { url: priority, fallbacks, urls };
}

/** Опции для встраиваемого YouTube-плеера. */
export interface YoutubeEmbedOptions {
  /** Seconds from the beginning of the video. */
  startTime?: number;
  /** YouTube iframe controls; omitted/true keeps the default player UI. */
  controls?: boolean;
  /** Fullscreen button; omitted/true keeps YouTube's default. */
  allowFullscreen?: boolean;
}

/**
 * Build the lesson player URL on the privacy-enhanced `youtube-nocookie.com`
 * domain.
 *
 * Always emits `rel=0` and `modestbranding=1`. `start` is added when a
 * non-negative `startTime` > 0 is provided. `controls` maps to `0` when
 * `controls === false` (otherwise `1`), `fs` maps to `0` when
 * `allowFullscreen === false` (otherwise `1`).
 *
 * @throws {Error} Если `videoId` невалиден.
 */
export function getEmbedUrl(
  videoId: string,
  options: YoutubeEmbedOptions = {},
): string {
  if (!VIDEO_ID_RE.test(videoId)) {
    throw new Error('Invalid videoId');
  }

  const base = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`;
  const params = new URLSearchParams();
  params.set('rel', '0');
  params.set('modestbranding', '1');

  const start = options.startTime;
  if (start != null && Number.isFinite(start) && start > 0) {
    params.set('start', String(Math.floor(start)));
  }

  params.set('controls', options.controls === false ? '0' : '1');
  params.set('fs', options.allowFullscreen === false ? '0' : '1');

  return `${base}?${params.toString()}`;
}
