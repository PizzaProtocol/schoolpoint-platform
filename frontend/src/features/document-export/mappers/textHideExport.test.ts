import { describe, expect, it, vi } from 'vitest';
import { mapLessonToExportDocument } from './lessonMapper';
import type { LessonBlock } from '../../lesson-editor/model/types';

vi.mock('../assetResolver', () => ({
  resolveAssetToDataUrl: vi.fn(async (ref: string) => (ref ? `data:image/png;base64,MOCKED_${ref}` : '')),
}));

describe('PDF/document export — hidden text blocks stay readable', () => {
  it('maps TEXT content regardless of hideMode/hiddenByDefault and strips hide metadata', async () => {
    const block: LessonBlock = {
      id: '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
      type: 'TEXT',
      version: 1,
      position: { x: 0, y: 0 },
      data: {
        children: [
          { type: 'paragraph', children: [{ type: 'text', text: 'Текст для печати' }] },
        ],
        hideMode: 'blur',
        hiddenByDefault: true,
      },
    };

    const doc = await mapLessonToExportDocument('Урок', [block]);
    expect(doc.blocks).toHaveLength(1);
    const mapped = doc.blocks[0];
    expect(mapped.type).toBe('text');
    if (mapped.type === 'text') {
      expect(JSON.stringify(mapped)).toContain('Текст для печати');
      expect(JSON.stringify(mapped)).not.toContain('hideMode');
      expect(JSON.stringify(mapped)).not.toContain('hiddenByDefault');
      expect(JSON.stringify(mapped)).not.toContain('blur');
    }
  });
});
