import type { CSSProperties, ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { getThumbnailUrl } from './parse';
import {
  YouTubeReadOnlyFrame,
  type YoutubeFrameData,
} from './YouTubeReadOnlyFrame';

export interface QuestionYouTubeReadOnlyProps {
  data: YoutubeFrameData;
  style?: CSSProperties;
}

function safeYoutubeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!/(^|\.)youtube(-nocookie)?\.com$/i.test(parsed.hostname) && parsed.hostname.toLowerCase() !== 'youtu.be') {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function questionYouTubeThumbnailUrl(videoId: string | null | undefined): string | null {
  if (typeof videoId !== 'string' || videoId.trim().length === 0) return null;
  try {
    return getThumbnailUrl(videoId.trim()).url;
  } catch {
    return null;
  }
}

/**
 * Read-only YouTube block renderer for question surfaces (student page,
 * question-reference card, composer preview). Reuses the shared
 * `YouTubeReadOnlyFrame` and preserves the linear question layout: no canvas
 * position, resize handles or z-index promotion.
 */
export function QuestionYouTubeReadOnly({
  data,
  style,
}: QuestionYouTubeReadOnlyProps): ReactNode {
  const aspectRatio: '16:9' | '9:16' = data.aspectRatio === '9:16' ? '9:16' : '16:9';
  const maxWidth = aspectRatio === '9:16' ? 360 : 720;
  const unavailable = data.embeddable === false || !data.videoId;
  const title =
    typeof data.title === 'string' && data.title.trim().length > 0
      ? data.title
      : 'YouTube видео';

  if (unavailable) {
    const thumbnail = questionYouTubeThumbnailUrl(data.videoId);
    const link = safeYoutubeUrl(data.url);
    return (
      <Box
        data-testid="youtube-unavailable"
        data-question-youtube-unavailable="true"
        data-aspect-ratio={aspectRatio}
        sx={{
          width: '100%',
          maxWidth,
          aspectRatio: aspectRatio === '9:16' ? '9 / 16' : '16 / 9',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 0.75,
          p: 1.5,
          borderRadius: 2,
          overflow: 'hidden',
          bgcolor: 'grey.900',
          color: 'grey.300',
          textAlign: 'center',
        }}
        style={{
          width: '100%',
          maxWidth,
          aspectRatio: aspectRatio === '9:16' ? '9 / 16' : '16 / 9',
          ...style,
        }}
      >
        {thumbnail && (
          <Box
            component="img"
            data-testid="question-youtube-thumbnail"
            src={thumbnail}
            alt={title}
            sx={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.25,
            }}
          />
        )}
        <Typography variant="body2" sx={{ position: 'relative', fontWeight: 600 }}>
          Видео недоступно
        </Typography>
        <Typography
          variant="caption"
          sx={{ position: 'relative', maxWidth: 420, wordBreak: 'break-word' }}
        >
          {title}
        </Typography>
        {link && (
          <Typography variant="caption" sx={{ position: 'relative' }}>
            <a href={link} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
              Открыть на YouTube
            </a>
          </Typography>
        )}
      </Box>
    );
  }

  return (
    <Box
      data-testid="question-youtube-frame"
      data-aspect-ratio={aspectRatio}
      sx={{
        position: 'relative',
        width: '100%',
        maxWidth,
        aspectRatio: aspectRatio === '9:16' ? '9 / 16' : '16 / 9',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'action.hover',
      }}
      style={{
        position: 'relative',
        width: '100%',
        maxWidth,
        aspectRatio: aspectRatio === '9:16' ? '9 / 16' : '16 / 9',
        ...style,
      }}
    >
      <YouTubeReadOnlyFrame block={{ data }} fill />
    </Box>
  );
}
