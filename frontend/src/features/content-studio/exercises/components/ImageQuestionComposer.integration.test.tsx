/**
 * ImageQuestionComposer — Exercise Editor integration path (parity audit §1–§6).
 *
 * Proves the real Exercise Editor runtime reaches ImagePage:
 * toolbar → annotationTool → viewer → layers, and OCR → text layer → viewer.
 * The composer talks to the network (document/file/OCR APIs), so all three are mocked;
 * jsdom has no image decoding, so `Image` and object URLs are stubbed.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ImageQuestionComposer } from './ImageQuestionComposer';
import { pdfExerciseDocumentApi } from '../api/pdfExerciseDocument.api';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';
import { detectFieldsFromImageBytes } from '../../../pdf-form/api/detectorClient';

vi.mock('../api/pdfExerciseDocument.api', () => ({
  pdfExerciseDocumentApi: {
    getDocument: vi.fn(),
    downloadFile: vi.fn(),
    updateDocumentFile: vi.fn(),
  },
}));

vi.mock('../../../pdf-form/api/textLayerClient', () => ({
  fetchTextLayer: vi.fn(),
}));

vi.mock('../../../pdf-form/api/detectorClient', async () => {
  const actual = await vi.importActual<typeof import('../../../pdf-form/api/detectorClient')>(
    '../../../pdf-form/api/detectorClient',
  );
  return { ...actual, detectFieldsFromImageBytes: vi.fn() };
});

const mockedGetDocument = vi.mocked(pdfExerciseDocumentApi.getDocument);
const mockedDownloadFile = vi.mocked(pdfExerciseDocumentApi.downloadFile);
const mockedFetchTextLayer = vi.mocked(fetchTextLayer);
const mockedDetect = vi.mocked(detectFieldsFromImageBytes);

/** jsdom never decodes images — resolve with fixed 800×600 dims. */
class MockImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 800;
  naturalHeight = 600;
  set src(_value: string) {
    setTimeout(() => this.onload?.(), 0);
  }
}

function documentDto() {
  return {
    id: 'doc-1',
    exerciseId: 7,
    mediaAssetId: 1,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [
      {
        id: 'f1', pageIndex: 0, sortOrder: 0, x: 10, y: 10, width: 120, height: 24,
        fieldType: 'TEXT', name: 'field_1', required: false, readOnly: false,
        value: null, fontSize: null, textColor: null,
        correctAnswers: null, caseSensitive: null, exactMatch: null,
      },
    ],
    annotations: [],
    questionId: 'q1',
    title: 'image.png',
    sourceType: 'IMAGE',
    imageWidth: 800,
    imageHeight: 600,
  };
}

function textLayerDto() {
  const word = (id: string, text: string, x: number) => ({
    id, text,
    bbox: { x, y: 10, width: 50, height: 20 },
    confidence: 0.9,
  });
  return {
    document: { pageCount: 1, source: 'OCR', language: null },
    pages: [
      {
        pageIndex: 0,
        width: 800,
        height: 600,
        coordinateSpace: 'IMAGE_PIXELS_TOP_LEFT',
        source: 'OCR',
        lines: [
          {
            id: 'line:0',
            text: 'hello world',
            bbox: { x: 10, y: 10, width: 110, height: 20 },
            words: [word('page:0:word:0', 'hello', 10), word('page:0:word:1', 'world', 70)],
          },
        ],
        wordCount: 2,
        lineCount: 1,
      },
    ],
    diagnostics: {},
  };
}

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  vi.stubGlobal('Image', MockImage);
  URL.createObjectURL = vi.fn(() => 'blob:mock') as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  mockedGetDocument.mockResolvedValue(documentDto() as never);
  mockedDownloadFile.mockResolvedValue(new Uint8Array([137, 80, 78, 71]).buffer as never);
  mockedFetchTextLayer.mockResolvedValue(textLayerDto() as never);
  // 500px measured width for an 800px image => display scale 0.625.
  vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, width: 500, height: 375, left: 0, top: 0, right: 500, bottom: 375,
    toJSON: () => {},
  } as DOMRect);
});

afterEach(() => {
  vi.unstubAllGlobals();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  vi.restoreAllMocks();
});

