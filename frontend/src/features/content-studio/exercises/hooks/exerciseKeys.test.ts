import { describe, it, expect } from 'vitest';
import { exerciseKeys } from './exerciseKeys';

describe('exerciseKeys.list', () => {
  it('включает страницу и размер в ключ', () => {
    const first = exerciseKeys.list({ status: 'PUBLISHED' }, 0, 20);
    const second = exerciseKeys.list({ status: 'PUBLISHED' }, 1, 20);

    expect(first).not.toEqual(second);
  });

  it('различает размеры страницы при прочих равных', () => {
    const small = exerciseKeys.list({ status: 'PUBLISHED' }, 0, 20);
    const large = exerciseKeys.list({ status: 'PUBLISHED' }, 0, 50);

    expect(small).not.toEqual(large);
  });

  it('одинаковые аргументы дают одинаковый ключ', () => {
    const filters = { search: 'Present Simple', status: 'PUBLISHED' };

    expect(exerciseKeys.list(filters, 0, 20)).toEqual(exerciseKeys.list(filters, 0, 20));
  });

  it('остаётся внутри пространства lists() для инвалидации', () => {
    const key = exerciseKeys.list({ status: 'PUBLISHED' }, 0, 20);
    const lists = exerciseKeys.lists();

    expect(key.slice(0, lists.length)).toEqual([...lists]);
  });
});
