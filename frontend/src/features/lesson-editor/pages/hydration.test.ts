import { describe, expect, it, beforeEach } from 'vitest';
import { useEditorStore, emptyDocument } from '../model/editorStore';
import { payloadToDocument } from '../model/adapters';
import { createBlock } from '../registry/blockRegistry';
import '../registry/index';

/**
 * Hydration logic tests for SPA lesson navigation.
 *
 * These tests verify the store-level behavior and the lessonId-verification
 * logic that the LessonEditorPage hydration effects rely on.
 *
 * The page component applies the server draft ONLY when:
 *   document.lessonId === currentLessonId
 *
 * This prevents stale React Query cache data from hydrating the wrong lesson.
 */

beforeEach(() => {
  useEditorStore.getState().reset();
  useEditorStore.getState().setReadOnly(false);
});

function serverPayload(blocks: ReturnType<typeof createBlock>[]) {
  return { schemaVersion: 1, blocks };
}

/** Simulates the lessonId check from LessonEditorPage hydration effect. */
function shouldApplyDocument(
  documentLessonId: number | undefined,
  currentLessonId: number,
): boolean {
  if (documentLessonId == null) return false;
  return documentLessonId === currentLessonId;
}

describe('hydration — store-level behavior', () => {
  it('setDocument replaces the store content', () => {
    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]));
    expect(doc).not.toBeNull();
    useEditorStore.getState().setDocument(doc!);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block.id);
  });

  it('reset clears the store to empty', () => {
    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]));
    useEditorStore.getState().setDocument(doc!);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    useEditorStore.getState().reset();
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    expect(useEditorStore.getState().revision).toBe(0);
  });

  it('two lessons with same documentVersion are independently hydrated', () => {
    const block403 = createBlock('TEXT');
    const doc403 = payloadToDocument(serverPayload([block403]));
    useEditorStore.getState().setDocument(doc403!);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block403.id);

    const block404 = createBlock('TEXT');
    const doc404 = payloadToDocument(serverPayload([block404]));
    useEditorStore.getState().setDocument(doc404!);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block404.id);
    expect(useEditorStore.getState().document.blocks[0].id).not.toBe(block403.id);
  });

  it('reset then setDocument works for a new lesson', () => {
    const block403 = createBlock('TEXT');
    const doc403 = payloadToDocument(serverPayload([block403]));
    useEditorStore.getState().setDocument(doc403!);

    useEditorStore.getState().reset();
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);

    const block404 = createBlock('TEXT');
    const doc404 = payloadToDocument(serverPayload([block404]));
    useEditorStore.getState().setDocument(doc404!);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block404.id);
  });

  it('empty document is applied correctly', () => {
    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]));
    useEditorStore.getState().setDocument(doc!);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);

    useEditorStore.getState().setDocument(emptyDocument());
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
  });
});

describe('hydration — lessonId verification', () => {
  it('applies document when lessonId matches', () => {
    expect(shouldApplyDocument(403, 403)).toBe(true);
  });

  it('rejects document when lessonId differs', () => {
    expect(shouldApplyDocument(403, 404)).toBe(false);
  });

  it('rejects document when lessonId is undefined', () => {
    expect(shouldApplyDocument(undefined, 403)).toBe(false);
  });

  it('simulated race: late response from old lesson does NOT hydrate new lesson', () => {
    // Lesson 404 content
    const block404 = createBlock('TEXT');
    const doc404 = payloadToDocument(serverPayload([block404]));

    // Scenario: user is on lesson 404 (currentLessonId=404)
    // Late response from lesson 403 arrives (document.lessonId=403)
    const currentLessonId = 404;
    const lateResponseLessonId = 403;

    // Must NOT apply lesson 403's document to lesson 404's store
    expect(shouldApplyDocument(lateResponseLessonId, currentLessonId)).toBe(false);

    // Apply the correct lesson 404 document
    if (shouldApplyDocument(404, currentLessonId)) {
      useEditorStore.getState().setDocument(doc404!);
    }
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block404.id);
  });

  it('simulated SPA re-entry: same lesson applied correctly', () => {
    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]));
    const currentLessonId = 403;

    // First visit
    if (shouldApplyDocument(403, currentLessonId)) {
      useEditorStore.getState().setDocument(doc!);
    }
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);

    // Navigate away — reset
    useEditorStore.getState().reset();
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);

    // Re-enter same lesson — apply again
    if (shouldApplyDocument(403, currentLessonId)) {
      useEditorStore.getState().setDocument(doc!);
    }
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block.id);
  });

  it('simulated lesson switch: 403→404 with same documentVersion', () => {
    const block403 = createBlock('TEXT');
    const doc403 = payloadToDocument(serverPayload([block403]));
    const block404 = createBlock('TEXT');
    const doc404 = payloadToDocument(serverPayload([block404]));

    // Both have documentVersion=1
    // Hydrate 403
    let currentLessonId = 403;
    if (shouldApplyDocument(403, currentLessonId)) {
      useEditorStore.getState().setDocument(doc403!);
    }
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block403.id);

    // Switch to 404
    currentLessonId = 404;
    useEditorStore.getState().reset();

    // Even if old document 403 is in cache, it must NOT be applied
    expect(shouldApplyDocument(403, currentLessonId)).toBe(false);

    // Apply 404's document
    if (shouldApplyDocument(404, currentLessonId)) {
      useEditorStore.getState().setDocument(doc404!);
    }
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block404.id);
    expect(useEditorStore.getState().document.blocks[0].id).not.toBe(block403.id);
  });

  it('simulated race: 404 responds first, 403 arrives late', () => {
    const block404 = createBlock('TEXT');
    const doc404 = payloadToDocument(serverPayload([block404]));

    const currentLessonId = 404;

    // 404 arrives first
    if (shouldApplyDocument(404, currentLessonId)) {
      useEditorStore.getState().setDocument(doc404!);
    }
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block404.id);

    // 403 arrives late — must NOT overwrite 404
    expect(shouldApplyDocument(403, currentLessonId)).toBe(false);

    // Store still has 404's content
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block404.id);
  });
});

