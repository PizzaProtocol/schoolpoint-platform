import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { PDF_FILE_ACCEPT } from './pdfValidation';
import { consumePdfPick, requestPdfPick } from './pdfPickRequest';

function moduleInputs(): HTMLInputElement[] {
  return Array.from(document.body.querySelectorAll(':scope > input[type="file"]')) as HTMLInputElement[];
}

/**
 * `fireEvent.cancel` is not implemented by this testing-library version, so
 * the native `cancel` event is dispatched directly — exactly what the
 * browser fires on the input when the dialog is dismissed.
 */
function dispatchPickerCancel(input: HTMLInputElement): void {
  fireEvent(input, new Event('cancel'));
}

afterEach(() => {
  // Every request in these tests is settled (change/cancel), which removes
  // its ephemeral input. This guards against cross-test leakage if a test
  // fails before settling.
  for (const input of moduleInputs()) input.remove();
  vi.restoreAllMocks();
});

describe('pdfPickRequest — synchronous toolbar→editor handoff (one-click flow)', () => {
  it('opens the native picker synchronously inside the request call (user activation)', () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick('block-a');
    // No render, no effect, no timer: the click already happened.
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(moduleInputs()).toHaveLength(1);
    // Settle so nothing leaks.
    dispatchPickerCancel(moduleInputs()[0]!);
  });

  it('creates an accept-restricted ephemeral input that is removed after settle', () => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick('block-a');
    const [input] = moduleInputs();
    expect(input?.getAttribute('accept')).toBe(PDF_FILE_ACCEPT);
    dispatchPickerCancel(input!);
    expect(moduleInputs()).toHaveLength(0);
  });

  it('delivers the chosen file to the matching block only, single-shot', async () => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick('block-a');
    const file = new File(['%PDF-1.4'], 'lecture.pdf', { type: 'application/pdf' });
    fireEvent.change(moduleInputs()[0]!, { target: { files: [file] } });

    // Wrong block sees nothing.
    expect(consumePdfPick('block-b')).toBeNull();
    const outcome = consumePdfPick('block-a');
    expect(outcome).not.toBeNull();
    await expect(outcome!).resolves.toEqual({ status: 'file', file });
    // Second consume finds nothing.
    expect(consumePdfPick('block-a')).toBeNull();
  });

  it('reports cancel when the native dialog is dismissed', async () => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick('block-a');
    dispatchPickerCancel(moduleInputs()[0]!);

    const outcome = consumePdfPick('block-a');
    await expect(outcome!).resolves.toEqual({ status: 'cancelled' });
  });

  it('treats an empty change (dismiss reported as change) as cancel', async () => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick('block-a');
    fireEvent.change(moduleInputs()[0]!, { target: { files: [] } });

    const outcome = consumePdfPick('block-a');
    await expect(outcome!).resolves.toEqual({ status: 'cancelled' });
  });

  it('two rapid Add → PDF clicks open one picker per request (no shared stale flag)', () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    requestPdfPick('block-a');
    requestPdfPick('block-b');
    // Each request owns its dialog: no last-wins clobbering, no stale leak.
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(moduleInputs()).toHaveLength(2);

    // Outcomes stay keyed per block.
    dispatchPickerCancel(moduleInputs()[0]!);
    const file = new File(['%PDF-1.4'], 'b.pdf', { type: 'application/pdf' });
    fireEvent.change(moduleInputs()[0]!, { target: { files: [file] } });
    expect(consumePdfPick('block-a')).not.toBeNull();
    expect(consumePdfPick('block-b')).not.toBeNull();
  });

  it('returns null when no pick was requested (reload, committed, duplicated block)', () => {
    expect(consumePdfPick('block-c')).toBeNull();
  });
});
