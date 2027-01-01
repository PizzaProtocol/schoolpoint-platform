import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import { PlayArrow as PlayIcon } from '@mui/icons-material';
import {
  resolveYouTubeInsertion,
  type ResolvedYouTubeBlockData,
} from './youtubeInsertResolver';
import { ResolveError, isAbortError } from './resolve';
import { getYtErrorMessage } from './errorMessages';

export interface YouTubeUrlFieldProps {
  initialValue?: string;
  buttonLabel?: string;
  defaults?: {
    controls?: boolean;
    allowFullscreen?: boolean;
  };
  disabled?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
  onResolved: (
    data: ResolvedYouTubeBlockData,
    meta: { embedDisabled: boolean },
  ) => void;
}

/**
 * Reusable YouTube URL input + async verify (YT-4 pipeline) with loading/error
 * states. Shared by the question "add video" dialog and the inline block
 * settings panel; the lesson editor keeps its own sidebar/add flow on the same
 * `resolveYouTubeBlock`/verify cache infrastructure.
 */
export function YouTubeUrlField({
  initialValue = '',
  buttonLabel = 'Добавить',
  defaults,
  disabled = false,
  autoFocus = false,
  compact = false,
  onResolved,
}: YouTubeUrlFieldProps): ReactNode {
  const [url, setUrl] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    setUrl(initialValue);
  }, [initialValue]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const handleSubmit = useCallback(
    async (event?: FormEvent) => {
      event?.preventDefault();
      event?.stopPropagation();
      if (disabled || isVerifying) return;
      const raw = url.trim();
      if (!raw) {
        setError(getYtErrorMessage('INVALID_URL'));
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsVerifying(true);
      setError(null);

      try {
        const result = await resolveYouTubeInsertion(raw, {
          signal: controller.signal,
          defaults,
        });
        if (!mountedRef.current || controller.signal.aborted) return;
        onResolved(result.data, { embedDisabled: result.embedDisabled });
      } catch (err: unknown) {
        if (!mountedRef.current || controller.signal.aborted || isAbortError(err)) return;
        if (err instanceof ResolveError) {
          setError(getYtErrorMessage(err.code) || err.message);
        } else {
          setError(getYtErrorMessage('NETWORK_ERROR'));
        }
      } finally {
        if (mountedRef.current && abortRef.current === controller) {
          setIsVerifying(false);
        }
      }
    },
    [url, disabled, isVerifying, defaults, onResolved],
  );

  return (
    <Box
      component="form"
      noValidate
      onSubmit={handleSubmit}
      sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, width: '100%' }}
    >
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <TextField
          size="small"
          fullWidth
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
          disabled={disabled || isVerifying}
          autoFocus={autoFocus}
          placeholder="https://www.youtube.com/watch?v=..."
          label={compact ? undefined : 'Ссылка на видео'}
          error={error != null}
          inputProps={{ 'aria-label': 'YouTube URL' }}
          InputProps={{
            startAdornment: <PlayIcon fontSize="small" sx={{ color: 'text.secondary', mr: 0.5 }} />,
            endAdornment: isVerifying ? (
              <CircularProgress
                size={16}
                data-testid="youtube-url-verifying"
                aria-label="Проверка видео"
              />
            ) : undefined,
          }}
        />
        <Button
          type="submit"
          size="small"
          variant="contained"
          disabled={disabled || isVerifying || url.trim().length === 0}
          sx={{ textTransform: 'none', whiteSpace: 'nowrap', minWidth: compact ? 96 : 112 }}
        >
          {isVerifying ? 'Проверка...' : buttonLabel}
        </Button>
      </Box>
      {error && (
        <Typography
          role="alert"
          data-testid="youtube-url-error"
          variant="caption"
          sx={{ color: 'error.main', fontSize: '0.75rem' }}
        >
          {error}
        </Typography>
      )}
    </Box>
  );
}
