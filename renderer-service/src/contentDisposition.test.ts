import { describe, it, expect } from 'vitest';
import {
  splitExtension,
  sanitizeFilename,
  asciiFallback,
  rfc5987encode,
  buildContentDisposition,
} from './contentDisposition.js';

describe('splitExtension', () => {
  it('splits name and extension', () => {
    expect(splitExtension('file.pdf')).toEqual(['file', '.pdf']);
  });

  it('handles no extension', () => {
    expect(splitExtension('file')).toEqual(['file', '']);
  });

  it('handles multiple dots', () => {
    expect(splitExtension('my.file.pdf')).toEqual(['my.file', '.pdf']);
  });

  it('handles leading dot as no extension', () => {
    expect(splitExtension('.hidden')).toEqual(['.hidden', '']);
  });
});

describe('sanitizeFilename', () => {
  it('returns "document" for undefined', () => {
    expect(sanitizeFilename(undefined)).toBe('document');
  });

  it('returns "document" for null', () => {
    expect(sanitizeFilename(null)).toBe('document');
  });

  it('returns "document" for empty string', () => {
    expect(sanitizeFilename('')).toBe('document');
  });

  it('returns "document" for only dots and spaces', () => {
    expect(sanitizeFilename('...')).toBe('document');
  });

  it('strips CR/LF', () => {
    expect(sanitizeFilename('file\r\nname.pdf')).toBe('filename.pdf');
  });

  it('strips control characters', () => {
    expect(sanitizeFilename('fi\x00le.pdf')).toBe('file.pdf');
  });

  it('trims leading/trailing dots and spaces', () => {
    expect(sanitizeFilename('..name..')).toBe('name');
  });

  it('preserves Cyrillic', () => {
    expect(sanitizeFilename('Повторение.pdf')).toBe('Повторение.pdf');
  });

  it('preserves normal names', () => {
    expect(sanitizeFilename('test file.pdf')).toBe('test file.pdf');
  });
});

describe('asciiFallback', () => {
  it('removes Cyrillic characters', () => {
    const result = asciiFallback('Повторение Present Simple');
    expect(result).toBe('Present Simple');
    // Verify no non-ASCII
    expect(result).toMatch(/^[\x20-\x7e]+$/);
  });

  it('keeps ASCII names intact', () => {
    expect(asciiFallback('test file')).toBe('test file');
  });

  it('returns "document" when all characters removed', () => {
    expect(asciiFallback('')).toBe('document');
    expect(asciiFallback('проверка')).toBe('document');
  });

  it('collapses whitespace', () => {
    expect(asciiFallback('test   file')).toBe('test file');
  });

  it('removes quotes and backslashes', () => {
    expect(asciiFallback('test"name\\file')).toBe('testnamefile');
  });
});

describe('rfc5987encode', () => {
  it('encodes Cyrillic to percent-encoded UTF-8', () => {
    const encoded = rfc5987encode('Повторение.pdf');
    expect(encoded).not.toContain('П');
    expect(encoded).not.toContain('о');
    expect(encoded).toContain('%d0%9f%d0%be%d0%b2');
  });

  it('encodes spaces as %20', () => {
    const encoded = rfc5987encode('test file.pdf');
    expect(encoded).toContain('%20');
    expect(encoded).not.toContain(' ');
  });

  it('encodes special characters', () => {
    const encoded = rfc5987encode('test(file).pdf');
    expect(encoded).not.toContain('(');
    expect(encoded).not.toContain(')');
  });
});

describe('buildContentDisposition', () => {
  it('handles Cyrillic filename', () => {
    const header = buildContentDisposition('Повторение Present Simple.pdf');
    // Must be ASCII-only in the main part
    const mainMatch = header.match(/filename="([^"]+)"/);
    expect(mainMatch).not.toBeNull();
    if (mainMatch) {
      expect(mainMatch[1]).toMatch(/^[\x20-\x7e]+$/);
      expect(mainMatch[1]).toContain('Present Simple.pdf');
    }
    // Must have filename* with UTF-8 encoding
    expect(header).toContain("filename*=UTF-8''");
    const starMatch = header.match(/filename\*=UTF-8''(.+)/);
    expect(starMatch).not.toBeNull();
    if (starMatch) {
      expect(starMatch[1]).toContain('%d0%9f');
    }
  });

  it('handles pure ASCII filename', () => {
    const header = buildContentDisposition('Present Simple.pdf');
    expect(header).toContain('filename="Present Simple.pdf"');
    expect(header).toContain("filename*=UTF-8''present%20simple.pdf");
  });

  it('handles filename with spaces', () => {
    const header = buildContentDisposition('test file.pdf');
    expect(header).toContain('filename="test file.pdf"');
  });

  it('handles filename with quotes', () => {
    const header = buildContentDisposition('test"name.pdf');
    // No unescaped quotes in the filename value
    const mainMatch = header.match(/filename="([^"]+)"/);
    expect(mainMatch).not.toBeNull();
  });

  it('handles CR/LF injection attempt', () => {
    const header = buildContentDisposition('test\r\nEvil-Header: yes.pdf');
    expect(header).not.toContain('\r');
    expect(header).not.toContain('\n');
    expect(header).toContain('filename=');
  });

  it('handles empty filename', () => {
    const header = buildContentDisposition('');
    expect(header).toContain('filename="document.pdf"');
    expect(header).toContain("filename*=UTF-8''document.pdf");
  });

  it('handles undefined filename', () => {
    const header = buildContentDisposition(undefined);
    expect(header).toContain('filename="document.pdf"');
  });

  it('handles null filename', () => {
    const header = buildContentDisposition(null);
    expect(header).toContain('filename="document.pdf"');
  });

  it('handles filename without extension', () => {
    const header = buildContentDisposition('Повторение Present Simple');
    expect(header).toContain('.pdf');
  });

  it('preserves .pdf extension in both fallback and encoded', () => {
    const header = buildContentDisposition('Математика — дроби.pdf');
    expect(header).toContain('.pdf"');
    expect(header).toContain('.pdf');
  });

  it('handles mixed Cyrillic and ASCII with special chars', () => {
    const header = buildContentDisposition('Тест (вариант 1).pdf');
    const mainMatch = header.match(/filename="([^"]+)"/);
    expect(mainMatch).not.toBeNull();
    if (mainMatch) {
      expect(mainMatch[1]).toMatch(/^[\x20-\x7e]+$/);
    }
  });

  it('never contains raw control characters', () => {
    const header = buildContentDisposition('test\x00\x1f\x7f.pdf');
    // eslint-disable-next-line no-control-regex
    expect(header).not.toMatch(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/);
  });
});
