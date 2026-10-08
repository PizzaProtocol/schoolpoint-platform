import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ComposerOverflowMenu } from './ComposerOverflowMenu';

function openMenu(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Дополнительные действия' }));
}

describe('ComposerOverflowMenu — shared ⋯ menu (PDF standard)', () => {
  it('renders all configured items in PDF order', async () => {
    const onDetectFields = vi.fn();
    const onPreview = vi.fn();
    const onDeleteImage = vi.fn();
    const onChangeFile = vi.fn();
    render(
      <ComposerOverflowMenu
        onDetectFields={onDetectFields}
        fieldsCount={3}
        onPreview={onPreview}
        onDeleteImage={onDeleteImage}
        onChangeFile={onChangeFile}
      />,
    );
    openMenu();
    const items = screen.getAllByRole('menuitem').map((el) => el.textContent);
    expect(items).toEqual(['Найти поля', '3 полей', 'Предпросмотр', 'Удалить изображение', 'Сменить файл']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Найти поля' }));
    expect(onDetectFields).toHaveBeenCalledTimes(1);
  });

  it('omits items without handlers (config-driven)', async () => {
    render(<ComposerOverflowMenu fieldsCount={0} />);
    openMenu();
    expect(screen.getAllByRole('menuitem').map((el) => el.textContent)).toEqual(['0 полей']);
  });

  it('shows detecting state and disabled detect', async () => {
    render(<ComposerOverflowMenu onDetectFields={vi.fn()} detecting fieldsCount={1} />);
    openMenu();
    const item = screen.getByRole('menuitem', { name: 'Поиск…' });
    expect(item).toHaveAttribute('aria-disabled', 'true');
  });
});
