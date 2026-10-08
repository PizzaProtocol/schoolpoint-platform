import type { ReactNode } from 'react';
import { Box, Typography, Paper, Stack } from '@mui/material';
import { Image as ImageIcon } from '@mui/icons-material';
import { useEditorBlocks } from '../model/editorStore';
import type { LessonBlock, InlineNode } from '../model/types';
import { renderBlock } from '../registry/blockRegistry';
import { InlineNodesView, ParagraphNodesView } from './InlineNodesView';
import { useAssetObjectUrl } from '../hooks/useLessonAsset';
import { CALLOUT_DEFINITIONS } from '../model/calloutRegistry';
import { DividerLine } from '../blocks/divider/DividerBlock';
import { QuestionReferenceCard } from '../blocks/question-reference/QuestionReferenceBlock';
import { SchoolPointAudioPlayer } from '../../../shared/audio';
import katex from 'katex';
import type { KatexOptions } from 'katex';

const KATEX_OPTIONS: KatexOptions = { throwOnError: false, displayMode: true };

function MathView({ latex }: { latex: string }): ReactNode {
  const html = katex.renderToString(latex, KATEX_OPTIONS);
  return (
    <Box
      sx={{ my: 1, overflowX: 'auto' }}
      dangerouslySetInnerHTML={{ __html: html }}
      aria-label={`Формула: ${latex}`}
    />
  );
}

function YoutubeView({ url }: { url: string }): ReactNode {
  let embedUrl: string | null = null;
  try {
    const parsed = new URL(url);
    const id = parsed.searchParams.get('v');
    if (parsed.hostname === 'www.youtube.com' && id != null && id.length > 0) {
      embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
    } else if (parsed.hostname === 'youtu.be' && parsed.pathname.length > 1) {
      embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(parsed.pathname.slice(1))}`;
    }
  } catch {
    embedUrl = null;
  }
  return (
    <Box sx={{ my: 1 }}>
      {embedUrl != null ? (
        <Box
          component="iframe"
          src={embedUrl}
          title="Видео урока"
          loading="lazy"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          sx={{ width: '100%', aspectRatio: '16/9', borderRadius: 1.5, border: 'none' }}
        />
      ) : (
        <Typography variant="body2" color="text.secondary">
          Ссылка на видео недоступна для встраивания
        </Typography>
      )}
    </Box>
  );
}

function ImageView({
  assetId,
  alt,
  caption,
  width,
}: {
  assetId: string;
  alt: string;
  caption?: string;
  width?: number;
}): ReactNode {
  const url = useAssetObjectUrl(assetId) ?? undefined;
  return (
    <Box sx={{ my: 1 }}>
      {url != null ? (
        <Box
          component="img"
          src={url}
          alt={alt}
          loading="lazy"
          sx={{
            borderRadius: 1.5,
            display: 'block',
            ...(width != null ? { width, maxWidth: '100%', height: 'auto' } : { maxWidth: '100%' }),
          }}
        />
      ) : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.disabled' }}>
          <ImageIcon fontSize="small" />
          <Typography variant="caption">{alt !== '' ? alt : 'Изображение ещё загружается…'}</Typography>
        </Box>
      )}
      {caption != null && caption.length > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {caption}
        </Typography>
      )}
    </Box>
  );
}

function FileView({ title }: { title?: string }): ReactNode {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, my: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        {title}
      </Typography>
    </Paper>
  );
}

const HEADING_TYPE_LEVELS: Record<number, 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'> = {
  1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6',
};

function HeadingView({ level, nodes }: { level: number; nodes: readonly InlineNode[] }): ReactNode {
  const clamped = Math.min(6, Math.max(1, level));
  return (
    <Typography variant={HEADING_TYPE_LEVELS[clamped]} sx={{ mt: 1, mb: 0.5 }}>
      <InlineNodesView nodes={nodes} />
    </Typography>
  );
}

/**
 * Read-only renderer for a single block — independent from the editor
 * components (used by the preview dialog and the lesson page).
 */
export function BlockRenderer({ block }: { block: LessonBlock }): ReactNode {
  switch (block.type) {
    case 'TEXT':
    case 'QUOTE':
      return <ParagraphNodesView children={block.data.children} />;
    case 'CALLOUT': {
      const def = CALLOUT_DEFINITIONS[block.data.variant];
      return (
        <Box
          sx={{
            display: 'flex',
            gap: 1.5,
            p: 1.75,
            borderRadius: 2,
            bgcolor: 'action.hover',
            border: '1px solid',
            borderColor: 'divider',
            '& p': { m: 0 },
            '& p + p': { mt: 0.75 },
          }}
        >
          <Box
            component="img"
            src={def.asset}
            alt=""
            aria-hidden="true"
            sx={{ width: 24, height: 24, flexShrink: 0, mt: 0.125 }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <ParagraphNodesView children={block.data.children} />
          </Box>
        </Box>
      );
    }
    case 'HEADING':
      return <HeadingView level={block.data.level} nodes={block.data.children} />;
    case 'DIVIDER':
      return (
        <Box sx={{ width: '100%', px: 1, py: 2 }}>
          <DividerLine />
        </Box>
      );
    case 'MATH':
      return <MathView latex={block.data.latex} />;
    case 'YOUTUBE':
      return <YoutubeView url={block.data.url} />;
    case 'IMAGE':
      return (
        <ImageView assetId={block.data.assetId} alt={block.data.alt ?? ''} caption={block.data.caption} width={block.data.width} />
      );
    case 'FILE':
      return <FileView title={block.data.title} />;
    case 'AUDIO':
      // Defensive: an asset-less shell is omitted from the save payload, but the
      // renderer reads the in-memory store and must never start a stream with an
      // empty asset UUID. Same guard as `AudioBlockRenderer`.
      if (!block.data.assetId) return null;
      return (
        <Box sx={{ my: 1 }}>
          <SchoolPointAudioPlayer assetUuid={block.data.assetId} title={block.data.title} />
        </Box>
      );
    case 'QUESTION_REFERENCE':
      return <QuestionReferenceCard block={block} />;
    case 'PDF':
      // Phase 2: no canvas renderer yet — the registry placeholder keeps the
      // block visible (instead of silently dropping it) in preview surfaces.
      return <>{renderBlock(block)}</>;
    default:
      return null;
  }
}

/** Renders the whole document — the preview surface. */
export function LessonDocumentRenderer(): ReactNode {
  const blocks = useEditorBlocks();
  return (
    <Stack spacing={0.5}>
      {blocks.map((block) => (
        <Box key={block.id} sx={{ minWidth: 0 }}>
          <BlockRenderer block={block} />
        </Box>
      ))}
    </Stack>
  );
}