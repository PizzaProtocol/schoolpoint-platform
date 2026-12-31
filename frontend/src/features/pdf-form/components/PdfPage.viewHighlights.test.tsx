import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfPage } from './PdfPage';
import type { PdfExerciseField } from '../model/types';
import type { PdfAnnotation } from '../model/annotationTypes';

vi.mock('react-pdf', async () => {
  const React = await import('react');
  return {
    pdfjs: { GlobalWorkerOptions: {} },
    Page: (props: { onLoadSuccess?: (page: unknown) => void }) => {
      React.useEffect(() => {
        props.onLoadSuccess?.({
          getViewport: () => ({
            width: 600,
            height: 800,
            scale: 1,
            convertToViewportPoint: (x: number, y: number) => [x, y],
            convertToPdfPoint: (x: number, y: number) => [x, y],
          }),
        });
      }, []);
      return null;
    },
  };
});

const pdfStub = { numPages: 1 } as unknown as PDFDocumentProxy;

const field: PdfExerciseField = {
  id: 'f1',
  name: 'answer',
  type: 'TEXT',
  pageIndex: 0,
  rect: { x: 50, y: 100, width: 120, height: 20 },
  value: '',
  required: false,
  readOnly: false,
};

const textBox: PdfAnnotation = {
  id: 'tb1',
  pageIndex: 0,
  type: 'TEXT_BOX',
  color: '#ef4444',
  opacity: 1,
  fontSize: 16,
  text: 'Пометка',
  points: [{ x: 20, y: 100 }],
  sortOrder: 0,
  createdAt: 1,
};

const suggestion = {
  ...field,
  id: 'suggested-1',
  rect: { x: 200, y: 200, width: 100, height: 20 },
};

function renderPage(
  mode: 'VIEW' | 'DESIGN' | 'FILL',
  overrides: Partial<React.ComponentProps<typeof PdfPage>> = {},
) {
  return render(
    <PdfPage
      pdf={pdfStub}
      pageIndex={0}
      fields={[field]}
      mode={mode}
      authorInteractiveFields={mode === 'FILL'}
      selectedFieldId={null}
      onFieldSelect={vi.fn()}
      onFieldValueChange={vi.fn()}
      onFieldAdd={vi.fn()}
      onFieldDelete={vi.fn()}
      onFieldMove={vi.fn()}
      onFieldResize={vi.fn()}
      onTabNavigation={vi.fn()}
      onAnnotationAdd={vi.fn()}
      onAnnotationUpdate={vi.fn()}
      onAnnotationDelete={vi.fn()}
      fillValues={{}}
      fillActiveFieldId={null}
      onFillFieldValueChange={vi.fn()}
      onFillFieldFocus={vi.fn()}
      onFillTabKey={vi.fn()}
      onFillSetFieldRef={vi.fn()}
      onFillClearActiveField={vi.fn()}
      width={600}
      {...overrides}
    />,
  );
}

