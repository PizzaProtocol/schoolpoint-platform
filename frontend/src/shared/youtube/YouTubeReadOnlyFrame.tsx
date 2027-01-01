import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { getEmbedUrl } from './parse';

/**
 * Shared YouTube read-only iframe path.
 *
 * Used by the lesson editor (`YouTubeBlockPreview`, `LessonDocumentRenderer`,
 * `YoutubeBlock`) and by the question constructor/student renderer through
 * `QuestionYouTubeReadOnly`. Keeps one source of truth for:
 *  - youtube-nocookie.com embed URL (`getEmbedUrl`, no autoplay);
 *  - `allow` policy without legacy duplicate `allowFullScreen`;
 *  - safe fallback when videoId is missing/invalid or the iframe errors.
 */

export type YoutubeAspectRatio = '16:9' | '9:16';

export interface YoutubeFrameData {
  url?: string;
  videoId?: string | null;
  title?: string | null;
  startTime?: number;
  controls?: boolean;
  allowFullscreen?: boolean;
  aspectRatio?: YoutubeAspectRatio;
  embeddable?: boolean;
}

export function buildYouTubeEmbedUrl(data: YoutubeFrameData): string {
  const videoId = typeof data.videoId === 'string' ? data.videoId.trim() : '';
  if (!videoId) return '';
  try {
    return getEmbedUrl(videoId, {
      startTime: data.startTime,
      controls: data.controls ?? true,
      allowFullscreen: data.allowFullscreen ?? true,
    });
  } catch {
    return '';
  }
}

/**
 * `allow`-политика iframe: без `autoplay`, с `fullscreen` только при
 * включённом `allowFullscreen`. Legacy `allowFullScreen` не выставляется —
 * иначе браузер предупреждает, что `allow` имеет приоритет.
 */
export function buildYouTubeIframeAllow(allowFullscreen: boolean): string {
  const features = [
    'accelerometer',
    'clipboard-write',
    'encrypted-media',
    'gyroscope',
    'picture-in-picture',
  ];
  if (allowFullscreen) features.push('fullscreen');
  return features.join('; ');
}

export interface YouTubeReadOnlyFrameProps {
  block: { data: YoutubeFrameData };
  /** Заполнить родительский контейнер (absolute inset 0). */
  fill?: boolean;
  /** data-testid для iframe (по умолчанию совместим с edit-плеером). */
  iframeTestId?: string;
  /** Дополнительные inline-стили root-контейнера. */
  style?: CSSProperties;
}

export function YouTubeReadOnlyFrame({
  block,
  fill = false,
  iframeTestId = 'youtube-iframe',
  style,
}: YouTubeReadOnlyFrameProps): ReactNode {
  const data = block.data;
  const embedUrl = buildYouTubeEmbedUrl(data);
  // Cross-origin iframe errors are not reliably observable in browsers, but
  // a synthetic/error event still degrades to the safe placeholder.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = failedUrl != null && failedUrl === embedUrl;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const allowFullscreen = data.allowFullscreen ?? true;

  useEffect(() => {
    const el = iframeRef.current;
    if (el == null || !embedUrl || failed) return;
    const onIframeError = (): void => setFailedUrl(embedUrl);
    el.addEventListener('error', onIframeError);
    return () => el.removeEventListener('error', onIframeError);
  }, [embedUrl, failed]);
  const title =
    typeof data.title === 'string' && data.title.trim().length > 0
      ? data.title
      : 'YouTube видео';

  if (!embedUrl || failed) {
    return (
      <Box
        data-testid="youtube-unavailable"
        data-readonly-fallback="true"
        className="nodrag nopan"
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        sx={{
          width: '100%',
          height: '100%',
          minHeight: 120,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 1,
          bgcolor: 'grey.900',
          color: 'grey.400',
          borderRadius: 1.5,
          textAlign: 'center',
        }}
        style={style}
      >
        <Typography variant="body2">Видео недоступно</Typography>
      </Box>
    );
  }

  const aspectRatio: YoutubeAspectRatio = data.aspectRatio === '9:16' ? '9:16' : '16:9';
  const fallbackAspect = aspectRatio === '9:16' ? '9 / 16' : '16 / 9';

  const rootStyle: CSSProperties = fill
    ? {
        position: 'absolute',
        inset: 0,
        ...style,
      }
    : {
        position: 'relative',
        width: aspectRatio === '9:16' ? 360 : '100%',
        maxWidth: '100%',
        aspectRatio: fallbackAspect,
        borderRadius: 8,
        overflow: 'hidden',
        backgroundColor: 'action.hover',
        ...style,
      };

  return (
    <Box
      data-testid="youtube-readonly-player"
      data-readonly-player="true"
      className="nodrag nopan"
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      style={rootStyle}
    >
      <iframe
        ref={iframeRef}
        className="nodrag nopan"
        data-testid={iframeTestId}
        title={title}
        src={embedUrl}
        allow={buildYouTubeIframeAllow(allowFullscreen)}
        onError={() => setFailedUrl(embedUrl)}
        referrerPolicy="strict-origin-when-cross-origin"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          border: 0,
          display: 'block',
        }}
      />
    </Box>
  );
}
