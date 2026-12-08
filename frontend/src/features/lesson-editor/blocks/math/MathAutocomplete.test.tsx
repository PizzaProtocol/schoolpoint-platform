import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { autocompleteMathCommands } from './mathCommands';
import { MathAutocomplete, MATH_AUTOCOMPLETE_LISTBOX_ID } from './MathAutocomplete';

vi.mock('./MathCommandHelp', () => ({
  CommandPreview: ({ latex }: { latex: string }) => <span>{latex}</span>,
}));

const initialViewport = { width: window.innerWidth, height: window.innerHeight };

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  };
}

function createAnchor(): HTMLDivElement {
  const anchor = document.createElement('div');
  anchor.tabIndex = 0;
  anchor.dataset.testAnchor = 'true';
  document.body.append(anchor);
  return anchor;
}

function mockElementRects(
  anchor: HTMLElement,
  getAnchorRect: () => DOMRect,
  panelRect = makeRect(0, 0, 300, 160),
): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this === anchor) return getAnchorRect();
    if (this.id === MATH_AUTOCOMPLETE_LISTBOX_ID) return panelRect;
    return makeRect(0, 0, 0, 0);
  });
}

afterEach(() => {
  cleanup();
  document.querySelectorAll('[data-test-anchor="true"]').forEach((element) => element.remove());
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: initialViewport.width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: initialViewport.height });
  vi.restoreAllMocks();
});

describe('MathAutocomplete', () => {
  it('renders the command list and marks the selected option', () => {
    const anchor = createAnchor();
    render(
      <MathAutocomplete
        open
        items={autocompleteMathCommands('')}
        selectedIndex={2}
        anchorEl={anchor}
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(8);
    expect(screen.getByRole('option', { selected: true })).toHaveAttribute(
      'id',
      'math-autocomplete-option-2',
    );
  });

  it('does not render suggestions when closed', () => {
    const anchor = createAnchor();
    render(
      <MathAutocomplete
        open={false}
        items={autocompleteMathCommands('')}
        selectedIndex={0}
        anchorEl={anchor}
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('picks an option without moving focus from the anchor', () => {
    const anchor = createAnchor();
    const onPick = vi.fn();
    render(
      <MathAutocomplete
        open
        items={autocompleteMathCommands('')}
        selectedIndex={0}
        anchorEl={anchor}
        onPick={onPick}
        onClose={vi.fn()}
      />,
    );
    anchor.focus();
    const option = screen.getAllByRole('option')[1];

    fireEvent.mouseDown(option);
    fireEvent.click(option);

    expect(onPick).toHaveBeenCalledWith(1);
    expect(document.activeElement).toBe(anchor);
  });

  it('closes on an outside pointer press but not on the anchor or list', () => {
    const anchor = createAnchor();
    const onClose = vi.fn();
    render(
      <MathAutocomplete
        open
        items={autocompleteMathCommands('')}
        selectedIndex={0}
        anchorEl={anchor}
        onPick={vi.fn()}
        onClose={onClose}
      />,
    );

    fireEvent.pointerDown(anchor);
    fireEvent.pointerDown(screen.getByRole('listbox'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('positions below the anchor and clamps to the viewport edges', () => {
    const anchor = createAnchor();
    mockElementRects(anchor, () => makeRect(900, 100, 40, 24));
    render(
      <MathAutocomplete
        open
        items={autocompleteMathCommands('')}
        selectedIndex={0}
        anchorEl={anchor}
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const listbox = screen.getByRole('listbox');
    expect(listbox).toHaveStyle({ position: 'fixed', top: '128px', left: '716px' });
  });

  it('positions above the anchor when there is not enough room below', () => {
    const anchor = createAnchor();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 });
    mockElementRects(anchor, () => makeRect(100, 500, 300, 24));

    render(
      <MathAutocomplete
        open
        items={autocompleteMathCommands('')}
        selectedIndex={0}
        anchorEl={anchor}
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('listbox')).toHaveStyle({ top: '336px', left: '100px' });
  });

  it('repositions after scrolling and viewport resize', () => {
    const anchor = createAnchor();
    let anchorRect = makeRect(100, 100, 300, 24);
    mockElementRects(anchor, () => anchorRect);
    render(
      <MathAutocomplete
        open
        items={autocompleteMathCommands('')}
        selectedIndex={0}
        anchorEl={anchor}
        onPick={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const listbox = screen.getByRole('listbox');
    expect(listbox).toHaveStyle({ top: '128px' });

    anchorRect = makeRect(120, 200, 300, 24);
    fireEvent.scroll(window);
    expect(listbox).toHaveStyle({ top: '228px', left: '120px' });

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 200 });
    fireEvent.resize(window);
    expect(listbox).toHaveStyle({ left: '8px' });
  });
});
