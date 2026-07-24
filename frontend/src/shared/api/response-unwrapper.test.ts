import { describe, it, expect } from 'vitest';
import { tryUnwrap } from './response-unwrapper';

const userPayload = {
  id: 1,
  username: 'admin',
  primaryRole: 'SYSTEM_ADMIN',
  roles: ['SYSTEM_ADMIN'],
  availableWorkspaces: ['system'],
};

describe('tryUnwrap', () => {
  const cases: Array<{ label: string; envelope: Record<string, unknown> }> = [
    { label: '{ data: {...} }', envelope: { data: userPayload } },
    { label: '{ user: {...} }', envelope: { user: userPayload } },
    { label: '{ payload: {...} }', envelope: { payload: userPayload } },
    { label: '{ result: {...} }', envelope: { result: userPayload } },
    { label: '{ body: {...} }', envelope: { body: userPayload } },
  ];

  for (const { label, envelope } of cases) {
    it(`unwraps ${label} into the user entity`, () => {
      expect(tryUnwrap(envelope)).toEqual(userPayload);
    });
  }

  it('does NOT unwrap the login shape { accessToken, user, ... }', () => {
    const loginEnvelope = {
      accessToken: 'tok-123',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: { id: 1, username: 'admin' },
    };
    expect(tryUnwrap(loginEnvelope)).toEqual(loginEnvelope);
  });

  it('does NOT unwrap when no entity fields are present (returns as-is)', () => {
    const notAnEnvelope = { foo: 'bar', count: 42 };
    expect(tryUnwrap(notAnEnvelope)).toEqual(notAnEnvelope);
  });

  it('returns null as-is', () => {
    expect(tryUnwrap(null)).toBeNull();
  });

  it('returns a string as-is', () => {
    expect(tryUnwrap('hello')).toBe('hello');
  });

  it('returns an array as-is', () => {
    const arr = [1, 2, 3];
    expect(tryUnwrap(arr)).toBe(arr);
  });

  it('does NOT unwrap when the response already has an id at the top', () => {
    const alreadyEntity = { id: 5, name: 'direct', extra: true };
    expect(tryUnwrap(alreadyEntity)).toEqual(alreadyEntity);
  });
});