import React from 'react';
import { Box } from '@mui/material';
import { ExerciseAudioPlaybackPanel } from './ExerciseAudioPlaybackPanel';
import { useStudentExerciseAudioDocuments } from '../hooks/useExerciseAudioDocuments';

export interface PdfComposerAudioStripProps {
  exerciseId: number;
  /** EXERCISE_VIEW — видимость стрипа. Frontend UX only; backend stays authoritative. */
  canView: boolean;
}

/**
 * Тонкий read-only стрип аудиоплееров на странице PDF авторского композера.
 *
 * PDF и связанное аудио воспринимаются как единое задание: плееры видны
 * рядом с PDF-контентом без перехода во вкладку «Аудио». Отдельного заголовка
 * нет — только названия треков и плееры. Управление (загрузка, attach,
 * rename, reorder, delete) остаётся в `ExerciseAudioSection` на вкладке
 * «Аудио», переход туда — кнопкой «Управление» в строке вкладок композера;
 * вкладки взаимоисключающие, так что два экземпляра одного трека одновременно
 * невозможны.
 *
 * Использует тот же read-only слой, что ученическая панель
 * (`ExerciseAudioPlaybackPanel` + student-safe endpoint + общий
 * single-playback координатор), поэтому поведение прослушивания у автора и
 * ученика идентично. Общий React Query key с авторским списком — лишних
 * запросов нет. Пустой список / загрузка / отсутствие прав → `null`
 * (ошибка видна в полном виде на вкладке «Аудио»).
 */
export function PdfComposerAudioStrip({
  exerciseId,
  canView,
}: PdfComposerAudioStripProps): React.JSX.Element | null {
  const { data } = useStudentExerciseAudioDocuments(canView ? exerciseId : null);

  if (!canView) return null;
  if (!Array.isArray(data) || data.length === 0) return null;

  return (
    <Box
      data-testid="pdf-composer-audio-strip"
      sx={{
        flexShrink: 0,
        maxHeight: 220,
        overflowY: 'auto',
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        px: 2,
        py: 0.5,
      }}
    >
      <ExerciseAudioPlaybackPanel exerciseId={exerciseId} />
    </Box>
  );
}
