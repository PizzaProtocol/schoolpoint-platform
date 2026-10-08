import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ImageDesignToolbar } from './ImageDesignToolbar';
import { imageExtensionForBytes } from './InteractiveImageCard';

describe('ImageDesignToolbar (Phase 9 M3.5)', () => {
  it('marks exactly one tool as pressed', () => {
    render(<ImageDesignToolbar activeTool="TEXT" onToolChange={() => {}} onDetect={() => {}} />);
    const pressed = screen
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveTextContent('Текст');
  });

  it.each([
    ['Выбор', 'SELECT'],
    ['Текст', 'TEXT'],
    ['Флажок', 'CHECKBOX'],
    ['Карандаш', 'PENCIL'],
    ['Кисть', 'BRUSH'],
    ['Выделение', 'HIGHLIGHT'],
    ['Ластик', 'ERASER'],
    ['Текстовый блок', 'TEXT_BOX'],
  ] as const)('%s button reports %s', (label, tool) => {
    const onToolChange = vi.fn();
    render(<ImageDesignToolbar activeTool="SELECT" onToolChange={onToolChange} onDetect={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(onToolChange).toHaveBeenCalledWith(tool);
  });

  it('Detect button calls onDetect and shows progress state', () => {
    const onDetect = vi.fn();
    const { rerender } = render(
      <ImageDesignToolbar activeTool="SELECT" onToolChange={() => {}} onDetect={onDetect} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));
    expect(onDetect).toHaveBeenCalledTimes(1);
    rerender(
      <ImageDesignToolbar activeTool="SELECT" onToolChange={() => {}} onDetect={onDetect} detecting />,
    );
    expect(screen.getByRole('button', { name: 'Автоматически найти поля' })).toBeDisabled();
  });

  it('disabled toolbar blocks all actions', () => {
    const onToolChange = vi.fn();
    render(<ImageDesignToolbar activeTool="SELECT" onToolChange={onToolChange} onDetect={() => {}} disabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    expect(onToolChange).not.toHaveBeenCalled();
  });

  describe('composer variant (field tools only)', () => {
    it('shows the 3 field tools and hides annotation tools + detect', () => {
      render(
        <ImageDesignToolbar
          activeTool="TEXT"
          onToolChange={() => {}}
          onDetect={() => {}}
          showAnnotationTools={false}
          showDetect={false}
        />,
      );
      for (const label of ['Выбор', 'Текст', 'Флажок']) {
        expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
      }
      for (const label of ['Карандаш', 'Кисть', 'Выделение', 'Ластик']) {
        expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      }
      expect(screen.queryByRole('button', { name: 'Автоматически найти поля' })).not.toBeInTheDocument();
    });

    it('still reports a single pressed tool and forwards field tool clicks', () => {
      const onToolChange = vi.fn();
      render(
        <ImageDesignToolbar
          activeTool="CHECKBOX"
          onToolChange={onToolChange}
          onDetect={() => {}}
          showAnnotationTools={false}
          showDetect={false}
        />,
      );
      const pressed = screen.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true');
      expect(pressed).toHaveLength(1);
      expect(pressed[0]).toHaveTextContent('Флажок');
      fireEvent.click(screen.getByRole('button', { name: 'Выбор' }));
      expect(onToolChange).toHaveBeenCalledWith('SELECT');
    });
  });
});

describe('imageExtensionForBytes', () => {
  it('sniffs PNG/JPEG/WebP signatures', () => {
    expect(
      imageExtensionForBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
    ).toBe('png');
    expect(imageExtensionForBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe('jpg');
    expect(
      imageExtensionForBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe('webp');
  });

  it('returns null for unknown or truncated input', () => {
    expect(imageExtensionForBytes(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(imageExtensionForBytes(new Uint8Array([]))).toBeNull();
  });
});
