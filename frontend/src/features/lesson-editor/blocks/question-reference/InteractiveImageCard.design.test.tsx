/**
 * Real-render coverage for InteractiveImageCard DESIGN mode (Phase 9 M3.5).
 *
 * StudentPreviewIsolation.test.ts re-implements the guards inline and therefore cannot
 * catch a regression in the actual component. These tests mount the real card so the
 * toolbar wiring, mode/role gating, per-instance tool state and the detect-confirm
 * cancellation path are asserted against shipped code.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { InteractiveImageCard } from './InteractiveImageCard';
import type { QuestionReferenceBlock } from '../../model/types';
import type { PdfExerciseDocumentDto } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { usePdfExerciseDocuments } from '../../../content-studio/exercises/hooks/usePdfExerciseDocuments';
import { pdfExerciseDocumentApi } from '../../../content-studio/exercises/api/pdfExerciseDocument.api';
import { detectFieldsFromImageBytes } from '../../../pdf-form/api/detectorClient';

vi.mock('../../../content-studio/exercises/hooks/usePdfExerciseDocuments', async () => {
  const actual = await vi.importActual<
    typeof import('../../../content-studio/exercises/hooks/usePdfExerciseDocuments')
  >('../../../content-studio/exercises/hooks/usePdfExerciseDocuments');
  return { ...actual, usePdfExerciseDocuments: vi.fn() };
});

vi.mock('../../../pdf-form/api/detectorClient', async () => {
  const actual = await vi.importActual<typeof import('../../../pdf-form/api/detectorClient')>(
    '../../../pdf-form/api/detectorClient',
  );
  return { ...actual, detectFieldsFromImageBytes: vi.fn() };
});

vi.stubGlobal('URL', {
  ...URL,
  createObjectURL: vi.fn(() => 'blob:mock-image'),
  revokeObjectURL: vi.fn(),
});

const mockedDocs = vi.mocked(usePdfExerciseDocuments);
const mockedDetect = vi.mocked(detectFieldsFromImageBytes);

function documentDto(overrides: Partial<PdfExerciseDocumentDto> = {}): PdfExerciseDocumentDto {
  return {
    id: 'doc-1',
    exerciseId: 7,
    mediaAssetId: 1,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [],
    annotations: [],
    questionId: 'q10',
    title: 'Q1',
    sourceType: 'IMAGE',
    imageWidth: 800,
    imageHeight: 600,
    ...overrides,
  };
}

function fieldDto(id: string, name: string) {
  return {
    id,
    pageIndex: 0,
    sortOrder: 0,
    x: 10,
    y: 10,
    width: 120,
    height: 30,
    fieldType: 'TEXT' as const,
    name,
    required: false,
    readOnly: false,
    value: null,
    fontSize: null,
    textColor: null,
    correctAnswers: null,
    caseSensitive: null,
    exactMatch: null,
  };
}

function block(questionId: string): QuestionReferenceBlock {
  return { id: `b${questionId}`, type: 'question_reference', data: { questionId } } as unknown as QuestionReferenceBlock;
}

function renderCard(questionId = 'q10'): ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <InteractiveImageCard
        block={block(questionId)}
        exerciseId={7}
        collapsed={false}
        // The mode + tool bars live in the pinned workspace only, exactly as in
        // InteractivePdfCard (`if (pinned)`), where the unpinned card is a read-only
        // compact preview. DESIGN is therefore only reachable once pinned.
        pinned
        onToggleCollapsed={() => {}}
        onTogglePinned={() => {}}
      />
    </QueryClientProvider>
  );
}

/** Mount and switch to FILL (the mode that owns authoring tools). */
async function renderInDesign(questionId = 'q10'): Promise<void> {
  render(renderCard(questionId));
  const fillBtn = await screen.findByRole('button', { name: 'Заполнить' });
  await waitFor(() => expect(fillBtn).toBeEnabled());
  fireEvent.click(fillBtn);
}

/** All 7 DESIGN tool buttons, in toolbar order. */
const TOOL_LABELS = ['Выбор', 'Текст', 'Флажок', 'Карандаш', 'Кисть', 'Выделение', 'Ластик'];

/** The design toolbar owns exactly one pressed tool (the card also has role + mode groups). */
function designToolbar(): HTMLElement {
  return screen.getByTestId('image-design-toolbar');
}

/**
 * The annotation interaction layers only mount once a display width has been measured
 * (ResizeObserver never fires in jsdom), so 500px is stubbed for an 800px image => scale 0.625.
 */
