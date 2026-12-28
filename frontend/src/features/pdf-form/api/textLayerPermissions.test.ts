import { describe, it, expect } from 'vitest';
import { canFetchTextLayer, hasExerciseEditPermission } from './textLayerPermissions';

describe('canFetchTextLayer — /api/detect-text permission gate', () => {
  const editAuth = { isSystemAdmin: false, user: { permissions: ['EXERCISE_EDIT'] } };
  const viewAuth = { isSystemAdmin: false, user: { permissions: ['EXERCISE_VIEW'] } };

  it('allows authoring context with EXERCISE_EDIT (or SYSTEM_ADMIN)', () => {
    expect(canFetchTextLayer({ auth: editAuth })).toBe(true);
    expect(canFetchTextLayer({ auth: { isSystemAdmin: true, user: { permissions: [] } } })).toBe(true);
  });

  it('blocks without EXERCISE_EDIT and when auth is unknown/absent', () => {
    expect(canFetchTextLayer({ auth: viewAuth })).toBe(false);
    expect(canFetchTextLayer({ auth: null })).toBe(false);
    expect(hasExerciseEditPermission(viewAuth)).toBe(false);
  });

  it('blocks read-only and STUDENT/TEACHER preview roles', () => {
    expect(canFetchTextLayer({ auth: editAuth, readOnly: true })).toBe(false);
    expect(canFetchTextLayer({ auth: editAuth, previewRole: 'STUDENT' })).toBe(false);
    expect(canFetchTextLayer({ auth: editAuth, previewRole: 'TEACHER' })).toBe(false);
    expect(canFetchTextLayer({ auth: editAuth, previewRole: 'CONTENT_MANAGER' })).toBe(true);
  });
});