describe('PdfPage VIEW mode — text-only view surface', () => {
  it('renders no field highlights, fill layer or suggestion overlay in VIEW; TEXT_BOX stays visible but non-editable', async () => {
    renderPage('VIEW', {
      annotations: [textBox],
      annotationTool: 'TEXT_BOX',
      suggestedFields: [suggestion],
      suggestedLines: [],
      onSuggestionFieldAccept: vi.fn(),
      onSuggestionFieldReject: vi.fn(),
      onSuggestionLineAccept: vi.fn(),
    });
    await waitFor(() => expect(document.querySelector('[data-text-box-id="tb1"]')).not.toBeNull());
    expect(screen.queryByTestId('pdf-view-field-highlights')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pdf-suggestion-overlay')).not.toBeInTheDocument();
    expect(document.querySelector('[data-fill-hit-area], [data-field-id="f1"]')).toBeNull();
    expect(document.querySelector('[data-field-placement-layer]')).toBeNull();

    const box = document.querySelector('[data-text-box-id="tb1"]') as HTMLElement;
    expect(window.getComputedStyle(box).pointerEvents).toBe('none');
    fireEvent.doubleClick(box);
    expect(screen.queryByLabelText('Редактирование текста')).not.toBeInTheDocument();
  });

  it('does not render VIEW highlights outside VIEW; DESIGN renders static field frames without authoring', async () => {
    renderPage('DESIGN');
    await waitFor(() => expect(document.querySelector('[data-field-overlay]')).not.toBeNull());
    expect(screen.queryByTestId('pdf-view-field-highlights')).not.toBeInTheDocument();
    expect(document.querySelector('[data-field-id="f1"]')?.getAttribute('style')).toContain('pointer-events: none');
    expect(document.querySelector('[data-field-id="f1"] input')).toBeNull();
  });

  it('FILL: disarmed TEXT_BOX layer has no placement overlay and stays below fill fields/suggestions', async () => {
    const onFieldSelect = vi.fn();
    const onSuggestionAccept = vi.fn();
    renderPage('FILL', {
      annotations: [textBox],
      annotationTool: 'SELECT',
      suggestedFields: [suggestion],
      suggestedLines: [],
      onSuggestionFieldAccept: onSuggestionAccept,
      onSuggestionFieldReject: vi.fn(),
      onSuggestionLineAccept: vi.fn(),
      onFieldSelect,
    });
    await waitFor(() => expect(document.querySelector('[data-fill-hit-area]')).not.toBeNull());
    const suggestionOverlay = await screen.findByTestId('pdf-suggestion-overlay');
    // Disarmed Т removes the active placement layer (cannot intercept clicks).
    expect(document.querySelector('[data-text-placement-layer]')).toBeNull();
    const passive = document.querySelector('[data-text-deselect-layer]') as HTMLElement;
    const fillLayer = document.querySelector('[data-fill-layer]') as HTMLElement;
    expect(passive).toBeTruthy();
    expect(passive.style.pointerEvents).toBe('none');
    expect(Number(passive.style.zIndex)).toBeLessThan(Number(fillLayer.style.zIndex));
    expect(Number(passive.style.zIndex)).toBeLessThan(Number(suggestionOverlay.style.zIndex));
    expect(screen.queryByTestId('pdf-view-field-highlights')).not.toBeInTheDocument();

    // Both the fill field and the amber suggestion remain clickable.
    fireEvent.pointerDown(document.querySelector('[data-field-id="f1"]')!);
    expect(onFieldSelect).toHaveBeenCalledWith('f1');
    fireEvent.click(screen.getByTestId('pdf-suggestion-suggested-1'));
    expect(onSuggestionAccept).toHaveBeenCalledWith('suggested-1');
  });

  it('VIEW: unselected TEXT_BOX renders as clean text without frame, handles or delete button', async () => {
    renderPage('VIEW', {
      annotations: [textBox],
      annotationTool: 'SELECT',
    });
    await waitFor(() => expect(document.querySelector('[data-text-box-id="tb1"]')).not.toBeNull());
    const box = document.querySelector('[data-text-box-id="tb1"]') as HTMLElement;
    expect(box.textContent).toBe('Пометка');
    expect(box).not.toHaveAttribute('data-text-box-selected');
    expect(document.querySelector('[data-textbox-resize]')).toBeNull();
    expect(document.querySelector('.text-box-delete')).toBeNull();
    expect(box.style.outline).toBe('');
  });


  it('VIEW: filled TEXT field renders as clean read-only text without borders/background, pointer-events none', async () => {
    const filled = { ...field, value: 'Привет мир', fontSize: 14 };
    renderPage('VIEW', {
      fields: [filled],
      fillValues: {},
    });
    await waitFor(() => {
      const el = document.querySelector('[data-view-field-value]');
      expect(el).not.toBeNull();
    });
    const valueEl = document.querySelector('[data-view-field-value]') as HTMLElement;
    expect(valueEl.textContent).toBe('Привет мир');
    expect(window.getComputedStyle(valueEl).pointerEvents).toBe('none');
    expect(window.getComputedStyle(valueEl).borderStyle).toBe('none');
    expect(window.getComputedStyle(valueEl).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(screen.queryByTestId('pdf-view-field-highlights')).not.toBeInTheDocument();
    expect(document.querySelector('[data-fill-hit-area]')).toBeNull();
    expect(document.querySelector('[data-field-overlay]')).toBeNull();
  });

  it('VIEW: TEXT field with non-empty fillValues (unsaved) shows the value, empty field shows nothing', async () => {
    const emptyField = { ...field, id: 'empty-1', value: '' };
    const filledField = { ...field, id: 'filled-1', value: '' };
    renderPage('VIEW', {
      fields: [emptyField, filledField],
      fillValues: { 'filled-1': 'выаываываыафвафвафыва' },
    });
    await waitFor(() => {
      const els = document.querySelectorAll('[data-view-field-value]');
      expect(els.length).toBe(1);
    });
    const valueEl = document.querySelector('[data-view-field-value]') as HTMLElement;
    expect(valueEl.getAttribute('data-field-id')).toBe('filled-1');
    expect(valueEl.textContent).toBe('выаываываыафвафвафыва');
    expect(document.querySelector('[data-field-id="empty-1"]')).toBeNull();
    expect(screen.queryByTestId('pdf-view-field-highlights')).not.toBeInTheDocument();
  });

  it('VIEW: multiline TEXT field with \\n renders wrapped text, aligns to top', async () => {
    const multiline = {
      ...field,
      id: 'multi-1',
      value: 'первая строка\\nвторая строка',
      rect: { x: 50, y: 100, width: 200, height: 60 },
      fontSize: 12,
    };
    renderPage('VIEW', {
      fields: [multiline],
      fillValues: {},
    });
    await waitFor(() => {
      const el = document.querySelector('[data-view-field-value]');
      expect(el).not.toBeNull();
    });
    const valueEl = document.querySelector('[data-view-field-value]') as HTMLElement;
    expect(valueEl.textContent).toContain('первая строка');
    expect(valueEl.textContent).toContain('вторая строка');
    const style = window.getComputedStyle(valueEl);
    expect(style.pointerEvents).toBe('none');
    expect(style.alignItems).toBe('flex-start');
  });

  it('VIEW: checked CHECKBOX shows mark, unchecked does not', async () => {
    const checkedBox = {
      id: 'cb-1',
      name: 'cb',
      type: 'CHECKBOX' as const,
      pageIndex: 0,
      rect: { x: 10, y: 10, width: 20, height: 20 },
      value: false,
      required: false,
      readOnly: false,
    };
    const uncheckedBox = {
      ...checkedBox,
      id: 'cb-2',
      value: false,
    };
    renderPage('VIEW', {
      fields: [checkedBox, uncheckedBox],
      fillValues: { 'cb-1': true },
    });
    await waitFor(() => {
      const els = document.querySelectorAll('[data-view-field-value]');
      expect(els.length).toBe(1);
    });
    const mark = document.querySelector('[data-view-field-value]') as HTMLElement;
    expect(mark.getAttribute('data-field-id')).toBe('cb-1');
    expect(mark.textContent).toBe('✓');
    expect(window.getComputedStyle(mark).pointerEvents).toBe('none');
  });

  it('VIEW: checked TRUE_FALSE shows mark, unanswered does not', async () => {
    const tf = {
      id: 'tf-1',
      name: 'tf',
      type: 'TRUE_FALSE' as const,
      pageIndex: 0,
      rect: { x: 10, y: 10, width: 20, height: 20 },
      value: '',
      required: false,
      readOnly: false,
    };
    renderPage('VIEW', {
      fields: [tf],
      fillValues: { 'tf-1': 'T' },
    });
    await waitFor(() => {
      const el = document.querySelector('[data-view-field-value]');
      expect(el).not.toBeNull();
    });
    const mark = document.querySelector('[data-view-field-value]') as HTMLElement;
    expect(mark.textContent).toBe('✓');
    expect(window.getComputedStyle(mark).pointerEvents).toBe('none');
  });

  it('VIEW: TEXT_BOX renders as static text without authoring interaction', async () => {
    renderPage('VIEW', {
      annotations: [textBox],
      annotationTool: 'TEXT_BOX',
    });
    await waitFor(() => expect(document.querySelector('[data-text-box-id="tb1"]')).not.toBeNull());
    const box = document.querySelector('[data-text-box-id="tb1"]') as HTMLElement;
    expect(window.getComputedStyle(box).pointerEvents).toBe('none');
    fireEvent.doubleClick(box);
    expect(screen.queryByLabelText('Редактирование текста')).not.toBeInTheDocument();
});


});
