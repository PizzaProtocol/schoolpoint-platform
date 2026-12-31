import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { StickyAudioHeader } from './StickyAudioHeader';

vi.mock('./SchoolPointAudioPlayer', () => ({
  SchoolPointAudioPlayer: ({ assetUuid, title }: { assetUuid: string; title?: string }) => (
    <div data-testid="sticky-audio-player" data-asset-uuid={assetUuid}>
      {title ?? assetUuid}
    </div>
  ),
}));

describe('StickyAudioHeader', () => {
  it('renders a sticky, playable header for an attached asset in read-only mode without edit controls', () => {
    render(<StickyAudioHeader assetUuid="11111111-1111-1111-1111-111111111111" title="Track" readOnly />);
    const header = screen.getByTestId('sticky-audio-header');
    expect(header).toHaveStyle({ position: 'sticky', top: '0px' });
    expect(screen.getByTestId('sticky-audio-player')).toHaveAttribute(
      'data-asset-uuid',
      '11111111-1111-1111-1111-111111111111',
    );
    expect(screen.queryByRole('button', { name: /Выбрать существующее аудио/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Загрузить с компьютера/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Удалить аудио/i })).toBeNull();
  });

  it('renders nothing in read-only mode without audio', () => {
    const { container } = render(<StickyAudioHeader readOnly />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers pick/upload controls in edit mode and invokes callbacks', () => {
    const onPick = vi.fn();
    const onUpload = vi.fn();
    render(<StickyAudioHeader onPick={onPick} onUpload={onUpload} />);
    fireEvent.click(screen.getByRole('button', { name: /Выбрать существующее аудио/i }));
    fireEvent.click(screen.getByRole('button', { name: /Загрузить с компьютера/i }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onUpload).toHaveBeenCalledTimes(1);
  });
});
