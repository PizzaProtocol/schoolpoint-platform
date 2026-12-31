import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Box,
  TextField,
  InputAdornment,
  IconButton,
  FormControlLabel,
  Switch,
  Typography,
  Divider,
  Button,
} from '@mui/material';
import {
  PlayArrow as PlayIcon,
  ContentCopy as CopyIcon,
  Visibility as PreviewIcon,
  Close as CloseIcon,
  CheckCircle as SuccessIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
} from '@mui/icons-material';
import { useEditorStore, useEditorSelection, useEditorBlock } from '../../model/editorStore';
import { parseYoutubeUrl, youtubeDimensions, YT_DEFAULT_DIMENSIONS, buildYoutubeEmbedUrl, type ParsedYoutubeUrl } from './youtubeUrl';
import type { YoutubeBlock, YoutubeBlockData } from '../../model/types';
import { apiClient } from '@/shared/api/client/ApiClient';
import { API_ENDPOINTS } from '@/shared/api/endpoints';
import type { YoutubeVerifyResponse } from '@/features/lesson-editor/api/lessonDocumentDto';

const DEBOUNCE_MS = 400;

/**
 * YouTube Block Settings Sidebar Panel
 *
 * Shows when a YouTube block is selected in the canvas.
 * Provides URL input with debounced validation, startTime, controls, allowFullscreen,
 * aspect ratio display, and embed URL preview.
 */
export function YouTubeBlockSettings(): ReactNode {
  const selectedBlockId = useEditorSelection();
  const block = useEditorBlock(selectedBlockId) as YoutubeBlock | undefined;

  // Only show for YouTube blocks. The panel owns all hooks unconditionally.
  if (!selectedBlockId || !block || block.type !== 'YOUTUBE') {
    return null;
  }

  return <YouTubeBlockSettingsPanel key={block.id} block={block} />;
}

