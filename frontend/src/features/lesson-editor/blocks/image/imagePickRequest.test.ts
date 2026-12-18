import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { 
  consumeImagePick, 
  requestImagePick, 
  peekImagePickOutcome, 
  clearImagePickOutcome, 
  consumeImagePickOutcome,
  markImagePickProcessed,
  isImagePickProcessed,
  clearImagePickProcessed,
  getImagePickVersion,
  useImagePickVersion,
  clearImagePickVersions,
} from './imagePickRequest';
import { PICKER_FOCUS_FALLBACK_MS } from '../shared/filePickRequest';

describe('imagePickRequest', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearImagePickVersions();
  });

  afterEach(() => {
    vi.useRealTimers();
    // Clean up any leftover inputs
    for (const input of document.body.querySelectorAll(':scope > input[type="file"]')) {
      input.remove();
    }
    // Clear processed state
    clearImagePickProcessed('block-a');
    clearImagePickProcessed('block-b');
    clearImagePickProcessed('block-x');
    clearImagePickProcessed('block-y');
    clearImagePickProcessed('block-z');
    clearImagePickProcessed('test-block');
    clearImagePickProcessed('block-c');
    clearImagePickProcessed('block-u');
  });

  it('is consumed once by the matching block only', () => {
    requestImagePick('block-a');
    expect(consumeImagePick('block-b')).toBe(false);
    expect(consumeImagePick('block-a')).toBe(true);
    expect(consumeImagePick('block-a')).toBe(false);
  });

  it('is replaced by a newer request', () => {
    requestImagePick('block-a');
    requestImagePick('block-b');
    expect(consumeImagePick('block-a')).toBe(false);
    expect(consumeImagePick('block-b')).toBe(true);
  });

  it('peekImagePickOutcome returns the promise without consuming it', () => {
    requestImagePick('block-a');
    const outcome1 = peekImagePickOutcome('block-a');
    const outcome2 = peekImagePickOutcome('block-a');
    expect(outcome1).toBe(outcome2);
    expect(outcome1).not.toBeNull();
    // Still there after peek
    expect(peekImagePickOutcome('block-a')).toBe(outcome1);
  });

  it('clearImagePickOutcome consumes the promise', () => {
    requestImagePick('block-a');
    const outcome = peekImagePickOutcome('block-a');
    expect(outcome).not.toBeNull();
    const cleared = clearImagePickOutcome('block-a');
    expect(cleared).toBe(outcome);
    expect(peekImagePickOutcome('block-a')).toBeNull();
    expect(clearImagePickOutcome('block-a')).toBeNull();
  });

  it('consumeImagePickOutcome delegates to clearImagePickOutcome for backward compatibility', () => {
    requestImagePick('block-a');
    const outcome = consumeImagePickOutcome('block-a');
    expect(outcome).not.toBeNull();
    expect(consumeImagePickOutcome('block-a')).toBeNull();
  });

  it('resolves to cancelled when user closes dialog without selecting (focus fallback)', async () => {
    requestImagePick('block-a');
    const outcome = peekImagePickOutcome('block-a');
    expect(outcome).not.toBeNull();

    // Simulate window focus returning (user closed dialog)
    // The focus listener fires with a delay of PICKER_FOCUS_FALLBACK_MS
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(PICKER_FOCUS_FALLBACK_MS + 100); // process the setTimeout callback

    await expect(outcome).resolves.toEqual({ status: 'cancelled' });
    // Input should be removed from DOM
    expect(document.body.querySelector(':scope > input[type="file"]')).toBeNull();
    // Outcome still in map until explicitly cleared (peek returns settled promise)
    const peeked = peekImagePickOutcome('block-a');
    expect(peeked).not.toBeNull();
    await expect(peeked).resolves.toEqual({ status: 'cancelled' });
    // Now clear it
    clearImagePickOutcome('block-a');
    expect(peekImagePickOutcome('block-a')).toBeNull();
  }, 10000);

  it('does not resolve cancelled if change event fires before focus fallback', async () => {
    requestImagePick('block-a');
    const outcome = peekImagePickOutcome('block-a');
    expect(outcome).not.toBeNull();

    // Simulate file selection (change event)
    const input = document.body.querySelector(':scope > input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    const file = new File(['test'], 'test.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));

    await expect(outcome).resolves.toEqual({ status: 'file', file });
    // Input should be removed from DOM
    expect(document.body.querySelector(':scope > input[type="file"]')).toBeNull();
  });

  // ===== NEW TESTS for processed tracking =====

  it('markImagePickProcessed and isImagePickProcessed work', () => {
    expect(isImagePickProcessed('block-x')).toBe(false);
    markImagePickProcessed('block-x');
    expect(isImagePickProcessed('block-x')).toBe(true);
    clearImagePickProcessed('block-x');
    expect(isImagePickProcessed('block-x')).toBe(false);
  });

  it('requestImagePick clears processed state for the block (new pick = fresh start)', () => {
    markImagePickProcessed('block-y');
    expect(isImagePickProcessed('block-y')).toBe(true);
    requestImagePick('block-y');
    // New pick request should reset processed state so the new outcome can be processed
    expect(isImagePickProcessed('block-y')).toBe(false);
  });

  it('clearImagePickOutcome does not affect processed state (only requestImagePick resets it)', () => {
    // First mark as processed
    markImagePickProcessed('block-z');
    // Then request a new pick (which clears processed state)
    requestImagePick('block-z');
    // Now re-mark as processed to simulate processing the new pick
    markImagePickProcessed('block-z');
    const outcome = peekImagePickOutcome('block-z');
    expect(outcome).not.toBeNull();
    clearImagePickOutcome('block-z');
    // Processed state should remain - only requestImagePick clears it
    expect(isImagePickProcessed('block-z')).toBe(true);
  });

  it('clearImagePickProcessed clears processed state', () => {
    markImagePickProcessed('block-x');
    expect(isImagePickProcessed('block-x')).toBe(true);
    clearImagePickProcessed('block-x');
    expect(isImagePickProcessed('block-x')).toBe(false);
  });

  // ===== NEW TESTS for useImagePickVersion =====

  it('getImagePickVersion returns version and updates on requestImagePick', () => {
    expect(getImagePickVersion('test-block')).toBe(0);
    requestImagePick('test-block');
    expect(getImagePickVersion('test-block')).toBe(1);
    requestImagePick('test-block');
    expect(getImagePickVersion('test-block')).toBe(2);
  });

  it('useImagePickVersion for different blocks are independent (per-block notification)', () => {
    expect(getImagePickVersion('block-a')).toBe(0);
    expect(getImagePickVersion('block-b')).toBe(0);
    
    requestImagePick('block-a');
    expect(getImagePickVersion('block-a')).toBe(1);
    expect(getImagePickVersion('block-b')).toBe(0); // unchanged
    
    requestImagePick('block-b');
    expect(getImagePickVersion('block-a')).toBe(1); // unchanged
    expect(getImagePickVersion('block-b')).toBe(1);
  });

  it('clearImagePickOutcome does not affect version', () => {
    requestImagePick('block-c');
    expect(getImagePickVersion('block-c')).toBe(1);
    
    clearImagePickOutcome('block-c');
    // Version should remain (only requestImagePick increments it)
    expect(getImagePickVersion('block-c')).toBe(1);
  });
});
