import { describe, it, expect } from 'vitest';
import { claimFieldDelete, hasArmedFieldDelete } from './fieldDeleteClaim';

/**
 * Cross-tree claim registry: window-bubble parents (ExerciseEditorPage
 * question-delete) must skip Delete/Backspace while a DESIGN surface armed
 * its field Delete interception — priority FIELD DELETE > QUESTION DELETE.
 * Otherwise one keypress deletes the field AND opens "Удалить вопрос".
 */
describe('fieldDeleteClaim', () => {
  it('unarmed by default', () => {
    expect(hasArmedFieldDelete()).toBe(false);
  });

  it('claim arms, release disarms', () => {
    const release = claimFieldDelete();
    expect(hasArmedFieldDelete()).toBe(true);
    release();
    expect(hasArmedFieldDelete()).toBe(false);
  });

  it('multiple surfaces: disarms only after the last release', () => {
    const releaseA = claimFieldDelete();
    const releaseB = claimFieldDelete();
    releaseA();
    expect(hasArmedFieldDelete()).toBe(true);
    releaseB();
    expect(hasArmedFieldDelete()).toBe(false);
  });

  it('double release is a no-op', () => {
    const release = claimFieldDelete();
    release();
    release();
    expect(hasArmedFieldDelete()).toBe(false);
  });
});
