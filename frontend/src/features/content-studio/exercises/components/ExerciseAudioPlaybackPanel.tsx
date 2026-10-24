import React, { useCallback, useEffect, useMemo } from 'react';
import { Alert, Box, Skeleton, Typography } from '@mui/material';
import { SchoolPointAudioPlayer, type AudioPlaybackHandle } from '../../../../shared/audio';
import type { ExerciseAudioDocumentDto } from '../api/exerciseAudioDocument.api';
import { useStudentExerciseAudioDocuments } from '../hooks/useExerciseAudioDocuments';
import { exerciseAudioPlaybackCoordinator } from './exerciseAudioPlaybackCoordinator';

function PlaybackRow({ audio, index }: { audio: ExerciseAudioDocumentDto; index: number }): React.JSX.Element {
  const handleBridge = useCallback(
    (handle: AudioPlaybackHandle | null) => {
      if (handle) {
        exerciseAudioPlaybackCoordinator.register(audio.id, handle);
      } else {
        exerciseAudioPlaybackCoordinator.unregister(audio.id);
      }
    },
    [audio.id],
  );

  // Row unmount (exercise switch, audio deleted while playing, panel teardown)
  // must release the handle: the player itself destroys the transport, the
  // coordinator only forgets the reference.
  useEffect(() => () => exerciseAudioPlaybackCoordinator.unregister(audio.id), [audio.id]);

  return (
    <Box
      data-testid={`exercise-audio-playback-row-${audio.id}`}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        py: 1,
        borderBottom: '1px solid',
        borderColor: 'divider',
        '&:last-child': { borderBottom: 'none' },
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        <Typography component="span" variant="caption" color="text.secondary" sx={{ mr: 1, fontWeight: 600 }}>
          {index + 1}
        </Typography>
        {audio.title || 'Без названия'}
      </Typography>
      {/* Key includes the storage identity: after a file replace the old player
          instance is destroyed with its stream URL and a fresh one mounts. */}
      <SchoolPointAudioPlayer
        key={`${audio.id}:${audio.assetStorageKey}`}
        assetUuid={audio.assetStorageKey}
        title={undefined}
        onPlaybackHandleChange={handleBridge}
      />
    </Box>
  );
}

/**
 * Read-only audio panel for the interactive-PDF solve flow.
 *
 * - Lists only the audio of the current exercise (server order
 *   `sort_order ASC, created_at ASC`), outside the PDF page subtree, so page
 *   switches never remount the players.
 * - Uses the student-safe list endpoint (`QUESTION_ANSWER`-readable) and the
 *   existing `SchoolPointAudioPlayer` + streaming transport — no second
 *   player, transport or service.
 * - No authoring controls (no DnD, rename, replace, delete): playback only.
 * - Renders `null` when the exercise has no audio, so the PDF layout is
 *   untouched for legacy exercises.
 * - Never touches `FillValuesMap`, `buildSubmitAnswers` or any answer state.
 */
export function ExerciseAudioPlaybackPanel({ exerciseId }: { exerciseId: number }): React.JSX.Element | null {
  const { data: audios, isLoading, isError, error } = useStudentExerciseAudioDocuments(exerciseId);

  const ordered = useMemo(() => {
    if (!Array.isArray(audios)) return [];
    return [...audios].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [audios]);

  if (isLoading) {
    return (
      <Box data-testid="exercise-audio-playback-panel" sx={{ display: 'flex', flexDirection: 'column', gap: 1, py: 1 }}>
        <Skeleton variant="rounded" height={72} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Box data-testid="exercise-audio-playback-panel" sx={{ py: 1 }}>
        <Alert severity="error" sx={{ fontSize: '0.8rem' }}>
          Не удалось загрузить аудио упражнения: {error instanceof Error ? error.message : 'неизвестная ошибка'}
        </Alert>
      </Box>
    );
  }

  if (ordered.length === 0) return null;

  return (
    <Box data-testid="exercise-audio-playback-panel" sx={{ py: 0.5 }}>
      {ordered.map((audio, idx) => (
        <PlaybackRow key={audio.id} audio={audio} index={idx} />
      ))}
    </Box>
  );
}