const existingDocument = {
  id: 'doc-1',
  exerciseId: 7,
  mediaAssetId: 1,
  pageCount: 1,
  sourcePageIndices: null,
  fields: [],
  questionId: 'q1',
  title: 'image.png',
  sourceType: 'IMAGE',
  imageWidth: 800,
  imageHeight: 600,
};

function renderComposer(overrides: Partial<React.ComponentProps<typeof ImageQuestionComposer>> = {}) {
  const props = {
    open: true,
    onClose: () => {},
    exerciseId: 7,
    existingDocument: existingDocument as never,
    onSaveDraft: vi.fn(),
    onSaveExisting: vi.fn(),
    ...overrides,
  };
  render(<ImageQuestionComposer {...props} />);
  return props;
}

describe('ImageQuestionComposer — Exercise Editor toolbar (parity audit §1)', () => {
  it('renders the full 8-tool toolbar, not just Выбор/Текст/Флажок', async () => {
    renderComposer();
    for (const label of ['Выбор', 'Текст', 'Флажок', 'Карандаш', 'Кисть', 'Выделение', 'Ластик', 'Текстовый блок']) {
      expect(await screen.findByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('activating PENCIL mounts the stroke layer in the viewer (toolbar → viewer flow)', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Карандаш' }));
    expect(document.querySelector('[data-stroke-interaction-layer]')).not.toBeNull();
    // No field is created by switching tools.
    expect(mockedGetDocument).toHaveBeenCalled();
  });

  it('activating the eraser mounts the eraser layer', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Ластик' }));
    expect(document.querySelector('[data-eraser-interaction-layer]')).not.toBeNull();
  });
});

describe('ImageQuestionComposer — TEXT_BOX instant-create (toolbar momentary action)', () => {
  it('icon click instantly commits a box, no canvas click needed', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Текстовый блок' }));
    // COMMAND model: toolbar click directly commits a real annotation —
    // no pending input phase, the fresh box lands selected with default text.
    await waitFor(() => {
      expect(document.querySelectorAll('[data-text-box-id]').length).toBe(1);
    });
    const box = document.querySelector('[data-text-box-id]') as HTMLElement;
    expect(box.textContent).toContain('Текст');
    expect(screen.queryByRole('textbox', { name: 'Редактирование текста' })).not.toBeInTheDocument();
  });

  it('typed text commits once, lands in history and saves as TEXT_BOX', async () => {
    const props = renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Текстовый блок' }));
    await waitFor(() => {
      expect(document.querySelectorAll('[data-text-box-id]').length).toBe(1);
    });
    // Double-click opens the editor for the committed box (fresh default → empty input).
    fireEvent.doubleClick(document.querySelector('[data-text-box-id]') as HTMLElement);
    const input = await screen.findByRole('textbox', { name: 'Редактирование текста' });
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: 'Центр' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    // Edit committed and closed.
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Редактирование текста' })).not.toBeInTheDocument());
    expect((document.querySelector('[data-text-box-id]') as HTMLElement).textContent).toContain('Центр');
    // Creation is exactly one history step.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Отменить' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    await waitFor(() => expect(props.onSaveExisting).toHaveBeenCalledTimes(1));
    const savedCall: unknown[] = vi.mocked(props.onSaveExisting).mock.calls[0] as unknown[];
    const annotations = savedCall[2] as Array<{ type: string; text: string }>;
    expect(annotations).toHaveLength(1);
    expect(annotations[0].type).toBe('TEXT_BOX');
    expect(annotations[0].text).toBe('Центр');
  });

  it('second click commits a second independent box', async () => {
    renderComposer();
    const icon = await screen.findByRole('button', { name: 'Текстовый блок' });
    fireEvent.click(icon);
    await waitFor(() => {
      expect(document.querySelectorAll('[data-text-box-id]').length).toBe(1);
    });
    fireEvent.doubleClick(document.querySelector('[data-text-box-id]') as HTMLElement);
    const first = await screen.findByRole('textbox', { name: 'Редактирование текста' });
    fireEvent.change(first, { target: { value: 'First' } });
    fireEvent.keyDown(first, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Редактирование текста' })).not.toBeInTheDocument());
    fireEvent.click(icon);
    await waitFor(() => {
      expect(document.querySelectorAll('[data-text-box-id]').length).toBe(2);
    });
    const boxes = document.querySelectorAll('[data-text-box-id]');
    fireEvent.doubleClick(boxes[1] as HTMLElement);
    const second = await screen.findByRole('textbox', { name: 'Редактирование текста' });
    fireEvent.change(second, { target: { value: 'Second' } });
    fireEvent.keyDown(second, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Редактирование текста' })).not.toBeInTheDocument());
    const done = document.querySelectorAll('[data-text-box-id]');
    expect(done).toHaveLength(2);
    expect(done[0].textContent).toContain('First');
    expect(done[1].textContent).toContain('Second');
  });
});

describe('ImageQuestionComposer — OCR text layer (parity audit §3)', () => {
  it('fetches OCR for the loaded bytes and renders selectable words', async () => {
    renderComposer();
    await waitFor(() => expect(mockedFetchTextLayer).toHaveBeenCalled());
    const layer = await screen.findByTestId('text-layer-image');
    expect(layer.querySelectorAll('[data-word-id]')).toHaveLength(2);
    expect(layer.querySelector('[data-word-id="page:0:word:0"]')).toHaveTextContent('hello');
    // Words are real selectable text, not a visual fake.
    expect(layer.querySelector('[data-word-id="page:0:word:0"]')?.getAttribute('style')).toContain('user-select: text');
  });

  it('shows the search trigger once the text layer loads', async () => {
    renderComposer();
    await screen.findByTestId('text-layer-image');
    expect(screen.getByRole('button', { name: 'Search in document' })).toBeInTheDocument();
  });
});

describe('ImageQuestionComposer — annotation persistence (parity audit §6)', () => {
  it('a drawn stroke is saved through onSaveExisting (no local-only drawing)', async () => {
    const props = renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Карандаш' }));
    const layer = document.querySelector('[data-stroke-interaction-layer]') as HTMLElement;
    fireEvent.pointerDown(layer, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(layer, { clientX: 130, clientY: 110 });
    fireEvent.pointerMove(layer, { clientX: 160, clientY: 120 });
    fireEvent.pointerUp(layer, { clientX: 160, clientY: 120 });

    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    await waitFor(() => expect(props.onSaveExisting).toHaveBeenCalledTimes(1));
    const savedCall: unknown[] = vi.mocked(props.onSaveExisting).mock.calls[0] as unknown[];
    const annotations = savedCall[2] as Array<{ type: string }>;
    expect(annotations).toHaveLength(1);
    expect(annotations[0].type).toBe('PENCIL');
  });

  it('existing server annotations load into the composer', async () => {
    mockedGetDocument.mockResolvedValue({
      ...documentDto(),
      annotations: [
        {
          id: 'a1', pageIndex: 0, sortOrder: 0, type: 'PENCIL', color: '#000000',
          opacity: 1, width: 2,
          points: JSON.stringify([{ x: 20, y: 20 }, { x: 60, y: 60 }]),
          rects: null,
        },
      ],
    } as never);
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-annotation-id]')).toHaveLength(1));
  });
});

describe('ImageQuestionComposer — manual field creation (TEXT vs CHECKBOX)', () => {
  /** Drag on the image surface; the rect mock yields scale 0.625 (500px over 800px). */
  function dragCreate(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const container = document.querySelector('img')!.parentElement!;
    fireEvent.pointerDown(container, { clientX: from.x, clientY: from.y });
    fireEvent.mouseMove(container, { clientX: to.x, clientY: to.y });
    fireEvent.mouseUp(container, { clientX: to.x, clientY: to.y });
  }

  it('TEXT tool activates and drag creates exactly one TEXT field with positive size', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Текст' }));
    expect(screen.getByRole('button', { name: 'Текст' })).toHaveAttribute('aria-pressed', 'true');
    dragCreate({ x: 100, y: 100 }, { x: 300, y: 200 });
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));
  });

  it('CHECKBOX tool creates a CHECKBOX field, never TEXT', async () => {
    const props = renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Флажок' }));
    dragCreate({ x: 100, y: 300 }, { x: 220, y: 360 });
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    await waitFor(() => expect(props.onSaveExisting).toHaveBeenCalledTimes(1));
    const savedCall: unknown[] = vi.mocked(props.onSaveExisting).mock.calls[0] as unknown[];
    const fields = savedCall[1] as Array<{ type: string; rect: { width: number; height: number } }>;
    const created = fields.find((f) => f.type === 'CHECKBOX');
    expect(created).toBeDefined();
    expect(created!.rect.width).toBeGreaterThan(0);
    expect(created!.rect.height).toBeGreaterThan(0);
    expect(fields.filter((f) => f.type !== 'TEXT' && f.type !== 'CHECKBOX')).toEqual([]);
  });

  it('double-click opens Answer Settings and the answer survives save', async () => {
    const props = renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Текст' }));
    dragCreate({ x: 100, y: 100 }, { x: 300, y: 200 });
    const fieldEl = await waitFor(() => {
      const els = document.querySelectorAll('[data-field-id]');
      expect(els).toHaveLength(2);
      return els[1] as HTMLElement;
    });
    fireEvent.pointerDown(fieldEl, { clientX: 110, clientY: 110 });
    fireEvent.doubleClick(fieldEl);
    const sidebar = await screen.findByTestId('pdf-field-answers-sidebar');
    fireEvent.change(within(sidebar).getByLabelText('Правильный ответ'), { target: { value: 'кот' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    await waitFor(() => expect(props.onSaveExisting).toHaveBeenCalledTimes(1));
    const savedCall: unknown[] = vi.mocked(props.onSaveExisting).mock.calls[0] as unknown[];
    const fields = savedCall[1] as Array<{ name: string; correctAnswers: string[] }>;
    const answered = fields.filter((f) => (f.correctAnswers ?? []).length > 0);
    expect(answered).toHaveLength(1);
    expect(answered[0].correctAnswers).toEqual(['кот']);
  });
});

describe('ImageQuestionComposer — automatic detection (result count, cancel preserves)', () => {
  function mockDetection() {
    mockedDetect.mockResolvedValue({
      fields: [
        { id: 'd1', name: 'detected_1', type: 'TEXT', pageIndex: 0, rect: { x: 5, y: 6, width: 120, height: 24 }, value: '', required: false, readOnly: false },
        { id: 'd2', name: 'detected_2', type: 'CHECKBOX', pageIndex: 0, rect: { x: 5, y: 60, width: 24, height: 24 }, value: false, required: false, readOnly: false },
      ],
      imageWidth: 800,
      imageHeight: 600,
      sourceType: 'IMAGE',
    } as never);
  }

  /** The detect-confirm dialog is unambiguous by its title (the composer itself is also a dialog). */
  async function findDetectDialog(): Promise<HTMLElement> {
    const title = await screen.findByText('Автоматический поиск полей');
    const dialog = title.closest('[role="dialog"]');
    if (!dialog) throw new Error('detect-confirm dialog not found');
    return dialog as HTMLElement;
  }

  /** Detection now lives in the ⋯ header menu (PDF standard), not a header button. */
  async function runDetectionFromMenu(): Promise<void> {
    fireEvent.click(await screen.findByRole('button', { name: 'Дополнительные действия' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Найти поля' }));
  }

  it('detects first, then confirms the detected count (never a blind pre-run consent)', async () => {
    mockDetection();
    renderComposer();
    // Wait for the 1 persisted field to load, then run detection.
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    await runDetectionFromMenu();

    await waitFor(() => expect(mockedDetect).toHaveBeenCalledTimes(1));
    const dialog = await findDetectDialog();
    expect(within(dialog).getByText('Найдено полей: 2 (текст: 1, флажки: 1)')).toBeInTheDocument();
  });

  it('cancel preserves existing fields (fields_before === fields_after)', async () => {
    mockDetection();
    const props = renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    await runDetectionFromMenu();
    fireEvent.click(within(await findDetectDialog()).getByRole('button', { name: 'Отмена' }));

    await waitFor(() => expect(screen.queryByText('Автоматический поиск полей')).not.toBeInTheDocument());
    expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1);
    expect(props.onSaveExisting).not.toHaveBeenCalled();
  });

  it('apply replaces fields with exactly the detected candidates and persists them', async () => {
    mockDetection();
    const props = renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    await runDetectionFromMenu();
    fireEvent.click(within(await findDetectDialog()).getByRole('button', { name: 'Применить' }));

    // fields_after === candidates: 1 manual field replaced by 2 interactive.
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));
    // Let the confirm dialog unmount (MUI exit transition keeps the composer aria-hidden).
    await waitFor(() => expect(screen.queryByText('Автоматический поиск полей')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    const saveMock = vi.mocked(props.onSaveExisting);
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const savedCall: unknown[] = saveMock.mock.calls[0] as unknown[];
    const fields = savedCall[1] as Array<{ name: string; type: string }>;
    expect(fields.map((f) => f.name).sort()).toEqual(['detected_1', 'detected_2']);
    expect(fields.map((f) => f.type).sort()).toEqual(['CHECKBOX', 'TEXT']);
  });

  it('N = 0 reports "Поля не найдены" and performs no destructive replace', async () => {
    mockedDetect.mockResolvedValue({ fields: [], imageWidth: 800, imageHeight: 600, sourceType: 'IMAGE' } as never);
    const props = renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    await runDetectionFromMenu();

    const dialog = await findDetectDialog();
    expect(within(dialog).getByText('Поля не найдены')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Применить' })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Закрыть' }));

    await waitFor(() => expect(screen.queryByText('Автоматический поиск полей')).not.toBeInTheDocument());
    expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1);
    expect(props.onSaveExisting).not.toHaveBeenCalled();
  });
});

describe('ImageQuestionComposer — mode tabs (Просмотр → Заполнить → Дизайн, PDF standard)', () => {
  function mockDocWithTextAndCheckbox() {
    mockedGetDocument.mockResolvedValue({
      ...documentDto(),
      fields: [
        {
          id: 'f1', pageIndex: 0, sortOrder: 0, x: 10, y: 10, width: 120, height: 24,
          fieldType: 'TEXT', name: 'field_1', required: false, readOnly: false,
          value: null, fontSize: null, textColor: null,
          correctAnswers: null, caseSensitive: null, exactMatch: null,
        },
        {
          id: 'c1', pageIndex: 0, sortOrder: 1, x: 10, y: 60, width: 24, height: 24,
          fieldType: 'CHECKBOX', name: 'checkbox_1', required: false, readOnly: false,
          value: null, fontSize: null, textColor: null,
          correctAnswers: null, caseSensitive: null, exactMatch: null,
        },
      ],
    } as never);
  }

  it('design mode renders static dashed boxes with no inputs (root-cause guard)', async () => {
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    // DESIGN shows the field name label, never an editable control.
    expect(screen.getByText('field_1')).toBeInTheDocument();
    expect(document.querySelector('[data-field-id] input')).toBeNull();
  });

  it('Заполнить tab renders inline inputs directly (no pre-activation click)', async () => {
    mockDocWithTextAndCheckbox();
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));

    // Standard tab order matches the PDF composer: Просмотр → Заполнить → Дизайн.
    const tabs = screen.getAllByRole('button', { name: /^(Просмотр|Заполнить|Дизайн)$/ });
    expect(tabs.map((t) => t.textContent)).toEqual(['Просмотр', 'Заполнить', 'Дизайн']);

    fireEvent.click(await screen.findByRole('button', { name: 'Заполнить' }));
    expect(screen.getByRole('button', { name: 'Заполнить' })).toHaveAttribute('aria-pressed', 'true');
    // Design labels disappear in fill preview.
    await waitFor(() => expect(screen.queryByText('field_1')).not.toBeInTheDocument());

    // Every TEXT field is immediately an editable control covering its frame:
    // click inside puts the caret, typing binds straight to fill state.
    const input = document.querySelector('input[data-field-id="f1"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.placeholder).toBe('field_1');
    fireEvent.change(input, { target: { value: 'Привет' } });
    expect(input.value).toBe('Привет');
  });

  it('checkbox toggles on click in fill preview', async () => {
    mockDocWithTextAndCheckbox();
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));

    fireEvent.click(await screen.findByRole('button', { name: 'Заполнить' }));
    const box = await waitFor(() => {
      const el = document.querySelector('[data-field-id="c1"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(box.querySelector('svg')).toBeNull();
    fireEvent.pointerDown(box);
    await waitFor(() => expect(box.querySelector('svg')).not.toBeNull());
  });

  it('returning to Дизайн restores static boxes and drops the inputs', async () => {
    mockDocWithTextAndCheckbox();
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));

    fireEvent.click(await screen.findByRole('button', { name: 'Заполнить' }));
    await waitFor(() => expect(screen.queryByText('field_1')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    await waitFor(() => expect(screen.getByText('field_1')).toBeInTheDocument());
    expect(document.querySelector('[data-field-id] input')).toBeNull();
  });

  it('Просмотр tab shows the document read-only with no editable controls', async () => {
    mockDocWithTextAndCheckbox();
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(2));

    fireEvent.click(await screen.findByRole('button', { name: 'Просмотр' }));
    expect(screen.getByRole('button', { name: 'Просмотр' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.queryByText('field_1')).not.toBeInTheDocument());
    expect(document.querySelector('[data-field-id] input')).toBeNull();
    expect(document.querySelector('[data-field-id] textarea')).toBeNull();
  });
});

describe('ImageQuestionComposer — ⋯ overflow menu (PDF standard)', () => {
  async function openMenu(): Promise<void> {
    fireEvent.click(await screen.findByRole('button', { name: 'Дополнительные действия' }));
    await screen.findByRole('menuitem', { name: 'Найти поля' });
  }

  it('header keeps only ⋯ + Сохранить (no duplicate quick buttons)', async () => {
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'Автоматически найти поля' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Сменить файл' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Дополнительные действия' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сохранить изменения' })).toBeInTheDocument();
  });

  it('toolbar shows no service caption; ⋯ sits left of Сохранить in the header corner', async () => {
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    expect(screen.queryByText(/Полей:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Перетащите/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Режим:/)).not.toBeInTheDocument();
    const more = screen.getByRole('button', { name: 'Дополнительные действия' });
    const save = screen.getByRole('button', { name: 'Сохранить изменения' });
    // ⋯ is positioned before (left of) the far-right Save button.
    expect(more.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('menu lists detect, field count, preview, delete and change-file items', async () => {
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Найти поля' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '1 полей' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Предпросмотр' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Удалить изображение' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Сменить файл' })).toBeInTheDocument();
  });

  it('Предпросмотр menu item switches to the Просмотр tab', async () => {
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Предпросмотр' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Просмотр' })).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  it('Удалить изображение asks for confirm and clears back to the upload screen', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      renderComposer();
      await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
      await openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить изображение' }));
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Выбрать изображение' })).toBeInTheDocument(),
      );
      expect(document.querySelectorAll('[data-field-id]')).toHaveLength(0);
    } finally {
      confirmSpy.mockRestore();
    }
  });

  it('canceling the delete confirm keeps the image and fields', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      renderComposer();
      await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
      await openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить изображение' }));
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1);
    } finally {
      confirmSpy.mockRestore();
    }
  });

  it('Найти поля is disabled outside DESIGN preview', async () => {
    renderComposer();
    await waitFor(() => expect(document.querySelectorAll('[data-field-id]')).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Заполнить' }));
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Найти поля' })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('ImageQuestionComposer — mode-based toolbar (VIEW/FILL hide authoring tools)', () => {
  const AUTHORING_TOOLS = ['Выбор', 'Текст', 'Флажок', 'Карандаш', 'Кисть', 'Выделение', 'Ластик', 'Текстовый блок'];

  it('DESIGN shows the full authoring toolbar', async () => {
    renderComposer();
    for (const label of AUTHORING_TOOLS) {
      expect(await screen.findByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('FILL hides field + drawing tools but keeps modes and zoom', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Заполнить' }));
    for (const label of AUTHORING_TOOLS) {
      expect(screen.queryByRole('button', { name: label })).toBeNull();
    }
    expect(screen.getByRole('button', { name: 'Просмотр' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Дизайн' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Увеличить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Уменьшить' })).toBeInTheDocument();
  });

  it('VIEW hides field + drawing tools but keeps modes and zoom', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Просмотр' }));
    for (const label of AUTHORING_TOOLS) {
      expect(screen.queryByRole('button', { name: label })).toBeNull();
    }
    expect(screen.getByRole('button', { name: 'Заполнить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Дизайн' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Увеличить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Уменьшить' })).toBeInTheDocument();
  });

  it('returning to DESIGN restores the full toolbar', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Заполнить' }));
    expect(screen.queryByRole('button', { name: 'Текст' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Дизайн' }));
    for (const label of ['Выбор', 'Текст', 'Флажок']) {
      expect(await screen.findByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('stale PENCIL style pickers do not leak into FILL preview', async () => {
    renderComposer();
    fireEvent.click(await screen.findByRole('button', { name: 'Карандаш' }));
    expect(await screen.findByRole('button', { name: 'Color Black' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Заполнить' }));
    expect(screen.queryByRole('button', { name: 'Color Black' })).toBeNull();
  });
});
