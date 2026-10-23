import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { fileBlockDefinition } from './FileBlock';
import { createFileBlock } from '../../model/adapters';
import { downloadAssetUsingAuth } from '../../hooks/useLessonAsset';
import type { FileBlock } from '../../model/types';

/**
 * FILE block — download contract.
 *
 * Downloading is a READ operation: the backend authorizes
 * `GET /assets/{uuid}/download` with LESSON_VIEW only, the same permission
 * the lesson read endpoint requires. So the editor and the published
 * renderer must offer exactly the same download action, and a failed
 * download must be reported instead of swallowed silently.
 */

const ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const notifyError = vi.fn();

vi.mock('../../hooks/useLessonAsset', () => ({
  useLessonAssetUpload: () => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    reset: vi.fn(),
    isPending: false,
    isError: false,
  }),
  downloadAssetUsingAuth: vi.fn(async () => undefined),
}));

vi.mock('@/app/providers/NotifierProvider', () => ({
  useOptionalNotifier: () => ({ notify: vi.fn(), notifySuccess: vi.fn(), notifyError }),
}));

function committedBlock(): FileBlock {
  const shell = createFileBlock();
  return { ...shell, data: { ...shell.data, assetId: ASSET_UUID, title: 'lecture.pdf' } };
}

beforeEach(() => {
  vi.mocked(downloadAssetUsingAuth).mockClear();
  vi.mocked(downloadAssetUsingAuth).mockResolvedValue(undefined);
  notifyError.mockClear();
});

describe('FILE block — download contract', () => {
  it('the published renderer offers the same download action as the editor', () => {
    const block = committedBlock();

    render(<>{fileBlockDefinition.render(block)}</>);

    // The student-facing renderer has always offered the download; the editor
    // must not hide it behind `readOnly` (that flag forbids modification,
    // not reading).
    expect(screen.getByRole('button', { name: 'Скачать' })).toBeInTheDocument();
  });

  it('the renderer downloads under the original file name', () => {
    const block = committedBlock();

    render(<>{fileBlockDefinition.render(block)}</>);
    fireEvent.click(screen.getByRole('button', { name: 'Скачать' }));

    expect(vi.mocked(downloadAssetUsingAuth)).toHaveBeenCalledWith(ASSET_UUID, 'lecture.pdf');
  });

  it('a failed download is reported instead of failing silently', async () => {
    vi.mocked(downloadAssetUsingAuth).mockRejectedValueOnce(new Error('Недостаточно прав'));

    const block = committedBlock();
    render(<>{fileBlockDefinition.render(block)}</>);
    fireEvent.click(screen.getByRole('button', { name: 'Скачать' }));

    // The old `.catch(() => undefined)` made the button look broken.
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Недостаточно прав'));
  });

  it('a failed download without a server reason still reports something', async () => {
    vi.mocked(downloadAssetUsingAuth).mockRejectedValueOnce('boom');

    const block = committedBlock();
    render(<>{fileBlockDefinition.render(block)}</>);
    fireEvent.click(screen.getByRole('button', { name: 'Скачать' }));

    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(expect.stringContaining('Не удалось скачать файл')),
    );
  });
});
