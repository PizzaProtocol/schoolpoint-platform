import type { ReactElement } from 'react';
import { Alert, Box, Button, Chip, Radio, Skeleton, Typography } from '@mui/material';
import { GraphicEq as AudioIcon } from '@mui/icons-material';

/**
 * One audio picker candidate. Shared by the exercise attach flow
 * (`/exercises/{id}/audio-documents/available-audio-assets`) and the lesson
 * attach flow (`/assets/available-audio?lessonId=...`).
 */
export interface AvailableAudioAssetItem {
  assetStorageKey: string;
  title: string;
  sizeBytes: number;
  mimeType: string;
  alreadyAttached: boolean;
  /** Lesson picker only: asset already owned by the requested lesson. */
  lessonOwned?: boolean;
}

/** Minimal structural contract shared by both React Query picker hooks. */
export interface AvailableAudioAssetsQuery {
  data?: readonly AvailableAudioAssetItem[];
  isLoading: boolean;
  isFetching?: boolean;
  isError: boolean;
  error?: unknown;
  refetch: () => unknown;
}

export function formatAudioSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} КБ`;
  return `${(kb / 1024).toFixed(1)} МБ`;
}

export interface AvailableAudioAssetListProps {
  query: AvailableAudioAssetsQuery;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  search: string;
  onClearSearch: () => void;
  /** Context-specific hint for the empty list (defaults to the exercise copy). */
  emptyHint?: string;
}

function isPreferredDuplicate(
  candidate: AvailableAudioAssetItem,
  current: AvailableAudioAssetItem,
): boolean {
  const candidateAttached = candidate.alreadyAttached || candidate.lessonOwned === true;
  const currentAttached = current.alreadyAttached || current.lessonOwned === true;
  if (candidateAttached !== currentAttached) return candidateAttached;
  const candidateOwned = candidate.lessonOwned === true;
  const currentOwned = current.lessonOwned === true;
  if (candidateOwned !== currentOwned) return candidateOwned;
  return false;
}

/**
 * Collapses visual duplicates in picker candidates: same assetStorageKey and
 * same content identity (title + sizeBytes, the fields exposed by the picker
 * DTO) keeping the lesson-owned / already-attached representative.
 */
export function dedupeAvailableAudioAssets(
  assets: readonly AvailableAudioAssetItem[],
): AvailableAudioAssetItem[] {
  const seenStorageKeys = new Set<string>();
  const contentIndex = new Map<string, number>();
  const result: AvailableAudioAssetItem[] = [];
  for (const asset of assets) {
    if (seenStorageKeys.has(asset.assetStorageKey)) continue;
    seenStorageKeys.add(asset.assetStorageKey);
    const contentKey = `${(asset.title ?? '').trim().toLowerCase()}|${asset.sizeBytes}`;
    const existingIndex = contentIndex.get(contentKey);
    if (existingIndex === undefined) {
      contentIndex.set(contentKey, result.length);
      result.push(asset);
    } else if (isPreferredDuplicate(asset, result[existingIndex])) {
      result[existingIndex] = asset;
    }
  }
  return result;
}

/**
 * Список кандидатов на привязку: поиск + одиночный выбор (radiogroup).
 * Метаданные только из picker-DTO — байты аудио для списка не загружаются.
 */
export function AvailableAudioAssetList({
  query,
  selectedKey,
  onSelect,
  search,
  onClearSearch,
  emptyHint = 'Загрузите запись кнопкой «Добавить аудио» — она появится здесь.',
}: AvailableAudioAssetListProps): ReactElement {
  const { data, isLoading, isFetching, isError, error, refetch } = query;
  const assets: readonly AvailableAudioAssetItem[] = Array.isArray(data)
    ? dedupeAvailableAudioAssets(data)
    : [];

  if (isLoading && assets.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Skeleton variant="rounded" height={56} />
        <Skeleton variant="rounded" height={56} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={() => refetch()}>
            Повторить
          </Button>
        }
      >
        Не удалось загрузить доступные аудиоресурсы:{' '}
        {error instanceof Error ? error.message : 'неизвестная ошибка'}
      </Alert>
    );
  }

  if (assets.length === 0) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
        <AudioIcon sx={{ fontSize: 24, color: 'text.disabled', flexShrink: 0 }} />
        <Box sx={{ flex: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {search.trim() ? 'Ничего не найдено.' : 'Нет доступных аудиоресурсов.'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {search.trim() ? 'Попробуйте изменить запрос.' : emptyHint}
          </Typography>
        </Box>
        {search.trim() && (
          <Button size="small" variant="outlined" onClick={onClearSearch}>
            Очистить поиск
          </Button>
        )}
      </Box>
    );
  }

  return (
    <Box
      role="radiogroup"
      aria-label="Доступные аудиоресурсы"
      data-testid="available-audio-asset-list"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        maxHeight: 280,
        overflowY: 'auto',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        p: 0.5,
        opacity: isFetching ? 0.7 : 1,
      }}
    >
      {assets.map((asset) => {
        const selected = selectedKey === asset.assetStorageKey;
        return (
          <Box
            key={asset.assetStorageKey}
            role="radio"
            aria-checked={selected}
            aria-label={asset.title}
            tabIndex={0}
            data-testid={`attach-asset-row-${asset.assetStorageKey}`}
            onClick={() => onSelect(asset.assetStorageKey)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(asset.assetStorageKey);
              }
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              p: 1,
              borderRadius: 1,
              cursor: 'pointer',
              bgcolor: selected ? 'action.selected' : 'transparent',
              outline: selected ? '1px solid' : 'none',
              outlineColor: 'primary.main',
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
            }}
          >
            <Radio checked={selected} size="small" tabIndex={-1} sx={{ pointerEvents: 'none' }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap title={asset.title}>
                {asset.title || 'Без названия'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {[formatAudioSize(asset.sizeBytes), asset.mimeType].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            {asset.alreadyAttached && <Chip label="Уже привязано" size="small" variant="outlined" />}
          </Box>
        );
      })}
    </Box>
  );
}