function mockMeasuredWidth(): void {
  vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, width: 500, height: 375, left: 0, top: 0, right: 500, bottom: 375,
    toJSON: () => {},
  } as DOMRect);
}

/** Pointer gesture over a rendered element, in client coordinates. */
function dragOn(el: Element, from: { x: number; y: number }, to: { x: number; y: number }): void {
  fireEvent.pointerDown(el, { clientX: from.x, clientY: from.y });
  fireEvent.pointerMove(el, { clientX: (from.x + to.x) / 2, clientY: (from.y + to.y) / 2 });
  fireEvent.pointerMove(el, { clientX: to.x, clientY: to.y });
  fireEvent.pointerUp(el, { clientX: to.x, clientY: to.y });
}

/** A document DTO carrying one persisted TEXT field. */
function documentWithField(): PdfExerciseDocumentDto {
  return documentDto({ fields: [fieldDto('f1', 'field_1')] });
}

beforeEach(() => {
  mockedDocs.mockReturnValue({
    data: [documentDto()],
    isLoading: false,
    error: null,
  } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
  vi.spyOn(pdfExerciseDocumentApi, 'downloadFile').mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
  vi.spyOn(pdfExerciseDocumentApi, 'replaceFields').mockResolvedValue({ fields: [], version: 1 } as never);
  vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations').mockResolvedValue({ annotations: [], version: 1 } as never);
  mockedDetect.mockResolvedValue({ fields: [], imageWidth: 800, imageHeight: 600, sourceType: 'IMAGE' });
});

afterEach(() => {
  vi.restoreAllMocks();
  mockedDocs.mockReset();
  mockedDetect.mockReset();
});

describe('InteractiveImageCard — DESIGN toolbar (M3.5 §1/§2)', () => {
  it('renders exactly one toolbar instance with all 7 tools + auto-detect', async () => {
    await renderInDesign();
    for (const label of TOOL_LABELS) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Автоматически найти поля' })).toBeInTheDocument();
    // A single active tool across the whole toolbar.
    const pressed = within(designToolbar())
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveAttribute('aria-label', 'Выбор');
  });

  it('switching to an annotation tool deselects the active field tool (mutual exclusion)', async () => {
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    expect(screen.getByRole('button', { name: 'Текст' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Карандаш' }));
    expect(screen.getByRole('button', { name: 'Карандаш' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Текст' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('switching back to a field tool deselects the active annotation tool', async () => {
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Кисть' }));
    fireEvent.click(screen.getByRole('button', { name: 'Флажок' }));
    expect(screen.getByRole('button', { name: 'Флажок' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Кисть' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('leaving FILL resets a stroke/eraser tool back to Select', async () => {
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Ластик' }));
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByRole('button', { name: 'Ластик' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.getByRole('button', { name: 'Выбор' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Ластик' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('InteractiveImageCard — toolbar visibility by mode and role (M3.5 §10/§11)', () => {
  /** Authoring tools that must never leak out of FILL. */
  const AUTHORING_ONLY_TOOLS = ['Текст', 'Флажок', 'Выделение', 'Автоматически найти поля'];

  it('VIEW exposes no tools at all', async () => {
    render(renderCard());
    await screen.findByRole('button', { name: 'Просмотр' });
    expect(screen.queryByTestId('image-design-toolbar')).not.toBeInTheDocument();
    for (const label of [...AUTHORING_ONLY_TOOLS, 'Карандаш', 'Кисть', 'Ластик']) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
  });

  it('DESIGN hides every authoring tool (no field creation / detect / highlight)', async () => {
    render(renderCard());
    fireEvent.click(await screen.findByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByTestId('image-design-toolbar')).not.toBeInTheDocument();
    for (const label of [...AUTHORING_ONLY_TOOLS, 'Карандаш', 'Кисть', 'Ластик']) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
  });

  it('DESIGN exposes no drawing tools either', async () => {
    render(renderCard());
    fireEvent.click(await screen.findByRole('button', { name: 'Дизайн' }));
    for (const label of ['Карандаш', 'Кисть', 'Ластик', 'Выделение']) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
  });

  it('leaving FILL for DESIGN resets the active annotation tool', async () => {
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Карандаш' }));
    expect(screen.getByRole('button', { name: 'Карандаш' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    expect(screen.queryByRole('button', { name: 'Карандаш' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-stroke-interaction-layer]')).toBeNull();
    expect(document.querySelector('[data-eraser-interaction-layer]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.getByRole('button', { name: 'Выбор' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('DESIGN is disabled for the STUDENT preview role', async () => {
    render(renderCard());
    await screen.findByRole('button', { name: 'Дизайн' });
    fireEvent.click(screen.getByRole('button', { name: 'Ученик' }));
    expect(screen.getByRole('button', { name: 'Дизайн' })).toBeDisabled();
    expect(screen.queryByTestId('image-design-toolbar')).not.toBeInTheDocument();
  });
});

describe('InteractiveImageCard — two cards keep independent tool state', () => {
  it('a tool chosen in card A does not change card B', async () => {
    mockedDocs.mockReturnValue({
      data: [documentDto(), documentDto({ id: 'doc-2', questionId: 'q20' })],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <div data-testid="card-a">
          <InteractiveImageCard block={block('q10')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
        <div data-testid="card-b">
          <InteractiveImageCard block={block('q20')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
      </QueryClientProvider>,
    );

    const cardA = within(screen.getByTestId('card-a'));
    const cardB = within(screen.getByTestId('card-b'));
    fireEvent.click(await cardA.findByRole('button', { name: 'Заполнить' }));
    fireEvent.click(await cardB.findByRole('button', { name: 'Заполнить' }));

    fireEvent.click(cardA.getByRole('button', { name: 'Кисть' }));
    expect(cardA.getByRole('button', { name: 'Кисть' })).toHaveAttribute('aria-pressed', 'true');
    expect(cardB.getByRole('button', { name: 'Кисть' })).toHaveAttribute('aria-pressed', 'false');
    expect(cardB.getByRole('button', { name: 'Выбор' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('InteractiveImageCard — auto-detect confirmation (result count, cancel preserves)', () => {
  beforeEach(() => {
    mockedDocs.mockReturnValue({
      data: [documentDto({ fields: [fieldDto('f1', 'field_1'), fieldDto('f2', 'field_2')] })],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    mockedDetect.mockResolvedValue({
      fields: [
        { id: 'd1', pageIndex: 0, type: 'TEXT', rect: { x: 5, y: 6, width: 40, height: 20 }, name: 'detected_1', value: '', required: false, readOnly: false },
        { id: 'd2', pageIndex: 0, type: 'CHECKBOX', rect: { x: 5, y: 60, width: 24, height: 24 }, name: 'detected_2', value: false, required: false, readOnly: false },
      ],
      imageWidth: 800,
      imageHeight: 600,
      sourceType: 'IMAGE',
    });
  });

  it('passes image dimensions to detector and filters oversized candidate frames before confirm', async () => {
    mockedDetect.mockReset();
    mockedDetect.mockResolvedValue({
      fields: [
        { id: 'hdr', name: 'header', type: 'TEXT', pageIndex: 0, rect: { x: 0, y: 0, width: 790, height: 60 }, value: '', required: false, readOnly: false },
        { id: 'd1', name: 'detected_1', type: 'TEXT', pageIndex: 0, rect: { x: 20, y: 120, width: 120, height: 24 }, value: '', required: false, readOnly: false },
        { id: 'd2', name: 'detected_2', type: 'CHECKBOX', pageIndex: 0, rect: { x: 30, y: 180, width: 24, height: 24 }, value: false, required: false, readOnly: false },
      ],
      imageWidth: 800,
      imageHeight: 600,
      sourceType: 'IMAGE',
    });
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));
    await waitFor(() => expect(mockedDetect).toHaveBeenCalledTimes(1));
    expect(mockedDetect.mock.calls[0][3]).toEqual({ width: 800, height: 600 });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Найдено полей: 2')).toBeInTheDocument();
  });

  it('detects first, then confirms the detected count (never a blind pre-run consent)', async () => {
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));

    // The detector runs immediately; the dialog confirms its RESULT.
    await waitFor(() => expect(mockedDetect).toHaveBeenCalledTimes(1));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Найдено полей: 2')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Отмена' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Применить' })).toBeInTheDocument();
  });

  it('cancel preserves existing fields (fields_before === fields_after)', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Отмена' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(replaceFields).not.toHaveBeenCalled();
    // The header counter still reports the 2 pre-existing fields.
    expect(screen.getByText(/2 полей/)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2);
  });

  it('apply replaces fields with exactly the detected candidates', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Применить' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(replaceFields).toHaveBeenCalled());
    expect(replaceFields.mock.calls[0][2].map((f: { name: string }) => f.name)).toEqual(['detected_1', 'detected_2']);
    // fields_after === candidates: the 2 manual fields are gone, 2 interactive remain.
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));
  });
});

describe('InteractiveImageCard — auto-detect finds nothing (N = 0)', () => {
  it('reports "Поля не найдены" and performs no destructive replace', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    mockedDetect.mockResolvedValue({ fields: [], imageWidth: 800, imageHeight: 600, sourceType: 'IMAGE' });
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Поля не найдены')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Применить' })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрыть' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(replaceFields).not.toHaveBeenCalled();
  });
});

describe('InteractiveImageCard — DESIGN annotation persistence (M3.5 §4/§6)', () => {
  it('a PENCIL stroke is saved through replaceAnnotations', async () => {
    mockMeasuredWidth();
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Карандаш' }));
    dragOn(document.querySelector('[data-stroke-interaction-layer]')!, { x: 100, y: 100 }, { x: 160, y: 120 });

    await waitFor(() => expect(replaceAnnotations).toHaveBeenCalled());
    const dtos = replaceAnnotations.mock.calls[0][2];
    expect(dtos).toHaveLength(1);
    expect(dtos[0].type).toBe('PENCIL');
    expect(dtos[0].pageIndex).toBe(0);
    expect(replaceFields).not.toHaveBeenCalled();
  });

  it.each([
    ['Кисть', 'BRUSH'],
    ['Выделение', 'HIGHLIGHT'],
  ])('%s is saved through replaceAnnotations', async (label, type) => {
    mockMeasuredWidth();
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: label }));
    // HIGHLIGHT is rect-based and handled by the page container, strokes by the layer.
    const target = type === 'HIGHLIGHT' ? document.querySelector('img')!.parentElement! : document.querySelector('[data-stroke-interaction-layer]')!;
    if (type === 'HIGHLIGHT') {
      fireEvent.pointerDown(target, { clientX: 100, clientY: 100 });
      fireEvent.mouseMove(target, { clientX: 160, clientY: 120 });
      fireEvent.mouseUp(target, { clientX: 160, clientY: 120 });
    } else {
      dragOn(target, { x: 100, y: 100 }, { x: 160, y: 120 });
    }

    await waitFor(() => expect(replaceAnnotations).toHaveBeenCalled());
    const dtos = replaceAnnotations.mock.calls[0][2];
    expect(dtos).toHaveLength(1);
    expect(dtos[0].type).toBe(type);
  });

  it('the eraser removes a saved annotation and persists the survivors', async () => {
    mockMeasuredWidth();
    mockedDocs.mockReturnValue({
      data: [
        documentDto({
          annotations: [
            {
              id: 'a1', pageIndex: 0, sortOrder: 0, type: 'PENCIL', color: '#000000',
              opacity: 1, width: 2, points: JSON.stringify([{ x: 20, y: 20 }, { x: 60, y: 60 }]), rects: null,
            },
          ],
        }),
      ],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Ластик' }));
    // The stroke runs through image (20,20)-(60,60); at scale 0.625 that is client 12-37.
    dragOn(document.querySelector('[data-eraser-interaction-layer]')!, { x: 25, y: 25 }, { x: 27, y: 26 });

    await waitFor(() => expect(replaceAnnotations).toHaveBeenCalled());
    expect(replaceAnnotations.mock.calls[0][2]).toEqual([]);
  });
});

describe('InteractiveImageCard — DESIGN field editing (M3.5 §8/§9)', () => {
  beforeEach(() => {
    mockedDocs.mockReturnValue({
      data: [documentWithField()],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
  });

  /** Select the persisted field by pressing its body, as a user would. */
  async function selectField(): Promise<HTMLElement> {
    const fieldEl = document.querySelector('[data-field-id="f1"]') as HTMLElement;
    fireEvent.pointerDown(fieldEl, { clientX: 20, clientY: 20 });
    return fieldEl;
  }

  it('moving a field persists the canonical rect', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    await selectField();
    fireEvent.mouseMove(window, { clientX: 120, clientY: 120 });
    fireEvent.mouseUp(window, { clientX: 120, clientY: 120 });

    await waitFor(() => expect(replaceFields).toHaveBeenCalled());
    const saved = replaceFields.mock.calls[0][2][0];
    expect(saved.name).toBe('field_1');
    expect(saved.x).toBeGreaterThan(10);
  });

  it('Delete removes the selected field and never touches annotations', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    await renderInDesign();
    await selectField();
    fireEvent.keyDown(window, { key: 'Delete' });

    await waitFor(() => expect(replaceFields).toHaveBeenCalled());
    expect(replaceFields.mock.calls[0][2]).toEqual([]);
    expect(replaceAnnotations).not.toHaveBeenCalled();
  });

  it('Backspace inside the answer settings input must not delete the field', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    const fieldEl = await selectField();
    fireEvent.doubleClick(fieldEl);
    const input = await screen.findByLabelText('Правильный ответ');
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(replaceFields).not.toHaveBeenCalled();
  });

  it('double-click opens Answer Settings and saving an answer persists it', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    const fieldEl = await selectField();
    fireEvent.doubleClick(fieldEl);

    const sidebar = await screen.findByTestId('pdf-field-answers-sidebar');
    expect(within(sidebar).getByText('field_1')).toBeInTheDocument();
    fireEvent.change(within(sidebar).getByLabelText('Правильный ответ'), { target: { value: 'кот' } });

    await waitFor(() => expect(replaceFields).toHaveBeenCalled());
    const saved = replaceFields.mock.calls[0][2].find((f: { name: string }) => f.name === 'field_1');
    if (saved == null) throw new Error('expected field_1 in saved fields');
    expect(saved.correctAnswers).toBe(JSON.stringify(['кот']));
  });

  it('Answer Settings restores a persisted answer on reload', async () => {
    mockedDocs.mockReturnValue({
      data: [
        documentDto({
          fields: [fieldDto('f1', 'field_1')].map((f) => ({ ...f, correctAnswers: '["кот","котик"]', caseSensitive: true })),
        }),
      ],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    await renderInDesign();
    const fieldEl = await selectField();
    fireEvent.doubleClick(fieldEl);

    const sidebar = await screen.findByTestId('pdf-field-answers-sidebar');
    expect(within(sidebar).getByLabelText('Правильный ответ')).toHaveValue('кот');
    expect(within(sidebar).getByLabelText('Допустимый вариант 1')).toHaveValue('котик');
    expect(within(sidebar).getByLabelText('Учитывать регистр')).toBeChecked();
  });
});

describe('InteractiveImageCard — two cards keep independent annotations (M3.5 §10)', () => {
  it('a stroke drawn in card A never appears in card B', async () => {
    mockMeasuredWidth();
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    mockedDocs.mockReturnValue({
      data: [documentDto(), documentDto({ id: 'doc-2', questionId: 'q20' })],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <div data-testid="card-a">
          <InteractiveImageCard block={block('q10')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
        <div data-testid="card-b">
          <InteractiveImageCard block={block('q20')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
      </QueryClientProvider>,
    );
    const cardA = within(screen.getByTestId('card-a'));
    const cardB = within(screen.getByTestId('card-b'));
    fireEvent.click(await cardA.findByRole('button', { name: 'Заполнить' }));
    fireEvent.click(await cardB.findByRole('button', { name: 'Заполнить' }));
    fireEvent.click(cardA.getByRole('button', { name: 'Карандаш' }));

    const probe = screen.getByTestId('card-a').querySelector('[data-stroke-interaction-layer]') as HTMLElement;
    dragOn(probe, { x: 100, y: 100 }, { x: 160, y: 120 });

    // Only card A's document is persisted — the stroke never reaches card B.
    // (The canvas cannot be asserted here: both cards reconcile local annotations
    // against the server snapshot, see InteractiveImageCard.tsx:283.)
    await waitFor(() => expect(replaceAnnotations).toHaveBeenCalledTimes(1));
    expect(replaceAnnotations.mock.calls[0][1]).toBe('doc-1');
    expect(replaceAnnotations.mock.calls[0][2]).toHaveLength(1);
    expect(replaceAnnotations.mock.calls.every((c) => c[1] === 'doc-1')).toBe(true);
  });

  it('a field deleted in card A never removes the field of card B', async () => {
    mockedDocs.mockReturnValue({
      data: [documentDto({ fields: [fieldDto('f1', 'field_1')] }), documentDto({ id: 'doc-2', questionId: 'q20', fields: [fieldDto('f2', 'field_2')] })],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <div data-testid="card-a">
          <InteractiveImageCard block={block('q10')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
        <div data-testid="card-b">
          <InteractiveImageCard block={block('q20')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
      </QueryClientProvider>,
    );
    const cardA = within(screen.getByTestId('card-a'));
    const cardB = within(screen.getByTestId('card-b'));
    fireEvent.click(await cardA.findByRole('button', { name: 'Заполнить' }));
    fireEvent.click(await cardB.findByRole('button', { name: 'Заполнить' }));
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');

    fireEvent.pointerDown(screen.getByTestId('card-a').querySelector('[data-field-id="f1"]')!, { clientX: 20, clientY: 20 });
    fireEvent.keyDown(window, { key: 'Delete' });

    await waitFor(() => expect(replaceFields).toHaveBeenCalledTimes(1));
    expect(replaceFields.mock.calls[0][1]).toBe('doc-1');
    expect(replaceFields.mock.calls[0][2]).toEqual([]);
    // Card B keeps its own field and is never targeted by the save.
    expect(screen.getByTestId('card-b').querySelector('[data-field-id="f2"]')).toBeInTheDocument();
  });

describe('InteractiveImageCard — TEXT_BOX font size + color (PDF parity)', () => {
  function textBoxDto(id: string, text: string, fontSize: number, color: string, sortOrder: number) {
    return {
      id, pageIndex: 0, sortOrder, type: 'TEXT_BOX', color,
      opacity: 1, width: null, points: JSON.stringify([{ x: 16, y: 16 }]), rects: null,
      textContent: text, fontSize,
    };
  }

  function seedTextBoxes(): void {
    mockedDocs.mockReturnValue({
      data: [
        documentDto({
          annotations: [
            textBoxDto('t1', 'Alpha', 14, '#000000', 0),
            textBoxDto('t2', 'Beta', 18, '#3b82f6', 1),
          ],
        }),
      ],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
  }

  /** Select a committed box the way a user does: press body, release. */
  function selectBox(id: string): HTMLElement {
    const el = document.querySelector(`[data-text-box-id="${id}"]`) as HTMLElement;
    fireEvent.pointerDown(el, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 10 });
    return el;
  }

  function fontSelect(): HTMLSelectElement {
    // MUI forwards the block aria-label to its wrapper; the native control
    // is the reliable handle (same as the browser run uses).
    const sel = screen.getByTestId('image-text-size-input').querySelector('select');
    expect(sel).not.toBeNull();
    return sel as HTMLSelectElement;
  }

  it('toolbar mirrors the selected box and applies size+color to it only', async () => {
    mockMeasuredWidth();
    seedTextBoxes();
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    await renderInDesign();

    // Select A: toolbar shows A's size, A's color swatch is active.
    const boxA = selectBox('t1');
    expect(boxA).toHaveAttribute('data-text-box-selected');
    expect(fontSelect()).toHaveValue('14');
    expect(screen.getByRole('button', { name: 'Color Black' })).toHaveAttribute('aria-pressed', 'true');

    // 24 pt + red apply immediately to the rendered box…
    fireEvent.change(fontSelect(), { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Color Red' }));
    expect(fontSelect()).toHaveValue('24');
    await waitFor(() => expect(getComputedStyle(boxA).fontSize).toBe('15px')); // 24pt @ scale 0.625

    // …and persist for A only (B keeps 18pt blue).
    await waitFor(() => {
      expect(replaceAnnotations).toHaveBeenCalled();
      const dtos = replaceAnnotations.mock.calls.at(-1)![2];
      expect(dtos.find((d) => d.id === 't1')).toMatchObject({ fontSize: 24, color: '#ef4444', textContent: 'Alpha' });
      expect(dtos.find((d) => d.id === 't2')).toMatchObject({ fontSize: 18, color: '#3b82f6', textContent: 'Beta' });
    });
  });

  it('switching selection swaps the mirrored style (A red, B blue)', async () => {
    mockMeasuredWidth();
    seedTextBoxes();
    await renderInDesign();

    selectBox('t1');
    expect(fontSelect()).toHaveValue('14');
    expect(screen.getByRole('button', { name: 'Color Black' })).toHaveAttribute('aria-pressed', 'true');

    selectBox('t2');
    expect(document.querySelector('[data-text-box-id="t1"]')).not.toHaveAttribute('data-text-box-selected');
    expect(fontSelect()).toHaveValue('18');
    expect(screen.getByRole('button', { name: 'Color Blue' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('with nothing selected the dropdown retargets the next box, never the last one', async () => {
    mockMeasuredWidth();
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    await renderInDesign();

    // Тт creates a 16pt box (tool default), selected.
    fireEvent.click(screen.getByRole('button', { name: 'Текстовый блок' }));
    const first = document.querySelector('[data-text-box-id]') as HTMLElement;
    expect(first).toHaveAttribute('data-text-box-selected');
    expect(getComputedStyle(first).fontSize).toBe('10px'); // 16pt @ scale 0.625

    // Deselect via empty canvas click (tool stays armed).
    fireEvent.pointerDown(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 400, clientY: 300 });
    fireEvent.pointerUp(document.querySelector('[data-text-placement-layer]')!, { button: 0, clientX: 400, clientY: 300 });
    expect(first).not.toHaveAttribute('data-text-box-selected');

    // Retargeting the default must not mutate the existing box…
    fireEvent.change(fontSelect(), { target: { value: '20' } });
    expect(fontSelect()).toHaveValue('20');
    expect(getComputedStyle(first).fontSize).toBe('10px');

    // …the next Тт click creates a 20pt box.
    fireEvent.click(screen.getByRole('button', { name: 'Текстовый блок' }));
    await waitFor(() => expect(document.querySelectorAll('[data-text-box-id]')).toHaveLength(2));
    const created = [...document.querySelectorAll('[data-text-box-id]')].find((el) => el !== first)!;
    expect(getComputedStyle(created).fontSize).toBe('12.5px'); // 20pt @ scale 0.625
    await waitFor(() => expect(replaceAnnotations).toHaveBeenCalled()); // debounced 450ms
  });

  }); // describe TEXT_BOX font size + color

describe('InteractiveImageCard — local field persistence + undo (IMG parity)', () => {
  beforeEach(() => {
    mockedDocs.mockReturnValue({
      data: [documentDto()],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
  });

  it('a manually created field stays visible and is saved as id:null + clientKey', async () => {
    mockMeasuredWidth();
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    const container = document.querySelector('img')!.parentElement!;
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 300, clientY: 200 });
    fireEvent.mouseUp(container, { clientX: 300, clientY: 200 });

    const field = await waitFor(() => {
      const el = document.querySelector('[data-field-id]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    expect(field).toBeInTheDocument();
    await waitFor(() => expect(replaceFields).toHaveBeenCalled(), { timeout: 2000 });
    const dtos = replaceFields.mock.calls.at(-1)![2] as Array<Record<string, unknown>>;
    expect(dtos).toHaveLength(1);
    expect(dtos[0]).toMatchObject({
      id: null,
      name: field.textContent?.includes('field_') ? field.textContent!.trim() : expect.any(String),
      fieldType: 'TEXT',
    });
    expect(typeof dtos[0].clientKey).toBe('string');
    expect(dtos[0].clientKey).toBeTruthy();
  });

  it('one Undo removes a manually added field', async () => {
    mockMeasuredWidth();
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    const container = document.querySelector('img')!.parentElement!;
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 300, clientY: 200 });
    fireEvent.mouseUp(container, { clientX: 300, clientY: 200 });
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));

    const undo = screen.getByRole('button', { name: 'Отменить' });
    expect(undo).toBeEnabled();
    fireEvent.click(undo);
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(0));
  });

  it('reconciles the server id after save so the next save sends the real id', async () => {
    mockMeasuredWidth();
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    replaceFields.mockImplementation(async (_ex, _doc, dtos) => ({
      fields: dtos.map((dto, i) => ({ ...dto, id: i === 0 ? 'server-1' : `server-${i + 1}` })),
      version: 2,
    }) as never);
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Текст' }));
    const container = document.querySelector('img')!.parentElement!;
    fireEvent.pointerDown(container, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(container, { clientX: 300, clientY: 200 });
    fireEvent.mouseUp(container, { clientX: 300, clientY: 200 });

    await waitFor(
      () => expect(document.querySelector('[data-field-id="server-1"]')).toBeInTheDocument(),
      { timeout: 2500 },
    );

    const fieldEl = document.querySelector('[data-field-id="server-1"]') as HTMLElement;
    fireEvent.pointerDown(fieldEl, { clientX: 20, clientY: 20 });
    fireEvent.mouseMove(window, { clientX: 120, clientY: 120 });
    fireEvent.mouseUp(window, { clientX: 120, clientY: 120 });
    await waitFor(() => expect(replaceFields.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 2500 });
    const secondDtos = replaceFields.mock.calls.at(-1)![2] as Array<Record<string, unknown>>;
    expect(secondDtos[0]).toMatchObject({ id: 'server-1', clientKey: null });
  });

  it('new TEXT_BOX saves textContent/fontSize with id:null + clientKey', async () => {
    mockMeasuredWidth();
    const replaceAnnotations = vi.spyOn(pdfExerciseDocumentApi, 'replaceAnnotations');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Текстовый блок' }));
    const box = await waitFor(() => {
      const el = document.querySelector('[data-text-box-id]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    const localId = box.getAttribute('data-text-box-id');
    await waitFor(() => expect(replaceAnnotations).toHaveBeenCalled(), { timeout: 2000 });
    const dtos = replaceAnnotations.mock.calls.at(-1)![2] as Array<Record<string, unknown>>;
    expect(dtos).toHaveLength(1);
    expect(dtos[0]).toMatchObject({
      id: null,
      clientKey: localId,
      type: 'TEXT_BOX',
      textContent: 'Текст',
    });
    expect(dtos[0].fontSize).toBeGreaterThan(0);
  });
});

describe('InteractiveImageCard — detection apply is a single undo step', () => {
  beforeEach(() => {
    mockedDocs.mockReturnValue({
      data: [documentDto({ fields: [fieldDto('f1', 'field_1'), fieldDto('f2', 'field_2')] })],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    mockedDetect.mockResolvedValue({
      fields: [
        { id: 'd1', pageIndex: 0, type: 'TEXT', rect: { x: 5, y: 6, width: 120, height: 20 }, name: 'detected_1', value: '', required: false, readOnly: false },
        { id: 'd2', pageIndex: 0, type: 'CHECKBOX', rect: { x: 5, y: 60, width: 24, height: 24 }, name: 'detected_2', value: false, required: false, readOnly: false },
      ],
      imageWidth: 800,
      imageHeight: 600,
      sourceType: 'IMAGE',
    });
  });

  it('apply replaces fields via id:null + clientKey and Undo restores pre-detection fields', async () => {
    const replaceFields = vi.spyOn(pdfExerciseDocumentApi, 'replaceFields');
    await renderInDesign();
    fireEvent.click(screen.getByRole('button', { name: 'Автоматически найти поля' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Применить' }));

    await waitFor(() => expect(screen.getByPlaceholderText('detected_1')).toBeInTheDocument());
    await waitFor(() => expect(replaceFields).toHaveBeenCalled(), { timeout: 2000 });
    const dtos = replaceFields.mock.calls.at(-1)![2] as Array<Record<string, unknown>>;
    expect(dtos.map((d) => d.name)).toEqual(['detected_1', 'detected_2']);
    expect(dtos[0]).toMatchObject({ id: null, clientKey: 'd1' });

    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('field_1')).toBeInTheDocument();
      expect(screen.queryByPlaceholderText('detected_1')).not.toBeInTheDocument();
    });
  });
});

  it('Answer Settings opened in card A never leaks into card B', async () => {
    mockedDocs.mockReturnValue({
      data: [documentDto({ fields: [fieldDto('f1', 'field_1')] }), documentDto({ id: 'doc-2', questionId: 'q20', fields: [fieldDto('f2', 'field_2')] })],
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof usePdfExerciseDocuments>);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <div data-testid="card-a">
          <InteractiveImageCard block={block('q10')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
        <div data-testid="card-b">
          <InteractiveImageCard block={block('q20')} exerciseId={7} collapsed={false} pinned onToggleCollapsed={() => {}} onTogglePinned={() => {}} />
        </div>
      </QueryClientProvider>,
    );
    const cardA = within(screen.getByTestId('card-a'));
    const cardB = within(screen.getByTestId('card-b'));
    fireEvent.click(await cardA.findByRole('button', { name: 'Заполнить' }));
    fireEvent.click(await cardB.findByRole('button', { name: 'Заполнить' }));

    fireEvent.pointerDown(screen.getByTestId('card-a').querySelector('[data-field-id="f1"]')!, { clientX: 20, clientY: 20 });
    fireEvent.doubleClick(screen.getByTestId('card-a').querySelector('[data-field-id="f1"]')!);
    expect(await cardA.findByTestId('pdf-field-answers-sidebar')).toBeInTheDocument();
    expect(cardB.queryByTestId('pdf-field-answers-sidebar')).not.toBeInTheDocument();
  });
});
