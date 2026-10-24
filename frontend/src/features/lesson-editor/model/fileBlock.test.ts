import { beforeEach, describe, expect, it } from 'vitest';

import {
  blockHasMeaningfulContent,
  createFileBlock,
  documentToPayload,
  isLocalOnlyBlock,
  payloadToDocument,
} from './adapters';
import { useEditorStore } from './editorStore';
import type { EditorDocument, FileBlock } from './types';

/**
 * FILE block — persistence boundary.
 *
 * The backend requires a UUID `assetId` for every FILE block
 * (`block-file.json` + `SimpleBlockValidators.FILE` → `AssetRefValidator`),
 * so an asset-less shell can never be persisted. It must therefore behave
 * exactly like the IMAGE/AUDIO/PDF/EPUB shells: stay in the editor, never
 * reach the wire, and survive a passive server-snapshot apply while its
 * upload is in flight.
 */

const ASSET_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function shell(): FileBlock {
  return createFileBlock();
}

function committed(): FileBlock {
  return { ...shell(), data: { assetId: ASSET_ID, title: 'lecture.pdf' } };
}

function docWith(blocks: FileBlock[]): EditorDocument {
  return { schemaVersion: 1, blocks };
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('FILE block — asset-less shell', () => {
  it('a fresh shell carries an empty assetId and is local-only', () => {
    const fresh = shell();
    expect(fresh.type).toBe('FILE');
    expect(fresh.data.assetId).toBe('');
    expect(isLocalOnlyBlock(fresh)).toBe(true);
    expect(isLocalOnlyBlock(committed())).toBe(false);
  });

  it('an asset-less shell never reaches the wire', () => {
    const payload = documentToPayload(docWith([shell()]));

    // The backend rejects a blank/non-UUID assetId with 400 — which would
    // poison the WHOLE document save, not just this block.
    expect(payload.blocks).toHaveLength(0);
  });

  it('a committed block is persisted unchanged', () => {
    const payload = documentToPayload(docWith([committed()]));

    expect(payload.blocks).toHaveLength(1);
    expect(payload.blocks[0]?.type).toBe('FILE');
    expect((payload.blocks[0] as FileBlock).data.assetId).toBe(ASSET_ID);
    expect((payload.blocks[0] as FileBlock).data.title).toBe('lecture.pdf');
  });

  it('the load path drops an asset-less FILE block (symmetry with the save path)', () => {
    const document = payloadToDocument({
      schemaVersion: 1,
      blocks: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          type: 'FILE',
          version: 1,
          position: { x: 0, y: 0 },
          data: { assetId: '' },
        },
      ],
    });

    expect(document?.blocks).toHaveLength(0);
  });

  it('an asset-less shell is not meaningful content (publish rule mirror)', () => {
    expect(blockHasMeaningfulContent(shell())).toBe(false);
    expect(blockHasMeaningfulContent(committed())).toBe(true);
  });

  it('the shell survives a passive server-snapshot apply', () => {
    const fresh = shell();
    useEditorStore.getState().setDocument(docWith([fresh]));

    // A background refetch / own-save echo arrives without the shell: the
    // upload is still in flight, so the block must NOT be dropped.
    useEditorStore.getState().setDocument(docWith([]));

    const blocks = useEditorStore.getState().document.blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.id).toBe(fresh.id);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it('an explicit force apply drops the shell (the user chose the server version)', () => {
    const fresh = shell();
    useEditorStore.getState().setDocument(docWith([fresh]));

    useEditorStore.getState().setDocument(docWith([]), { force: true });

    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
  });
});
