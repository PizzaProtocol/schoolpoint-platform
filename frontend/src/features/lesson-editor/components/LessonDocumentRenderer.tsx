import type { ReactNode } from 'react';
import { Box, Button, Typography, Paper, Stack } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  Image as ImageIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
} from '@mui/icons-material';
import { useEditorBlocks } from '../model/editorStore';
import type { LessonBlock, InlineNode } from '../model/types';
import { renderBlock } from '../registry/blockRegistry';
import { InlineNodesView, ParagraphNodesView } from './InlineNodesView';
import { HideableTextBlock } from './HideableTextBlock';
import { RetellBlockToggle } from './RetellBlockToggle';
import { isRetellHideableBlock, retellHideableBlockIds } from '../model/retellMode';
import { getTextBlockHideMode } from '../model/textHide';
import {
  useRetellCanControl,
  useRetellHiddenBlockIds,
  useRetellModeActive,
  useRetellModeStore,
} from '../model/retellModeStore';
import { useAssetObjectUrl } from '../hooks/useLessonAsset';
import { CALLOUT_DEFINITIONS } from '../model/calloutRegistry';
import { DividerBlockRenderer } from '../blocks/divider/DividerBlock';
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

function DividerBlockView(): ReactNode {
  const theme = useTheme();
  return <DividerBlockRenderer accentColor={theme.palette.primary.main} />;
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
export function BlockRenderer({
  block,
  retellActive = false,
}: {
  block: LessonBlock;
  /** Retell presentation mode: hide controls are owned by the retell session. */
  retellActive?: boolean;
}): ReactNode {
  switch (block.type) {
    case 'TEXT':
      // In retell mode hiding is driven solely by the transient retell store
      // (opaque placeholder / teacher-only toggle); the local preview hide
      // controls are bypassed so a student has no reveal path.
      if (retellActive) {
        return <ParagraphNodesView children={block.data.children} />;
      }
      return (
        <HideableTextBlock
          hideMode={block.data.hideMode}
          hiddenByDefault={block.data.hiddenByDefault}
        >
          <ParagraphNodesView children={block.data.children} />
        </HideableTextBlock>
      );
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
      return <DividerBlockView />;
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

/** Renders the whole document — the preview / lesson presentation surface. */
export function LessonDocumentRenderer(): ReactNode {
  const blocks = useEditorBlocks();
  const retellActive = useRetellModeActive();
  const canControlRetell = useRetellCanControl();
  const hiddenIds = useRetellHiddenBlockIds();
  const hideableIds = retellActive ? retellHideableBlockIds(blocks) : [];
  const allHidden = hideableIds.length > 0 && hideableIds.every((id) => hiddenIds.has(id));

  return (
    <Box className="lesson-document-renderer scrollbar-styled" sx={{ minWidth: 0, overflowY: 'auto', maxHeight: '100%' }}>
      {retellActive && canControlRetell && (
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          alignItems="center"
          flexWrap="wrap"
          data-testid="retell-controls"
          sx={{
            mb: 1.5,
            pb: 1.25,
            borderBottom: '1px solid',
            borderColor: 'divider',
            '@media print': { display: 'none !important' },
          }}
        >
          <Button
            size="small"
            variant="outlined"
            startIcon={<VisibilityOffIcon />}
            data-testid="retell-hide-all"
            disabled={allHidden}
            onClick={() => {
              useRetellModeStore.getState().hideAll(retellHideableBlockIds(blocks));
            }}
            sx={{ textTransform: 'none' }}
          >
            Скрыть все тексты
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<VisibilityIcon />}
            data-testid="retell-show-all"
            disabled={hiddenIds.size === 0}
            onClick={() => {
              useRetellModeStore.getState().showAll();
            }}
            sx={{ textTransform: 'none' }}
          >
            Показать все тексты
          </Button>
        </Stack>
      )}
      <Stack spacing={0.5}>
        {blocks.map((block) => {
          const hideable = isRetellHideableBlock(block);
          const hidden = retellActive && hideable && hiddenIds.has(block.id);
          return (
            <Box
              key={block.id}
              data-retell-block-id={retellActive && hideable ? block.id : undefined}
              data-retell-hidden={retellActive && hideable ? (hidden ? 'true' : 'false') : undefined}
              data-retell-hidden-mode={
                retellActive && hideable && hidden
                  ? block.type === 'TEXT' && getTextBlockHideMode(block.data) === 'collapse'
                    ? 'collapse'
                    : 'blur'
                  : undefined
              }
              sx={{
                minWidth: 0,
                position: retellActive && hideable ? 'relative' : undefined,
              }}
            >
              {hidden ? (
                block.type === 'TEXT' && getTextBlockHideMode(block.data) === 'collapse' ? (
                  <>
                    <Box
                      aria-hidden="true"
                      data-retell-hidden-mode="collapse"
                      data-text-hide-content=""
                      sx={{
                        display: 'grid',
                        gridTemplateRows: '0fr',
                        overflow: 'hidden',
                        opacity: 0,
                        pointerEvents: 'none',
                        userSelect: 'none',
                        transition: 'grid-template-rows 0.25s ease, opacity 0.25s ease',
                        '& > [data-text-hide-content-inner]': {
                          overflow: 'hidden',
                          minHeight: 0,
                        },
                      }}
                    >
                      <Box data-text-hide-content-inner>
                        <BlockRenderer block={block} retellActive={retellActive} />
                      </Box>
                    </Box>
                    {canControlRetell && (
                      <Button
                        type="button"
                        variant="outlined"
                        size="small"
                        data-testid={`retell-toggle-${block.id}`}
                        onClick={() => useRetellModeStore.getState().showBlock(block.id)}
                        startIcon={<VisibilityIcon />}
                        sx={{
                          textTransform: 'none',
                          whiteSpace: 'normal',
                          overflowWrap: 'anywhere',
                          maxWidth: '100%',
                        }}
                      >
                        Показать текст
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <Box
                      data-retell-hidden-mode="blur"
                      sx={{
                        filter: 'blur(6px)',
                        pointerEvents: 'none',
                        userSelect: 'none',
                      }}
                    >
                      <BlockRenderer block={block} retellActive={retellActive} />
                    </Box>
                    {canControlRetell && (
                      <Box sx={{ position: 'absolute', top: 4, right: 4, zIndex: 4 }}>
                        <RetellBlockToggle
                          hidden
                          testId={`retell-toggle-${block.id}`}
                          onToggle={() => {
                            useRetellModeStore.getState().showBlock(block.id);
                          }}
                        />
                      </Box>
                    )}
                  </>
                )
              ) : (
                <>
                  <BlockRenderer block={block} retellActive={retellActive} />
                  {retellActive && hideable && canControlRetell && (
                    <Box sx={{ position: 'absolute', top: 4, right: 4, zIndex: 4 }}>
                      <RetellBlockToggle
                        hidden={false}
                        testId={`retell-toggle-${block.id}`}
                        onToggle={() => {
                          useRetellModeStore.getState().hideBlock(block.id);
                        }}
                      />
                    </Box>
                  )}
                </>
              )}
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}