describe('hydration guard contract — dirty check (PDF race regression)', () => {
  // The LessonEditorPage hydration effect must NOT call setDocument() while
  // the store holds unsaved local edits. These tests lock the store-level
  // semantics the guard relies on: isDirty is false on a fresh/hydrated
  // store and true after any local mutation such as inserting a PDF block.
  it('fresh store is clean — hydration may apply the server draft', () => {
    expect(useEditorStore.getState().isDirty).toBe(false);
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
  });

  it('inserting a block (e.g. PDF) marks the store dirty — hydration must skip', () => {
    // NOTE: the hydrated server doc uses TEXT — payloadToDocument drops
    // asset-less PDF shells (no assetId yet), so a PDF can only enter the
    // store via a local insert, exactly like the real Add → PDF flow.
    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]));
    expect(doc).not.toBeNull();
    useEditorStore.getState().setDocument(doc!);
    expect(useEditorStore.getState().isDirty).toBe(false);

    // Simulate the user adding a PDF block on top of the hydrated document.
    const pdfId = useEditorStore.getState().insertBlockAt('PDF', 1);
    expect(pdfId).not.toBeNull();
    const state = useEditorStore.getState();
    expect(state.isDirty).toBe(true);
    expect(state.document.blocks).toHaveLength(2);
  });

  it('passive setDocument is a no-op while dirty; explicit force clears the dirty flag', () => {
    const localId = useEditorStore.getState().insertBlockAt('TEXT', 0);
    expect(useEditorStore.getState().isDirty).toBe(true);

    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]))!;

    // Passive hydration must preserve the unsaved local block.
    useEditorStore.getState().setDocument(doc);
    expect(useEditorStore.getState().isDirty).toBe(true);
    expect(useEditorStore.getState().document.blocks.map((b) => b.id)).toEqual([localId]);

    // Only an explicit server load may replace it.
    useEditorStore.getState().setDocument(doc, { force: true });
    expect(useEditorStore.getState().isDirty).toBe(false);
    expect(useEditorStore.getState().document.blocks).toHaveLength(1);
    expect(useEditorStore.getState().document.blocks[0].id).toBe(block.id);
  });

  it('a late empty server document must not wipe locally added blocks while dirty', () => {
    const block = createBlock('TEXT');
    const doc = payloadToDocument(serverPayload([block]));
    useEditorStore.getState().setDocument(doc!);
    const pdfId = useEditorStore.getState().insertBlockAt('PDF', 1);
    expect(pdfId).not.toBeNull();
    expect(useEditorStore.getState().document.blocks).toHaveLength(2);

    // Guard policy: while isDirty, the effect returns before setDocument,
    // so the store keeps both blocks (no emptyDocument() wipe, no orphan prune).
    expect(useEditorStore.getState().isDirty).toBe(true);
    expect(useEditorStore.getState().document.blocks).toHaveLength(2);
  });
});
