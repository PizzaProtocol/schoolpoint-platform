/**
 * One-click IMAGE flow: the palette/canvas toolbar creates an empty IMAGE
 * block and opens the native file picker immediately, so the user does not
 * need a second click inside the block.
 *
 * Browser user activation is mandatory for the native file picker: the
 * programmatic `input.click()` MUST run synchronously inside the toolbar
 * click handler. A deferred click (mount `useEffect`, `setTimeout`, promise
 * continuation) can be rejected by the browser and — worse — the editor
 * input can unmount while the OS dialog is open, losing the selected file.
 *
 * The picker input is therefore owned by this module (same contract as
 * `pdfPickRequest`): `requestImagePick` creates an ephemeral hidden input,
 * clicks it synchronously and records a per-block outcome promise. The fresh
 * block editor consumes that promise on mount — its upload path starts
 * without needing user activation.
 *
 * The legacy `consumeImagePick` single-shot boolean remains for callers/tests
 * that only need to know whether an auto-pick was requested for a block.
 */

import { IMAGE_FILE_ACCEPT } from './imageValidation';
import { openModuleOwnedFilePicker, type FilePickOutcome } from '../shared/filePickRequest';
import { useSyncExternalStore, useCallback } from 'react';

export type ImagePickOutcome = FilePickOutcome;

let pendingBlockId: string | null = null;
const pendingOutcomes = new Map<string, Promise<ImagePickOutcome>>();
/** Tracks blockIds whose image-pick outcome has already been fully processed (upload committed). Survives remounts. */
const processedBlocks = new Set<string>();
/** Version counter per blockId — incremented on every requestImagePick to trigger reactive re-subscription. */
const pickVersions = new Map<string, number>();
/** Per-block subscribers for fine-grained notifications. */
const blockSubscribers = new Map<string, Set<() => void>>();

function notify(blockId: string): void {
  const subs = blockSubscribers.get(blockId);
  if (subs) {
    for (const cb of subs) cb();
  }
}

function subscribeBlock(blockId: string, cb: () => void): () => void {
  let subs = blockSubscribers.get(blockId);
  if (!subs) {
    subs = new Set();
    blockSubscribers.set(blockId, subs);
  }
  subs.add(cb);
  return () => {
    subs!.delete(cb);
    if (subs!.size === 0) blockSubscribers.delete(blockId);
  };
}

/** Get current version for a block (0 if never requested). */
export function getImagePickVersion(blockId: string): number {
  return pickVersions.get(blockId) ?? 0;
}

/**
 * Hook: subscribe to pick-version changes for a specific block.
 * Returns the current version; component re-renders when version changes.
 */
export function useImagePickVersion(blockId: string): number {
  const getSnapshot = useCallback(() => getImagePickVersion(blockId), [blockId]);
  const subscribe = useCallback((cb: () => void) => subscribeBlock(blockId, cb), [blockId]);
  return useSyncExternalStore(subscribe, getSnapshot, () => 0);
}

/**
 * Toolbar side: open the native image picker synchronously for the freshly
 * created block. MUST be called from the user-gesture handler.
 */
export function requestImagePick(blockId: string): void {
  pendingBlockId = blockId;
  // Reset processed state for a new pick request on the same block
  processedBlocks.delete(blockId);
  pendingOutcomes.set(blockId, openModuleOwnedFilePicker({ accept: IMAGE_FILE_ACCEPT }));
  // Bump version to notify any mounted editors for this block
  pickVersions.set(blockId, (pickVersions.get(blockId) ?? 0) + 1);
  notify(blockId);
}

/**
 * Editor side (legacy single-shot flag): returns `true` once when a pick was
 * requested for this block.
 */
export function consumeImagePick(blockId: string): boolean {
  if (pendingBlockId === blockId) {
    pendingBlockId = null;
    return true;
  }
  return false;
}

/**
 * Returns the pending native-picker outcome for this block **without
 * removing it** from the map. This allows StrictMode-safe consumption:
 * the first mount can `peek`, subscribe to the promise, and the cleanup
 * (or `.finally()`) can call `clearImagePickOutcome` to release it.
 * Returns `null` when no one-click Add request was made for this block.
 */
export function peekImagePickOutcome(blockId: string): Promise<ImagePickOutcome> | null {
  return pendingOutcomes.get(blockId) ?? null;
}

/**
 * Removes and returns the pending native-picker outcome for this block.
 * Use after the outcome has been processed (or in an effect cleanup when
 * the promise is already settled) to avoid leaking the map entry.
 */
export function clearImagePickOutcome(blockId: string): Promise<ImagePickOutcome> | null {
  if (pendingBlockId === blockId) pendingBlockId = null;
  const outcome = pendingOutcomes.get(blockId) ?? null;
  if (outcome != null) pendingOutcomes.delete(blockId);
  return outcome;
}

/**
 * Marks the image-pick outcome for this block as fully processed (upload committed).
 * Subsequent mounts will skip processing even if they peek the same settled promise.
 * Call after successful `commitData({ assetId })` in `processFile`.
 */
export function markImagePickProcessed(blockId: string): void {
  processedBlocks.add(blockId);
}

/**
 * Returns `true` if the image-pick outcome for this block has already been processed.
 * Used to guard against double-processing in StrictMode or remount scenarios.
 */
export function isImagePickProcessed(blockId: string): boolean {
  return processedBlocks.has(blockId);
}

/**
 * Clears the processed mark for this block (e.g., when the block is deleted).
 * Allows a future `requestImagePick` on the same blockId to be processed normally.
 */
export function clearImagePickProcessed(blockId: string): void {
  processedBlocks.delete(blockId);
}

/**
 * Clears all pick versions (for testing only).
 */
export function clearImagePickVersions(): void {
  pickVersions.clear();
  blockSubscribers.clear();
}

/**
 * Editor side: returns the pending native-picker outcome for this block
 * exactly once (or `null` when no one-click Add request was made).
 *
 * Kept for backward compatibility with existing tests and callers.
 * Internally delegates to `clearImagePickOutcome`.
 */
export function consumeImagePickOutcome(blockId: string): Promise<ImagePickOutcome> | null {
  return clearImagePickOutcome(blockId);
}
