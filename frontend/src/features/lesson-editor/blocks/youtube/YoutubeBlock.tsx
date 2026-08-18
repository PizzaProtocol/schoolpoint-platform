import { useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Button, TextField, Alert, Typography } from '@mui/material';
import { SmartDisplay as YoutubeIcon } from '@mui/icons-material';
import type { YoutubeBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createYoutubeBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';

/**
 * YOUTUBE — normalized fields only (`url`, optional `videoId`/`startAt`),
 * never iframe/HTML. The server normalizes `videoId`; the client parses the
 * URL for preview purposes.
 */

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{5,20}$/;

interface ParsedYoutube {
  videoId: string;
  startAt?: number;
}

/** Parse watch/shorts/youtu.be/embed URLs (+ t= start param). */
export function parseYoutubeUrl(rawUrl: string): ParsedYoutube | null {
  const url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (!/(^|\.)youtube\.com$/i.test(parsed.hostname) && !/^youtu\.be$/i.test(parsed.hostname)) {
      return null;
    }
    let videoId: string | null = null;
    if (parsed.hostname === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
    } else {
      const path = parsed.pathname.replace(/^\//, '');
      if (path === 'watch') {
        videoId = parsed.searchParams.get('v');
      } else if (path.startsWith('shorts/') || path.startsWith('embed/')) {
        videoId = path.split('/')[1] ?? null;
      } else if (path.startsWith('v/')) {
        videoId = path.split('/')[1] ?? null;
      }
    }
    if (videoId == null || !YOUTUBE_ID_RE.test(videoId)) return null;

    let startAt = 0;
    const t = parsed.searchParams.get('t');
    if (t != null) {
      const seconds = Number.parseInt(t.replace(/[^0-9]/g, ''), 10);
      if (Number.isFinite(seconds)) startAt = Math.min(86_400, Math.max(0, seconds));
    } else if (parsed.hostname === 'youtu.be') {
      const startParam = parsed.searchParams.get('start');
      if (startParam != null) {
        const seconds = Number.parseInt(startParam, 10);
        if (Number.isFinite(seconds)) startAt = Math.min(86_400, Math.max(0, seconds));
      }
    }
    return { videoId, startAt };
  } catch {
    return null;
  }
}

function embedUrl(videoId: string, startAt: number): string {
  const base = `https://www.youtube-nocookie.com/embed/${videoId}`;
  return startAt > 0 ? `${base}?start=${startAt}` : base;
}

function YoutubeBlockEditor({ block, readOnly = false }: { block: YoutubeBlock; readOnly?: boolean }): ReactNode {
  const [urlDraft, setUrlDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const commitData = (data: YoutubeBlock['data']): void => {
    useEditorStore.getState().updateBlock(block.id, () => data);
  };
  const remove = (): void => {
    useEditorStore.getState().updateBlock(block.id, () => ({ url: '', videoId: undefined, startAt: undefined }));
    setUrlDraft('');
    setError(null);
  };

  const add = (): void => {
    const parsed = parseYoutubeUrl(urlDraft);
    if (parsed == null) {
      setError('Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)');
      return;
    }
    setError(null);
    commitData({ url: urlDraft.trim(), videoId: parsed.videoId, startAt: parsed.startAt });
    setUrlDraft('');
  };

  const hasVideo = block.data.url.trim().length > 0;

  if (readOnly && hasVideo) {
    return <YoutubePreview block={block} />;
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {hasVideo ? (
        <YoutubePreview block={block} />
      ) : (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            Вставьте ссылку на видео
          </Typography>
          {error != null && (
            <Alert severity="error" sx={{ py: 0.25, mb: 0.75 }}>
              {error}
            </Alert>
          )}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <TextField
              size="small"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') add();
              }}
              placeholder="https://www.youtube.com/watch?v=..."
              aria-label="YouTube URL"
              sx={{ flex: 1 }}
            />
            <Button size="small" variant="contained" onClick={add} disabled={urlDraft.trim().length === 0}>
              Добавить
            </Button>
          </Box>
        </Box>
      )}
      {!readOnly && hasVideo && (
        <Box>
          <Button size="small" onClick={remove} color="inherit">
            Удалить видео
          </Button>
        </Box>
      )}
    </Box>
  );
}

function YoutubePreview({ block }: { block: YoutubeBlock }): ReactNode {
  const entry = parseYoutubeUrl(block.data.url);
  const videoId = entry?.videoId ?? block.data.videoId;
  const startAt = Math.max(0, Math.floor(entry?.startAt ?? block.data.startAt ?? 0));

  if (videoId == null || !YOUTUBE_ID_RE.test(videoId)) {
    return (
      <Alert severity="info" sx={{ py: 0.5 }}>
        Видео не найдено по ссылке
      </Alert>
    );
  }

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16 / 9',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'action.hover',
      }}
    >
      <iframe
        title="YouTube видео"
        src={embedUrl(videoId, startAt)}
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
      />
    </Box>
  );
}

function YoutubeBlockRenderer({ block }: { block: YoutubeBlock }): ReactNode {
  if (block.data.url.trim().length === 0 && block.data.videoId == null) return null;
  return <YoutubePreview block={block} />;
}

export const youtubeBlockDefinition: BlockDefinition<YoutubeBlock> = {
  type: 'YOUTUBE',
  label: 'YouTube',
  description: 'Встроенное видео',
  icon: <YoutubeIcon fontSize="small" />,
  createDefault: () => createYoutubeBlock(),
  render: (block) => <YoutubeBlockRenderer block={block} />,
  editor: (props) => <YoutubeBlockEditor {...props} block={props.block} />,
};