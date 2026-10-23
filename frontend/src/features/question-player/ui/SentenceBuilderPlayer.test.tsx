import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SentenceBuilderPlayer } from './SentenceBuilderPlayer';
import type { SentenceToken } from '@/entities/question/model/types';

const tokens: SentenceToken[] = [
  { id: 't1', text: 'Альфа' },
  { id: 't2', text: 'Бета' },
  { id: 't3', text: 'Гамма' },
];

function bankOrder(): string[] {
  return screen.getAllByTestId(/^sentence-bank-token-/).map((el) =>
    (el.getAttribute('data-testid') ?? '').replace('sentence-bank-token-', ''),
  );
}

describe('SentenceBuilderPlayer — authored presentation order', () => {
  it('keeps the given order when shuffle is disabled', () => {
    render(<SentenceBuilderPlayer tokens={tokens} shuffle={false} />);

    expect(bankOrder()).toEqual(['t1', 't2', 't3']);
  });

  it('restores the authored order after Сбросить', () => {
    render(<SentenceBuilderPlayer tokens={tokens} shuffle={false} />);

    fireEvent.click(screen.getByTestId('sentence-bank-token-t1'));
    expect(bankOrder()).toEqual(['t2', 't3']);

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }));
    expect(bankOrder()).toEqual(['t1', 't2', 't3']);
  });

  it('keeps the legacy random order by default', () => {
    render(<SentenceBuilderPlayer tokens={tokens} />);

    // shuffleTokens guarantees a different order for 2+ tokens.
    expect(bankOrder()).not.toEqual(['t1', 't2', 't3']);
    expect([...bankOrder()].sort()).toEqual(['t1', 't2', 't3']);
  });

  it('supports a single token without shuffling', () => {
    render(<SentenceBuilderPlayer tokens={[{ id: 't1', text: 'Привет' }]} />);

    expect(screen.getByTestId('sentence-bank-token-t1')).toBeInTheDocument();
  });
});
