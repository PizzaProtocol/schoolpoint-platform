import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  FormControlLabel,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { QuestionYouTubeReadOnly } from '@/shared/youtube/QuestionYouTubeReadOnly';
import type { YoutubeContentBlock } from '../../../questions/types/Question';
import { YouTubeUrlField } from '@/features/lesson-editor/blocks/youtube/YouTubeUrlField';
import type { ResolvedYouTubeBlockData } from '@/features/lesson-editor/blocks/youtube/youtubeInsertResolver';

export interface QuestionYouTubeBlockProps {
  block: YoutubeContentBlock;
  readOnly?: boolean;
  onChange?: (id: string, block: YoutubeContentBlock) => void;
}

/**
 * Question-flow YouTube block.
 *
 * Linear flow only: no canvas position, resize handles or z-index promotion.
 * Editing keeps a compact inline settings panel (URL replace + repeated
 * verify, startTime, controls, allowFullscreen); read-only/student mode uses
 * the shared interactive iframe (`YouTubeReadOnlyFrame`) immediately, without
 * autoplay. Runtime playback state is never part of block data / JSON.
 */
export function QuestionYouTubeBlock({
  block,
  readOnly = false,
  onChange,
}: QuestionYouTubeBlockProps): ReactNode {
  const data = block.data;
  const [startTimeDraft, setStartTimeDraft] = useState(
    data.startTime != null && data.startTime > 0 ? String(data.startTime) : '',
  );

  useEffect(() => {
    setStartTimeDraft(data.startTime != null && data.startTime > 0 ? String(data.startTime) : '');
  }, [block.id, data.startTime]);

  if (readOnly) {
    return (
      <Box data-testid="question-youtube-readonly">
        <QuestionYouTubeReadOnly data={data} />
      </Box>
    );
  }

  const updateData = (patch: Partial<YoutubeContentBlock['data']>): void => {
    onChange?.(block.id, {
      ...block,
      data: { ...block.data, ...patch },
    });
  };

  const handleStartTimeChange = (raw: string): void => {
    setStartTimeDraft(raw);
    if (raw.trim().length === 0) {
      updateData({ startTime: 0 });
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updateData({ startTime: Math.floor(parsed) });
  };

  const handleUrlResolved = (next: ResolvedYouTubeBlockData): void => {
    updateData({
      url: next.url,
      videoId: next.videoId,
      title: next.title,
      startTime: next.startTime,
      aspectRatio: next.aspectRatio,
      controls: next.controls,
      allowFullscreen: next.allowFullscreen,
      embeddable: next.embeddable,
    });
  };

  return (
    <Box
      data-testid="question-youtube-block"
      data-question-youtube="true"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1.25,
        p: 1.25,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1.5,
        bgcolor: 'action.hover',
      }}
    >
      <QuestionYouTubeReadOnly data={data} />

      <Box
        data-testid="question-youtube-settings"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          p: 1.25,
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 1.25,
          bgcolor: 'background.paper',
        }}
      >
        <Typography
          variant="caption"
          sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary', fontWeight: 600 }}
        >
          Настройки видео
        </Typography>

        <YouTubeUrlField
          compact
          initialValue={data.url}
          buttonLabel="Заменить"
          defaults={{
            controls: data.controls ?? true,
            allowFullscreen: data.allowFullscreen ?? true,
          }}
          onResolved={handleUrlResolved}
        />

        {(data.title || data.videoId) && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {data.title || data.videoId} · {data.aspectRatio === '9:16' ? '9:16' : '16:9'}
          </Typography>
        )}

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField
            size="small"
            type="number"
            label="Время старта (секунды)"
            value={startTimeDraft}
            onChange={(e) => handleStartTimeChange(e.target.value)}
            onBlur={() => {
              if (startTimeDraft.trim().length === 0) updateData({ startTime: 0 });
            }}
            placeholder="0"
            inputProps={{ min: 0, step: 1, maxLength: 8 }}
            sx={{ width: 190 }}
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={data.controls ?? true}
                onChange={(e) => updateData({ controls: e.target.checked })}
                aria-label="Показывать элементы управления"
              />
            }
            label="Элементы управления (controls)"
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={data.allowFullscreen ?? true}
                onChange={(e) => updateData({ allowFullscreen: e.target.checked })}
                aria-label="Разрешить полноэкранный режим"
              />
            }
            label="Полноэкранный режим (allowFullscreen)"
          />
        </Box>

        {data.embeddable === false && (
          <Alert severity="warning" data-testid="question-youtube-embed-warning" sx={{ py: 0.25 }}>
            Видео недоступно для встраивания. Замените ссылку в поле выше.
          </Alert>
        )}
      </Box>
    </Box>
  );
}
