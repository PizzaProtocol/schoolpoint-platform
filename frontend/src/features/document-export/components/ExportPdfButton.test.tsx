import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExportPdfButton } from './ExportPdfButton';

describe('ExportPdfButton', () => {
  const defaultProps = {
    onExport: vi.fn(),
    isExporting: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders "Экспорт PDF" text', () => {
    render(<ExportPdfButton {...defaultProps} />);
    expect(screen.getByText('Экспорт PDF')).toBeInTheDocument();
  });

  it('main button calls STUDENT + all by default', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} />);
    
    await user.click(screen.getByText('Экспорт PDF'));
    
    expect(onExport).toHaveBeenCalledWith('STUDENT', 'all');
  });

  it('dropdown opens menu with scope and audience options', async () => {
    const user = userEvent.setup();
    render(<ExportPdfButton {...defaultProps} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    
    // Multiple items with same text exist (Student + Teacher variants)
    expect(screen.getAllByText('Все вопросы').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Выбранные вопросы/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Для учеников').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('С ответами').length).toBeGreaterThanOrEqual(1);
  });

  it('Student + All option calls STUDENT + all', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    // Click "Все вопросы" with "Для учеников" secondary text
    const allStudentItems = screen.getAllByText('Все вопросы');
    await user.click(allStudentItems[0]);
    
    expect(onExport).toHaveBeenCalledWith('STUDENT', 'all');
  });

  it('Teacher + All option calls TEACHER + all', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    // Click "Все вопросы" with "С ответами" secondary text
    const allTeacherItems = screen.getAllByText('Все вопросы');
    await user.click(allTeacherItems[1]);
    
    expect(onExport).toHaveBeenCalledWith('TEACHER', 'all');
  });

  it('Selected + Student option calls STUDENT + selected', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} hasSelection={true} selectedCount={3} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    // Click first "Выбранные вопросы" (with "Для учеников" secondary text)
    const selectedItems = screen.getAllByText(/Выбранные вопросы/);
    await user.click(selectedItems[0]);
    
    expect(onExport).toHaveBeenCalledWith('STUDENT', 'selected');
  });

  it('Selected + Teacher option calls TEACHER + selected', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} hasSelection={true} selectedCount={3} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    // Click second "Выбранные вопросы" (with "С ответами" secondary text)
    const selectedItems = screen.getAllByText(/Выбранные вопросы/);
    await user.click(selectedItems[1]);
    
    expect(onExport).toHaveBeenCalledWith('TEACHER', 'selected');
  });

  it('shows selected count in menu', async () => {
    const user = userEvent.setup();
    render(<ExportPdfButton {...defaultProps} hasSelection={true} selectedCount={5} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    
    // Multiple items with same text exist (Student + Teacher variants)
    const selectedItems = screen.getAllByText('Выбранные вопросы (5)');
    expect(selectedItems.length).toBe(2);
  });

  it('selected options are disabled when hasSelection is false', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} hasSelection={false} />);
    
    await user.click(screen.getByLabelText('Параметры экспорта'));
    
    const selectedItems = screen.getAllByText(/Выбранные вопросы/);
    // Both selected items should be disabled
    expect(selectedItems[0].closest('li')).toHaveAttribute('aria-disabled', 'true');
    expect(selectedItems[1].closest('li')).toHaveAttribute('aria-disabled', 'true');
  });

  it('button is disabled when isExporting is true', () => {
    render(<ExportPdfButton {...defaultProps} isExporting={true} />);
    
    expect(screen.getByText('Генерация…')).toBeInTheDocument();
    expect(screen.getByText('Генерация…').closest('button')).toBeDisabled();
  });

  it('shows spinner when isExporting is true', () => {
    render(<ExportPdfButton {...defaultProps} isExporting={true} />);
    
    expect(screen.getByText('Генерация…')).toBeInTheDocument();
    expect(screen.queryByText('Экспорт PDF')).not.toBeInTheDocument();
  });

  it('button is disabled when disabled prop is true', () => {
    render(<ExportPdfButton {...defaultProps} disabled={true} />);
    
    expect(screen.getByText('Экспорт PDF').closest('button')).toBeDisabled();
  });

  it('dropdown button is disabled during export', () => {
    render(<ExportPdfButton {...defaultProps} isExporting={true} />);
    
    const dropdownButton = screen.getByLabelText('Параметры экспорта');
    expect(dropdownButton).toBeDisabled();
  });

  it('main button is disabled during export', () => {
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} isExporting={true} />);
    
    const mainButton = screen.getByText('Генерация…');
    expect(mainButton.closest('button')).toBeDisabled();
  });

  it('no duplicate exports while exporting', () => {
    const onExport = vi.fn();
    render(<ExportPdfButton {...defaultProps} onExport={onExport} isExporting={true} />);
    
    const mainButton = screen.getByText('Генерация…');
    expect(mainButton.closest('button')).toBeDisabled();
    
    expect(onExport).not.toHaveBeenCalled();
  });
});
