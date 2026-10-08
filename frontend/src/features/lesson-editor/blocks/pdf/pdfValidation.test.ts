import { describe, expect, it } from 'vitest';
import {
  MAX_PDF_BYTES,
  PDF_FILE_ACCEPT,
  pdfValidationMessage,
  validatePdfFileMeta,
} from './pdfValidation';

function fileMeta(name: string, size = 1024): { name: string; type: string; size: number } {
  return { name, type: '', size };
}

describe('PDF upload validation (Phase 3)', () => {
  it('accepts a valid .pdf file', () => {
    expect(validatePdfFileMeta(fileMeta('lecture.pdf'))).toBeNull();
  });

  it('accepts uppercase extension', () => {
    expect(validatePdfFileMeta(fileMeta('Лекция.PDF'))).toBeNull();
  });

  it('rejects non-PDF files (txt/png/jpg)', () => {
    for (const name of ['notes.txt', 'scan.png', 'photo.jpg', 'doc.docx', 'sheet']) {
      expect(validatePdfFileMeta(fileMeta(name))).toEqual({ kind: 'unsupported-type' });
    }
  });

  it('rejects oversize PDFs', () => {
    const error = validatePdfFileMeta(fileMeta('big.pdf', MAX_PDF_BYTES + 1));
    expect(error).toEqual({ kind: 'oversize', maxBytes: MAX_PDF_BYTES });
  });

  it('accepts a PDF exactly at the size limit', () => {
    expect(validatePdfFileMeta(fileMeta('edge.pdf', MAX_PDF_BYTES))).toBeNull();
  });

  it('exposes a picker accept filter for PDFs', () => {
    expect(PDF_FILE_ACCEPT).toContain('.pdf');
  });

  it('produces human-readable messages', () => {
    expect(pdfValidationMessage({ kind: 'unsupported-type' })).toContain('.pdf');
    expect(pdfValidationMessage({ kind: 'oversize', maxBytes: MAX_PDF_BYTES })).toContain('50');
  });
});
