import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfEditorCore } from './PdfEditorCore';
import type { PdfExerciseField } from '../model/types';
import type { TextLayerResponse } from '../api/textLayerClient';
import type { PdfAnnotation } from '../model/annotationTypes';

const captured = vi.hoisted(() => ({
  toolbar: null as Record<string, unknown> | null,
  viewer: null as Record<string, unknown> | null,
}));

vi.mock('./PdfToolbar', () => ({
  PdfToolbar: (props: Record<string, unknown>) => {
    captured.toolbar = props;
    return <div data-testid="pdf-toolbar-mock" />;
  },
}));

vi.mock('./PdfViewer', () => ({
  PdfViewer: (props: Record<string, unknown>) => {
    captured.viewer = props;
    const onFieldSelect = props.onFieldSelect as ((id: string) => void) | undefined;
    return (
      <div>
        <button type="button" data-testid="select-field" onClick={() => onFieldSelect?.('f1')}>
          select
        </button>
      </div>
    );
  },
}));

const pdfStub = {
  numPages: 2,
  getData: async () => new Uint8Array([1, 2, 3]),
} as unknown as PDFDocumentProxy;

const textField: PdfExerciseField = {
  id: 'f1',
  name: 'answer',
  type: 'TEXT',
  pageIndex: 0,
  rect: { x: 10, y: 20, width: 100, height: 20 },
  value: '',
  required: false,
  readOnly: false,
};

function renderCore(props: Partial<ComponentProps<typeof PdfEditorCore>> = {}) {
  return render(
    <PdfEditorCore
      pdf={pdfStub}
      initialFields={[textField]}
      numPages={2}
      initialMode="DESIGN"
      {...props}
    />,
  );
}

describe('PdfEditorCore surface gating', () => {
  it('generic embedding (no flag): authoring sections stay hidden', () => {
    renderCore();
    expect(captured.toolbar).not.toBeNull();
    expect(captured.toolbar!.onDetectFields).toBeUndefined();
    expect(captured.toolbar!.onSaveFillable).toBeUndefined();
    expect(captured.toolbar!.onSaveFlatten).toBeUndefined();
    expect(captured.toolbar!.onDeletePage).toBeUndefined();
    expect(captured.toolbar!.onAddPages).toBeUndefined();
    expect(captured.toolbar!.onPreview).toBeUndefined();
  });

  it('enableLessonActions enables the same sections as Exercise', () => {
    renderCore({ enableLessonActions: true });
    expect(captured.toolbar!.onDetectFields).toBeTypeOf('function');
    expect(captured.toolbar!.onSaveFillable).toBeTypeOf('function');
    expect(captured.toolbar!.onSaveFlatten).toBeTypeOf('function');
    expect(captured.toolbar!.onDeletePage).toBeTypeOf('function');
    expect(captured.toolbar!.onAddPages).toBeTypeOf('function');
    expect(captured.toolbar!.onPreview).toBeTypeOf('function');
  });

  it('enableExerciseActions behavior is unchanged (regression)', () => {
    renderCore({ enableExerciseActions: true });
    expect(captured.toolbar!.onDetectFields).toBeTypeOf('function');
    expect(captured.toolbar!.onSaveFillable).toBeTypeOf('function');
    expect(captured.toolbar!.onDeletePage).toBeTypeOf('function');
    expect(captured.toolbar!.onAddPages).toBeTypeOf('function');
    expect(captured.toolbar!.onPreview).toBeTypeOf('function');
  });

  it('textLayer is forwarded to the viewer; null when absent', () => {
    const layer = { pages: [] } as unknown as TextLayerResponse;
    const { rerender } = renderCore({ textLayer: layer });
    expect(captured.viewer!.textLayer).toBe(layer);
    rerender(
      <PdfEditorCore pdf={pdfStub} initialFields={[textField]} numPages={2} initialMode="DESIGN" />,
    );
    expect(captured.viewer!.textLayer).toBeNull();
  });

  it('lesson surface restricts field types to TEXT/CHECKBOX; Exercise keeps all three', () => {
    const { rerender } = renderCore({ enableLessonActions: true });
    fireEvent.click(screen.getByTestId('select-field'));
    let select = screen.getByLabelText('Тип поля');
    expect(
      within(select as HTMLElement)
        .getAllByRole('option')
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(['TEXT', 'CHECKBOX']);

    rerender(
      <PdfEditorCore
        pdf={pdfStub}
        initialFields={[textField]}
        numPages={2}
        initialMode="DESIGN"
        enableExerciseActions
      />,
    );
    fireEvent.click(screen.getByTestId('select-field'));
    select = screen.getByLabelText('Тип поля');
    expect(
      within(select as HTMLElement)
        .getAllByRole('option')
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(['TEXT', 'CHECKBOX', 'TRUE_FALSE']);
  });


  it('E1.3: forwards annotations and applies idReconciliation to runtime callbacks/viewer', async () => {
    const annotation: PdfAnnotation = {
      id: 'local-a1', pageIndex: 0, type: 'PENCIL', color: '#000000', opacity: 1,
      width: 1.5, points: [{ x: 1, y: 1 }, { x: 5, y: 5 }], sortOrder: 0, createdAt: 1,
    };
    const localField = { ...textField, id: 'local-f1' };
    const onFieldsChange = vi.fn();
    const onAnnotationsChange = vi.fn();
    const { rerender } = render(
      <PdfEditorCore
        pdf={pdfStub}
        initialFields={[localField]}
        initialAnnotations={[annotation]}
        numPages={2}
        initialMode="DESIGN"
        onFieldsChange={onFieldsChange}
        onAnnotationsChange={onAnnotationsChange}
      />,
    );

    await waitFor(() => expect(onAnnotationsChange).toHaveBeenCalled());
    expect(onAnnotationsChange.mock.calls.at(-1)?.[0]).toEqual([annotation]);

    rerender(
      <PdfEditorCore
        pdf={pdfStub}
        initialFields={[localField]}
        initialAnnotations={[annotation]}
        numPages={2}
        initialMode="DESIGN"
        onFieldsChange={onFieldsChange}
        onAnnotationsChange={onAnnotationsChange}
        idReconciliation={{
          token: 1,
          fieldIdMap: { 'local-f1': 'server-f1' },
          annotationIdMap: { 'local-a1': 'server-a1' },
        }}
      />,
    );

    await waitFor(() => {
      expect(onFieldsChange.mock.calls.at(-1)?.[0]?.[0]?.id).toBe('server-f1');
      expect(onAnnotationsChange.mock.calls.at(-1)?.[0]?.[0]?.id).toBe('server-a1');
    });
    expect((captured.viewer!.fields as Array<{ id: string }>)[0].id).toBe('server-f1');
    expect((captured.viewer!.annotations as Array<{ id: string }>)[0].id).toBe('server-a1');
  });


  it('E1.5: shows non-blocking AcroForm extraction warning when extractionError prop is provided', () => {
    renderCore({ extractionError: 'Bad AcroForm dictionary' });
    expect(screen.getByText(/Не удалось автоматически извлечь поля AcroForm/)).toBeInTheDocument();
    expect(screen.getByText(/Bad AcroForm dictionary/)).toBeInTheDocument();
  });
});
