import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  AvailableAudioAssetList,
  dedupeAvailableAudioAssets,
  type AvailableAudioAssetItem,
} from './AvailableAudioAssetList';

function asset(overrides: Partial<AvailableAudioAssetItem> = {}): AvailableAudioAssetItem {
  return {
    assetStorageKey: 'key-1',
    title: 'sen_001.mp3',
    sizeBytes: 3_400_000,
    mimeType: 'audio/mpeg',
    alreadyAttached: false,
    ...overrides,
  };
}

describe('AvailableAudioAssetList deduplication', () => {
  it('collapses duplicate copies of sen_001.mp3 to a single row', () => {
    const onSelect = vi.fn();
    render(
      <AvailableAudioAssetList
        query={{
          data: [
            asset({ assetStorageKey: 'copy-1' }),
            asset({ assetStorageKey: 'copy-2' }),
            asset({ assetStorageKey: 'copy-1' }),
            asset({ assetStorageKey: 'copy-3', title: 'Другой файл.mp3', sizeBytes: 1000 }),
          ],
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        }}
        selectedKey={null}
        onSelect={onSelect}
        search=""
        onClearSearch={vi.fn()}
      />,
    );

    expect(screen.getAllByText('sen_001.mp3')).toHaveLength(1);
    expect(screen.getByTestId('attach-asset-row-copy-1')).toBeInTheDocument();
    expect(screen.queryByTestId('attach-asset-row-copy-2')).not.toBeInTheDocument();
    expect(screen.getByText('Другой файл.mp3')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('attach-asset-row-copy-1'));
    expect(onSelect).toHaveBeenCalledWith('copy-1');
  });

  it('prefers the lesson-owned duplicate and shows it as already attached', () => {
    const result = dedupeAvailableAudioAssets([
      asset({ assetStorageKey: 'exercise-copy' }),
      asset({ assetStorageKey: 'lesson-copy', alreadyAttached: true, lessonOwned: true }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].assetStorageKey).toBe('lesson-copy');
    expect(result[0].alreadyAttached).toBe(true);
  });
});
