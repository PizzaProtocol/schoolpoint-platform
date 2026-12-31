import React, { useCallback, useRef, useState } from 'react';
import { Alert, Box, Button, IconButton, Menu, MenuItem, Typography } from '@mui/material';
import { MoreVert as MoreVertIcon } from '@mui/icons-material';
import { LibraryMusic as LibraryMusicIcon, Upload as UploadIcon, DeleteOutline as DeleteIcon } from '@mui/icons-material';
import { SchoolPointAudioPlayer } from './SchoolPointAudioPlayer';

export interface StickyAudioHeaderProps {
  /** Lesson-owned audio asset UUID. Empty/absent = no audio attached yet. */
  assetUuid?: string | null;
  /** Optional display title shown next to the audio badge. */
  title?: string | null;
  /** Read-only / preview surface: playback only, no picker or upload controls. */
  readOnly?: boolean;
  /** Open the existing-audio picker. */
  onPick?: () => void;
  /** Replace the attached audio via the existing-audio picker (falls back to onPick). */
  onReplace?: () => void;
  /** Open the native audio file picker (upload from computer). */
  onUpload?: () => void;
  /** Detach the audio from the block. */
  onRemove?: () => void;
  /** Disables edit actions while an upload is in flight. */
  uploading?: boolean;
  /** Validation/upload error shown inline. */
  error?: string | null;
  /** Optional test id override. */
  testId?: string;
}

/**
 * Sticky audio header rendered at the top of interactive PDF/image blocks.
 *
 * Layout contract: the header is a normal flex child of the block body and
 * uses `position: sticky; top: 0` with a paper background and a divider so
 * scrolling content below never paints over it. The actual viewer scrolls in
 * its own container below the header, so the header also never overlaps the
 * viewer toolbar and stays visible while PDF pages / the image pan & zoom.
 *
 * In read-only/preview mode only the player is rendered (no pick/upload/
 * replace/remove affordances). With no attached audio and readOnly the
 * header renders nothing so preview surfaces stay compact.
 *
 * The track title uses `textOverflow: ellipsis` so a long name never breaks
 * the layout; the "Удалить аудио" action moved into a neutral overflow menu
 * (⋮) so it does not compete visually with the player.
 */
export function StickyAudioHeader({
  assetUuid,
  title,
  readOnly = false,
  onPick,
  onReplace,
  onUpload,
  onRemove,
  uploading = false,
  error = null,
  testId = 'sticky-audio-header',
}: StickyAudioHeaderProps): React.JSX.Element | null {
  const hasAudio = typeof assetUuid === 'string' && assetUuid.trim().length > 0;

  if (!hasAudio && readOnly) return null;

  const handleReplace = onReplace ?? onPick;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuAnchorRef = useRef<HTMLButtonElement | null>(null);

  const handleRemove = useCallback(() => {
    setMenuOpen(false);
    onRemove?.();
  }, [onRemove]);

  return (
    <Box
      data-testid={testId}
      data-sticky-audio-header="true"
      data-has-audio={hasAudio ? 'true' : 'false'}
      role="region"
      aria-label="Аудио"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 20,
        flexShrink: 0,
        minWidth: 0,
        width: '100%',
        boxSizing: 'border-box',
        bgcolor: 'background.paper',
        borderBottom: '1px solid',
        borderColor: 'divider',
        px: 1,
        py: 0.75,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flexWrap: 'wrap' }}>
        <Typography
          variant="caption"
          sx={{ fontWeight: 600, color: 'text.secondary', flexShrink: 0 }}
        >
          Аудио
        </Typography>
        {!readOnly && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', ml: 'auto' }}>
            <Button
              size="small"
              variant="text"
              startIcon={<LibraryMusicIcon fontSize="small" />}
              onClick={hasAudio ? handleReplace : onPick}
              disabled={uploading}
              aria-label="Выбрать существующее аудио"
              sx={{ textTransform: 'none', minWidth: 0 }}
            >
              Выбрать существующее аудио
            </Button>
            {onUpload && (
              <Button
                size="small"
                variant="text"
                startIcon={<UploadIcon fontSize="small" />}
                onClick={onUpload}
                disabled={uploading}
                aria-label="Загрузить с компьютера"
                sx={{ textTransform: 'none', minWidth: 0 }}
              >
                Загрузить с компьютера
              </Button>
            )}
            <IconButton
              ref={menuAnchorRef}
              size="small"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Действия с аудио"
              sx={{ p: 0, ml: 0.5 }}
            >
              <MoreVertIcon fontSize="small" />
            </IconButton>
          </Box>
        )}
      </Box>

      {hasAudio && (
        <SchoolPointAudioPlayer
          key={assetUuid ?? undefined}
          assetUuid={assetUuid as string}
          title={title ?? undefined}
          waveform={false}
          initialDensity="compact"
          sx={{ width: '100%', minWidth: 0 }}
        />
      )}

      <Menu
        anchorEl={menuOpen ? menuAnchorRef.current : null}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {!readOnly && hasAudio && (
          <MenuItem
            onClick={handleRemove}
            sx={{
              color: 'text.secondary',
              '&:hover': { bgcolor: 'action.hover', color: 'error.main' },
            }}
          >
            <DeleteIcon fontSize="small" />
            Удалить аудио
          </MenuItem>
        )}
      </Menu>

      {error != null && error.length > 0 && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          {error}
        </Alert>
      )}
    </Box>
  );
}
