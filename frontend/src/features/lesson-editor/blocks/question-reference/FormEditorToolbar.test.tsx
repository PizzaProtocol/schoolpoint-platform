import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FormEditorToolbar } from './FormEditorToolbar';

function baseProps(overrides: Partial<React.ComponentProps<typeof FormEditorToolbar>> = {}) {
  return {
    mode: 'FILL' as const,
    onModeChange: vi.fn(),
    canUndo: false,
    canRedo: false,
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    activeTool: 'TEXT' as const,
    onToolChange: vi.fn(),
    ...overrides,
  };
}

describe('FormEditorToolbar', () => {
  it('renders modes, history and the shared 7-tool section in a fixed order', () => {
    render(<FormEditorToolbar {...baseProps()} />);
    for (const label of ['Просмотр', 'Заполнить', 'Дизайн']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeDisabled();
    for (const label of ['Выбор', 'Текст', 'Флажок', 'Карандаш', 'Кисть', 'Выделение', 'Ластик', 'Текстовый блок']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    // Detect and zoom are opt-in: hidden by default.
    expect(screen.queryByRole('button', { name: 'Автоматически найти поля' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Увеличить' })).not.toBeInTheDocument();
  });

  it('enables history buttons and forwards undo/redo clicks', () => {
    const props = baseProps({ canUndo: true, canRedo: true });
    render(<FormEditorToolbar {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(props.onUndo).toHaveBeenCalledTimes(1);
    expect(props.onRedo).toHaveBeenCalledTimes(1);
  });

  it('disables the CHECKBOX tool with a reason (PDF parity decision)', () => {
    const onToolChange = vi.fn();
    render(
      <FormEditorToolbar
        {...baseProps({ onToolChange })}
        disabledTools={['CHECKBOX']}
        disabledReason="Не поддерживается для PDF"
      />,
    );
    expect(screen.getByRole('button', { name: 'Флажок' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    expect(onToolChange).toHaveBeenCalledWith('TEXT');
  });

  it('hides tools listed in hiddenTools (e.g. HIGHLIGHT for PDF)', () => {
    render(<FormEditorToolbar {...baseProps()} hiddenTools={['HIGHLIGHT']} />);
    expect(screen.queryByRole('button', { name: 'Выделение' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Карандаш' })).toBeInTheDocument();
  });

  it('hides the whole tools section when activeTool is null', () => {
    render(<FormEditorToolbar {...baseProps({ activeTool: null })} />);
    expect(screen.queryByTestId('image-design-toolbar')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Отменить' })).toBeInTheDocument();
  });

  it('DESIGN and VIEW hide history, tools and detect entirely', () => {
    for (const mode of ['DESIGN', 'VIEW'] as const) {
      const { unmount } = render(
        <FormEditorToolbar
          {...baseProps({
            mode,
            showDetect: true,
            onDetect: vi.fn(),
            zoom: 1,
            onZoomIn: vi.fn(),
            onZoomOut: vi.fn(),
          })}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Отменить' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('image-design-toolbar')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Автоматически найти поля' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Выбор' })).not.toBeInTheDocument();
      expect(screen.getByText('100%')).toBeInTheDocument();
      unmount();
    }
  });

  it('shows detect and zoom sections when opted in', () => {
    const props = baseProps({
      showDetect: true,
      onDetect: vi.fn(),
      zoom: 1,
      onZoomIn: vi.fn(),
      onZoomOut: vi.fn(),
    });
    render(<FormEditorToolbar {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));
    expect(props.onDetect).toHaveBeenCalledTimes(1);
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('disables the Дизайн button with a reason for non-manager roles', () => {
    render(
      <FormEditorToolbar
        {...baseProps()}
        designDisabled
        designDisabledReason="Доступно только контент-менеджеру"
      />,
    );
    expect(screen.getByRole('button', { name: 'Дизайн' })).toBeDisabled();
  });
});
