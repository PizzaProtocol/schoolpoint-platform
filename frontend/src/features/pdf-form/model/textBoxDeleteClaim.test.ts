import { describe, it, expect } from 'vitest';
import { claimTextBoxDelete, hasArmedTextBoxDelete } from './textBoxDeleteClaim';

/**
 * Cross-tree claim registry: window-bubble parents (ExerciseEditorPage
 * question-delete) must skip Delete while a TEXT_BOX layer armed its capture
 * interception — priority TEXT_BOX DELETE > QUESTION DELETE.
 */
describe('textBoxDeleteClaim', () => {
  it('unarmed by default', () => {
    expect(hasArmedTextBoxDelete()).toBe(false);
  });

  it('claim arms, release disarms', () => {
    const release = claimTextBoxDelete();
    expect(hasArmedTextBoxDelete()).toBe(true);
    release();
    expect(hasArmedTextBoxDelete()).toBe(false);
  });

  it('multiple layers: disarms only after the last release', () => {
    const releaseA = claimTextBoxDelete();
    const releaseB = claimTextBoxDelete();
    releaseA();
    expect(hasArmedTextBoxDelete()).toBe(true);
    releaseB();
    expect(hasArmedTextBoxDelete()).toBe(false);
  });

  it('double release is a no-op', () => {
    const release = claimTextBoxDelete();
    release();
    release();
    expect(hasArmedTextBoxDelete()).toBe(false);
  });
});
