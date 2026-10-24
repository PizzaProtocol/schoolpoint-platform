import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LESSON_BLOCK_TYPES } from '../model/types';
import { getRegisteredDefinitions } from './index';

/**
 * Single source of truth for backend block types: the Java `BlockType` enum
 * (mirror of LESSON_DOCUMENT_RFC v3). The test parses it directly so no
 * third hand-maintained list exists; adding a type in the backend without
 * syncing the frontend (or vice versa) fails here.
 */
const BLOCK_TYPE_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../../../backend/src/main/java/ru/ildar/schoolpoint/education/domain/document/BlockType.java',
);

function parseBlockTypeEnum(
  javaSource: string,
): { members: readonly string[]; disabled: ReadonlySet<string> } {
  const bodyStart = javaSource.indexOf('enum BlockType {');
  if (bodyStart === -1) {
    throw new Error(`Cannot find "enum BlockType" in ${BLOCK_TYPE_FILE}`);
  }
  const bodyEnd = javaSource.indexOf('}', bodyStart);
  const body = javaSource.slice(bodyStart, bodyEnd);
  const members: string[] = [];
  const disabled = new Set<string>();
  let pendingComment = '';
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (line === '') continue;
    if (line.startsWith('/**') || line.startsWith('//') || line.startsWith('*')) {
      pendingComment = line;
      continue;
    }
    const member = line.replace(/,$/, '').trim();
    if (/^[A-Z][A-Z0-9_]*$/.test(member)) {
      members.push(member);
      if (pendingComment.includes('disabled')) {
        disabled.add(member);
      }
      pendingComment = '';
    }
  }
  return { members, disabled };
}

describe('backend/frontend block registry parity', () => {
  it('backend BlockType enum exists and parses', () => {
    const source = readFileSync(BLOCK_TYPE_FILE, 'utf8');
    const { members, disabled } = parseBlockTypeEnum(source);

    expect(members.length).toBeGreaterThan(0);
    expect(disabled.size).toBeGreaterThan(0);
  });

  it('frontend closed union === backend enum (no silent desync)', () => {
    const source = readFileSync(BLOCK_TYPE_FILE, 'utf8');
    const { members } = parseBlockTypeEnum(source);

    expect(LESSON_BLOCK_TYPES).toEqual(members);
  });

  it('every active backend type has a frontend definition and vice versa', () => {
    const source = readFileSync(BLOCK_TYPE_FILE, 'utf8');
    const { members, disabled } = parseBlockTypeEnum(source);

    const activeBackend = members.filter((type) => !disabled.has(type));
    const registeredFrontend = getRegisteredDefinitions().map((d) => d.type);

    expect(registeredFrontend).toEqual(activeBackend);
  });

  it('backend-disabled types are never registered on the frontend', () => {
    const source = readFileSync(BLOCK_TYPE_FILE, 'utf8');
    const { disabled } = parseBlockTypeEnum(source);
    const registeredFrontend = new Set<string>(getRegisteredDefinitions().map((d) => d.type));

    for (const type of disabled) {
      expect(registeredFrontend.has(type), `${type} is disabled in the backend`).toBe(false);
    }
  });
});