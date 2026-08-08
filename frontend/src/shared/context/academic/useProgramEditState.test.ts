import { describe, expect, it } from 'vitest';
import { getProgramEditState } from './useProgramEditState';

describe('getProgramEditState (ADR-014 Copy-on-Write)', () => {
  it('DRAFT: полное редактирование', () => {
    const state = getProgramEditState('DRAFT');
    expect(state).toEqual({
      status: 'DRAFT',
      readOnly: false,
      canEditMetadata: true,
      canEditStructure: true,
      canPublish: true,
      canCreateDraft: false,
      canArchive: true,
      canDelete: true,
      canRestore: false,
    });
  });

  it('PUBLISHED: read-only, метаданные и архивация доступны, создание черновика разрешено', () => {
    const state = getProgramEditState('PUBLISHED');
    expect(state.readOnly).toBe(true);
    expect(state.canEditStructure).toBe(false);
    expect(state.canPublish).toBe(false);
    expect(state.canDelete).toBe(false);
    expect(state.canEditMetadata).toBe(true);
    expect(state.canCreateDraft).toBe(true);
    expect(state.canArchive).toBe(true);
  });

  it('ARCHIVED: только просмотр', () => {
    const state = getProgramEditState('ARCHIVED');
    expect(state.readOnly).toBe(true);
    expect(state.canEditMetadata).toBe(false);
    expect(state.canEditStructure).toBe(false);
    expect(state.canPublish).toBe(false);
    expect(state.canCreateDraft).toBe(false);
    expect(state.canArchive).toBe(false);
    expect(state.canDelete).toBe(true);
    expect(state.canRestore).toBe(true);
  });
});