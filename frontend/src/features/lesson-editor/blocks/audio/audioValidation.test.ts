import { describe, expect, it } from 'vitest';
import {
  AUDIO_ACCEPTED_EXTENSIONS,
  AUDIO_FILE_ACCEPT,
  MAX_AUDIO_BYTES,
  audioValidationMessage,
  validateAudioFileMeta,
} from './audioValidation';

/**
 * Frontend side of the SchoolPoint audio-format contract.
 *
 * The backend side (extension allowlist + magic bytes + 50 MB) lives in
 * `FileTypePolicy` and is covered by `FileTypePolicyAudioTest`. These tests
 * pin the frontend side to the SAME five formats and assert the structural
 * invariant: every accepted extension is selectable in the picker and named
 * in the user-facing message, so picker and validation can never diverge.
 */

function meta(name: string, size = 1024): { name: string; type: string; size: number } {
  return { name, type: '', size };
}

describe('audio format contract — picker/validation allowlist', () => {
  it('covers exactly the backend-supported set (mp3/wav/ogg/m4a/weba)', () => {
    expect([...AUDIO_ACCEPTED_EXTENSIONS]).toEqual(['mp3', 'wav', 'ogg', 'm4a', 'weba']);
  });

  it('accepts each supported extension (lowercase)', () => {
    for (const extension of AUDIO_ACCEPTED_EXTENSIONS) {
      expect(validateAudioFileMeta(meta(`track.${extension}`))).toBeNull();
    }
  });

  it('accepts uppercase extensions (macOS/Windows users)', () => {
    expect(validateAudioFileMeta(meta('In the Elevator.MP3'))).toBeNull();
    expect(validateAudioFileMeta(meta('TAKE.WAV'))).toBeNull();
  });

  it('accepts multi-dot and unicode filenames by their final extension', () => {
    expect(validateAudioFileMeta(meta('my.voice.memo.v2.mp3'))).toBeNull();
    expect(validateAudioFileMeta(meta('лекция 1.m4a'))).toBeNull();
  });

  it('rejects unsupported, missing, and empty extensions', () => {
    expect(validateAudioFileMeta(meta('notes.txt'))).toEqual({ kind: 'unsupported-type' });
    expect(validateAudioFileMeta(meta('movie.webm'))).toEqual({ kind: 'unsupported-type' });
    expect(validateAudioFileMeta(meta('movie.mp4'))).toEqual({ kind: 'unsupported-type' });
    expect(validateAudioFileMeta(meta('noextension'))).toEqual({ kind: 'unsupported-type' });
    expect(validateAudioFileMeta(meta('trailingdot.'))).toEqual({ kind: 'unsupported-type' });
    expect(validateAudioFileMeta(meta('audio.aac'))).toEqual({ kind: 'unsupported-type' });
    expect(validateAudioFileMeta(meta('audio.flac'))).toEqual({ kind: 'unsupported-type' });
  });

  it('enforces the 50 MB limit (boundary inclusive)', () => {
    expect(MAX_AUDIO_BYTES).toBe(50 * 1024 * 1024);
    expect(validateAudioFileMeta(meta('track.mp3', MAX_AUDIO_BYTES))).toBeNull();
    expect(validateAudioFileMeta(meta('track.mp3', MAX_AUDIO_BYTES + 1))).toEqual({
      kind: 'oversize',
      maxBytes: MAX_AUDIO_BYTES,
    });
  });

  it('exposes every accepted extension in the file-picker accept string', () => {
    const parts = AUDIO_FILE_ACCEPT.split(',');
    for (const extension of AUDIO_ACCEPTED_EXTENSIONS) {
      expect(parts).toContain(`.${extension}`);
    }
  });

  it('names every accepted format in the user-facing message', () => {
    const message = audioValidationMessage({ kind: 'unsupported-type' });
    for (const extension of AUDIO_ACCEPTED_EXTENSIONS) {
      expect(message).toContain(extension.toUpperCase());
    }
  });
});