function YouTubeBlockSettingsPanel({ block }: { block: YoutubeBlock }): ReactNode {
  const store = useEditorStore();
  const data = block.data;

  const patchData = useCallback(
    (patch: Partial<YoutubeBlockData>) => {
      const currentStore = useEditorStore.getState();
      const currentBlock = currentStore.document.blocks.find(
        (candidate) => candidate.id === block.id,
      );
      if (!currentBlock || currentBlock.type !== 'YOUTUBE') return;
      currentStore.updateBlockData(block.id, {
        ...currentBlock.data,
        ...patch,
      });
    },
    [block.id],
  );

  // Local UI state
  const [urlDraft, setUrlDraft] = useState(data.url || '');
  const [startTimeDraft, setStartTimeDraft] = useState<string>(
    data.startTime != null && data.startTime > 0 ? String(data.startTime) : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [titleVerified, setTitleVerified] = useState(false);
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);

  // Debounce timer ref
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastValidUrlRef = useRef(data.url || '');
  const lastValidVideoIdRef = useRef(data.videoId || '');
  const lastValidAspectRatioRef = useRef(data.aspectRatio || '16:9');

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Reset local state when block changes
  useEffect(() => {
    setUrlDraft(data.url || '');
    setStartTimeDraft(data.startTime != null && data.startTime > 0 ? String(data.startTime) : '');
    setError(null);
    setTitleVerified(false);
    lastValidUrlRef.current = data.url || '';
    lastValidVideoIdRef.current = data.videoId || '';
    lastValidAspectRatioRef.current = data.aspectRatio || '16:9';
  }, [block.id, data.url, data.videoId, data.aspectRatio, data.startTime]);

  /**
   * Verify videoId via backend and fetch title/embeddable
   * Called after URL validation passes and videoId changes
   */
  const verifyVideoId = useCallback(async (videoId: string) => {
    setIsVerifying(true);
    try {
      const response = await apiClient.get<YoutubeVerifyResponse>(
        API_ENDPOINTS.content.youtubeVerify(videoId)
      );
      if (response.status === 'OK' && response.title) {
        // Update title in block data
        patchData({ title: response.title! });
        setTitleVerified(true);
      }
    } catch {
      // Silently fail - title fetch is non-blocking per YT-6 spec
      // The URL change still persists
    } finally {
      setIsVerifying(false);
    }
  }, [patchData]);

  /**
   * Parse and validate URL, return ParsedYoutubeUrl or null
   */
  const validateUrl = useCallback((url: string): ParsedYoutubeUrl | null => {
    const parsed = parseYoutubeUrl(url.trim());
    return parsed;
  }, []);

  /**
   * Commit URL change - called on blur or after debounce
   */
  const commitUrl = useCallback((url: string) => {
    const parsed = validateUrl(url);
    if (!parsed) {
      setError('Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)');
      return;
    }

    const dimensions = youtubeDimensions(parsed.aspectRatio);
    const isNewVideoId = parsed.videoId !== lastValidVideoIdRef.current;

    setError(null);
    lastValidUrlRef.current = url.trim();
    lastValidVideoIdRef.current = parsed.videoId;
    lastValidAspectRatioRef.current = parsed.aspectRatio;

    // Single patch with all related fields. Keep title non-blank so the
    // document stays saveable even if the verify request fails; a successful
    // verify replaces it with the real YouTube title.
    patchData({
      url: url.trim(),
      videoId: parsed.videoId,
      title:
        isNewVideoId || !data.title.trim()
          ? parsed.videoId
          : data.title.slice(0, 255),
      aspectRatio: parsed.aspectRatio,
      width: dimensions.width,
      height: dimensions.height,
      startTime: parsed.startTime > 0 ? parsed.startTime : 0,
      // Preserve existing controls/allowFullscreen/embeddable
    });

    // If videoId changed, try to fetch title
    if (isNewVideoId) {
      verifyVideoId(parsed.videoId);
    }
  }, [patchData, validateUrl, verifyVideoId, data.title]);

  /**
   * Handle URL input change with debounce
   */
  const handleUrlChange = useCallback((value: string) => {
    setUrlDraft(value);
    setError(null);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Only debounce validation, not the input itself
    debounceTimerRef.current = setTimeout(() => {
      const parsed = validateUrl(value);
      if (parsed && value.trim().length > 0) {
        commitUrl(value);
      }
    }, DEBOUNCE_MS);
  }, [validateUrl, commitUrl]);

  /**
   * Handle URL blur - immediate validation
   */
  const handleUrlBlur = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const url = urlDraft.trim();
    if (url.length === 0) {
      // Empty URL - clear video
      patchData({
        url: '',
        videoId: '',
        title: '',
        startTime: 0,
        aspectRatio: '16:9',
        width: YT_DEFAULT_DIMENSIONS['16:9'].width,
        height: YT_DEFAULT_DIMENSIONS['16:9'].height,
      });
      return;
    }
    const parsed = validateUrl(url);
    if (!parsed) {
      setError('Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)');
      // Revert to last valid URL in UI
      setUrlDraft(lastValidUrlRef.current);
    } else {
      commitUrl(url);
    }
  }, [urlDraft, patchData, validateUrl, commitUrl]);

  /**
   * Handle startTime change
   */
  const handleStartTimeChange = useCallback((value: string) => {
    setStartTimeDraft(value);
    setError(null);
  }, []);

  const handleStartTimeBlur = useCallback(() => {
    const value = startTimeDraft.trim();
    let seconds: number;

    if (value.length === 0) {
      seconds = 0;
    } else {
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError('Время старта должно быть целым числом секунд (не меньше 0)');
        setStartTimeDraft(data.startTime != null && data.startTime > 0 ? String(data.startTime) : '');
        return;
      }
      seconds = Math.floor(parsed);
    }

    patchData({ startTime: seconds > 0 ? seconds : 0 });
    setStartTimeDraft(seconds > 0 ? String(seconds) : '');
  }, [startTimeDraft, patchData, data.startTime]);

  /**
   * Handle controls switch
   */
  const handleControlsChange = useCallback((checked: boolean) => {
    patchData({ controls: checked });
  }, [patchData]);

  /**
   * Handle allowFullscreen switch
   */
  const handleAllowFullscreenChange = useCallback((checked: boolean) => {
    patchData({ allowFullscreen: checked });
  }, [patchData]);

  /**
   * Build embed URL for preview
   */
  const buildEmbedUrl = useCallback(() => {
    if (!data.videoId) return '';
    return buildYoutubeEmbedUrl(data.videoId, {
      startTime: data.startTime ?? 0,
      controls: data.controls ?? true,
      allowFullscreen: data.allowFullscreen ?? true,
    });
  }, [data.videoId, data.startTime, data.controls, data.allowFullscreen]);

  /**
   * Copy embed URL to clipboard
   */
  const copyEmbedUrl = useCallback(async () => {
    const url = buildEmbedUrl();
    if (url) {
      await navigator.clipboard.writeText(url);
    }
  }, [buildEmbedUrl]);

  /**
   * Remove video from block
   */
  const handleRemoveVideo = useCallback(() => {
    patchData({
      url: '',
      videoId: '',
      title: '',
      startTime: 0,
      aspectRatio: '16:9',
      width: YT_DEFAULT_DIMENSIONS['16:9'].width,
      height: YT_DEFAULT_DIMENSIONS['16:9'].height,
    });
    setUrlDraft('');
    setStartTimeDraft('');
    setError(null);
    setTitleVerified(false);
  }, [patchData]);

  // Current aspect ratio display
  const aspectRatio = data.aspectRatio || '16:9';
  const isShorts = aspectRatio === '9:16';
  const dimensions = youtubeDimensions(aspectRatio);

  return (
    <Box
      sx={{
        position: 'absolute',
        top: 0,
        right: 0,
        width: { xs: 360, sm: 400 },
        maxWidth: '90vw',
        height: '100%',
        bgcolor: 'background.paper',
        borderLeft: '1px solid',
        borderColor: 'divider',
        boxShadow: 4,
        zIndex: 20,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
      data-testid="youtube-block-settings"
    >
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box>
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', letterSpacing: 0.8, fontWeight: 600 }}
          >
            НАСТРОЙКИ БЛОКА
          </Typography>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 0.25 }}>
            YouTube
          </Typography>
        </Box>
        <IconButton size="small" onClick={() => store.selectBlock(null)} aria-label="Закрыть">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {/* Video URL Section */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
            Ссылка на видео
          </Typography>
          <TextField
            size="small"
            fullWidth
            value={urlDraft}
            onChange={(e) => handleUrlChange(e.target.value)}
            onBlur={handleUrlBlur}
            placeholder="https://www.youtube.com/watch?v=..."
            aria-label="YouTube URL"
            error={error != null}
            helperText={error}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <PlayIcon fontSize="small" sx={{ color: 'text.secondary', mr: 0.5 }} />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  {isVerifying && <Box sx={{ width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }} data-testid="verifying-spinner">⟳</Box>}
                  {titleVerified && !isVerifying && (
                    <SuccessIcon
                      fontSize="small"
                      aria-label="Название получено"
                      sx={{ color: 'success.main', ml: 0.5 }}
                    />
                  )}
                  {error && <ErrorIcon fontSize="small" sx={{ color: 'error.main', ml: 0.5 }} />}
                </InputAdornment>
              ),
            }}
            sx={{ '& .MuiInputBase-input': { paddingRight: '8px' } }}
          />
          {data.videoId && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
              <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>
                Video ID: <strong>{data.videoId}</strong>
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>
                Соотношение: <strong>{isShorts ? '9:16 (Shorts)' : '16:9'}</strong>
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>
                Размер: <strong>{dimensions.width}×{dimensions.height}</strong>
              </Typography>
            </Box>
          )}
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Start Time Section */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <InfoIcon fontSize="small" />
            Время старта (секунды)
          </Typography>
          <TextField
            size="small"
            fullWidth
            type="number"
            value={startTimeDraft}
            onChange={(e) => handleStartTimeChange(e.target.value)}
            onBlur={handleStartTimeBlur}
            placeholder="0"
            inputProps={{
              min: 0,
              step: 1,
              maxLength: 8,
            }}
            helperText="Пустое значение = 0. Целое число секунд от начала видео."
            error={error != null && error.includes('время')}
          />
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Playback Options Section */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
            Параметры плеера
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={data.controls ?? true}
                  onChange={(e) => handleControlsChange(e.target.checked)}
                  aria-label="Показывать элементы управления"
                />
              }
              label="Элементы управления (controls)"
              labelPlacement="end"
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={data.allowFullscreen ?? true}
                  onChange={(e) => handleAllowFullscreenChange(e.target.checked)}
                  aria-label="Разрешить полноэкранный режим"
                />
              }
              label="Полноэкранный режим (allowFullscreen)"
              labelPlacement="end"
            />
          </Box>
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Embed URL Preview Section */}
        <Box sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
              Embed URL (для превью)
            </Typography>
            <Button
              size="small"
              variant="text"
              onClick={() => setShowEmbedPreview((v) => !v)}
              sx={{ textTransform: 'none', p: 0 }}
            >
              {showEmbedPreview ? 'Скрыть' : 'Показать'}
            </Button>
          </Box>
          {showEmbedPreview && data.videoId && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <TextField
                size="small"
                fullWidth
                value={buildEmbedUrl()}
                inputProps={{ readOnly: true }}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={copyEmbedUrl}
                        aria-label="Скопировать embed URL"
                      >
                        <CopyIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                size="small"
                variant="outlined"
                onClick={() => window.open(buildEmbedUrl(), '_blank')}
                startIcon={<PreviewIcon fontSize="small" />}
              >
                Открыть в новой вкладке
              </Button>
            </Box>
          )}
        </Box>

        {/* Current video info */}
        {data.videoId && (
          <Box sx={{ mt: 'auto', pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              Текущее видео: <strong>{data.title || data.videoId}</strong>
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {data.embeddable === false ? '⚠️ Видео может быть недоступно для встраивания' : 'Видео доступно для встраивания'}
            </Typography>
          </Box>
        )}

        {/* Remove video button */}
        {data.videoId && (
          <Box sx={{ mt: 2 }}>
            <Button
              fullWidth
              variant="outlined"
              color="error"
              onClick={handleRemoveVideo}
              startIcon={<CloseIcon fontSize="small" />}
            >
              Удалить видео
            </Button>
          </Box>
        )}
      </Box>
    </Box>
  );
}
