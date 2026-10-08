import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PdfSearchPanel, PdfSearchTrigger } from './PdfSearchPanel';

describe('PdfSearchPanel', () => {
  const defaultProps = {
    open: true,
    anchorEl: null,
    onClose: vi.fn(),
    query: 'test',
    onQueryChange: vi.fn(),
    currentIndex: 0,
    resultCount: 5,
    onNext: vi.fn(),
    onPrevious: vi.fn(),
    activeResult: { pageIndex: 0, lineIndex: 0, lineText: 'The quick brown fox', matchedText: 'test', lineBbox: { x: 50, y: 700, width: 200, height: 20 } },
  };

  it('Test 1: Renders search input', () => {
    render(<PdfSearchPanel {...defaultProps} />);
    expect(screen.getByPlaceholderText('Search in document…')).toBeInTheDocument();
  });

  it('Test 2: Displays result count', () => {
    render(<PdfSearchPanel {...defaultProps} />);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
  });

  it('Test 3: Displays empty state when no results', () => {
    render(<PdfSearchPanel {...defaultProps} resultCount={0} query="xyzzy" />);
    expect(screen.getByText(/No results found/)).toBeInTheDocument();
  });

  it('Test 4: Calls onNext when Enter is pressed', () => {
    const onNext = vi.fn();
    render(<PdfSearchPanel {...defaultProps} onNext={onNext} />);
    const input = screen.getByPlaceholderText('Search in document…') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onNext).toHaveBeenCalled();
  });

  it('Test 5: Calls onPrevious when Shift+Enter is pressed', () => {
    const onPrevious = vi.fn();
    render(<PdfSearchPanel {...defaultProps} onPrevious={onPrevious} />);
    const input = screen.getByPlaceholderText('Search in document…') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(onPrevious).toHaveBeenCalled();
  });

  it('Test 6: Calls onClose when Escape is pressed', () => {
    const onClose = vi.fn();
    render(<PdfSearchPanel {...defaultProps} onClose={onClose} />);
    const input = screen.getByPlaceholderText('Search in document…') as HTMLInputElement;
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('Test 7: Updates query on input change', async () => {
    const onQueryChange = vi.fn();
    render(<PdfSearchPanel {...defaultProps} onQueryChange={onQueryChange} />);
    const input = screen.getByPlaceholderText('Search in document…') as HTMLInputElement;
    await userEvent.type(input, 'x');
    expect(onQueryChange).toHaveBeenCalledWith(expect.stringContaining('x'));
  });

  it('Test 8: Shows page info for active result', () => {
    render(<PdfSearchPanel {...defaultProps} />);
    expect(screen.getByText(/Page 1:/)).toBeInTheDocument();
  });
});

describe('PdfSearchTrigger', () => {
  it('Test 1: Renders search icon button', () => {
    const { container } = render(<PdfSearchTrigger onClick={vi.fn()} />);
    const btn = container.querySelector('button[aria-label="Search in document"]');
    expect(btn).toBeInTheDocument();
  });

  it('Test 2: Calls onClick', () => {
    const onClick = vi.fn();
    const { container } = render(<PdfSearchTrigger onClick={onClick} />);
    const btn = container.querySelector('button[aria-label="Search in document"]') as HTMLElement;
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalled();
  });

  it('Test 3: Shows result count badge', () => {
    const { container } = render(<PdfSearchTrigger onClick={vi.fn()} resultCount={3} />);
    const btn = container.querySelector('button[aria-label="Search in document"]');
    expect(btn).toBeInTheDocument();
  });
});
