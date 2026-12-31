import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { SmartDisplay as YoutubeIcon } from '@mui/icons-material';
import type { YoutubeBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createYoutubeBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { parseYoutubeUrl, youtubeDimensions } from './youtubeUrl';
import { YouTubeReadOnlyFrame } from './YouTubeReadOnlyFrame';

export { detectYoutubeAspectRatio, parseYoutubeUrl } from './youtubeUrl';
export { YouTubeBlockPreview } from './YouTubeBlockPreview';

/**
 * YOUTUBE — normalized persisted fields only. `videoId` is extracted while
 * adding by URL and `aspectRatio` is computed once from that URL and saved.
 * Playback state (`isPlaying`) is runtime UI state and never enters the block
 * data or the lesson JSON.
 */
function YoutubeBlockEditor({
  block,
  readOnly = false,
}: {
  block: YoutubeBlock;
  readOnly?: boolean;
}): ReactNode {
  const [urlDraft, setUrlDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState(block.data.title);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitleDraft(block.data.title);
  }, [block.data.title]);

  const commitData = (data: YoutubeBlock['data']): void => {
    useEditorStore.getState().updateBlock(block.id, () => data);
  };
  const remove = (): void => {
    commitData(createYoutubeBlock().data);
    setUrlDraft('');
    setTitleDraft('');
    setError(null);
  };

  const add = (): void => {
    const parsed = parseYoutubeUrl(urlDraft);
    if (parsed == null) {
      setError('Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)');
      return;
    }
    setError(null);
    const dimensions = youtubeDimensions(parsed.aspectRatio);
    commitData({
      url: urlDraft.trim(),
      videoId: parsed.videoId,
      title: block.data.title.trim() || parsed.videoId,
      ...(parsed.startTime > 0 ? { startTime: parsed.startTime } : {}),
      aspectRatio: parsed.aspectRatio,
      width: dimensions.width,
      height: dimensions.height,
      controls: block.data.controls ?? true,
      allowFullscreen: block.data.allowFullscreen ?? true,
      ...(typeof block.data.embeddable === 'boolean'
        ? { embeddable: block.data.embeddable }
        : {}),
    });
    setTitleDraft(block.data.title.trim() || parsed.videoId);
    setUrlDraft('');
  };

  const commitTitle = (): void => {
    const title = titleDraft.trim() || block.data.videoId || 'YouTube';
    commitData({ ...block.data, title });
    setTitleDraft(title);
  };

  const hasVideo = block.data.url.trim().length > 0 && block.data.videoId.trim().length > 0;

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
            <Button
              size="small"
              variant="contained"
              onClick={add}
              disabled={urlDraft.trim().length === 0}
            >
              Добавить
            </Button>
          </Box>
        </Box>
      )}
      {!readOnly && hasVideo && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <TextField
            size="small"
            label="Название видео"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
            }}
            inputProps={{ maxLength: 255 }}
          />
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={block.data.controls ?? true}
                  onChange={(e) =>
                    commitData({ ...block.data, controls: e.target.checked })
                  }
                />
              }
              label="Управление"
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={block.data.allowFullscreen ?? true}
                  onChange={(e) =>
                    commitData({
                      ...block.data,
                      allowFullscreen: e.target.checked,
                    })
                  }
                />
              }
              label="Полный экран"
            />
          </Box>
          <Box>
            <Button size="small" onClick={remove} color="inherit">
              Удалить видео
            </Button>
          </Box>
        </Box>
      )}
    </Box>
  );
}

function YoutubePreview({ block }: { block: YoutubeBlock }): ReactNode {
  return <YouTubeReadOnlyFrame block={block} />;
}

function YoutubeBlockRenderer({ block }: { block: YoutubeBlock }): ReactNode {
  return <YouTubeReadOnlyFrame block={block} />;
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
