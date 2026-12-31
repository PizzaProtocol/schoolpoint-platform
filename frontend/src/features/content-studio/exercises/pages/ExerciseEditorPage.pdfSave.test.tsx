import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { ConflictError } from '../../../../shared/api/errors/ConflictError';

const captured = vi.hoisted(() => ({
  composerProps: null as null | Record<string, unknown>,
  imageComposerProps: null as null | Record<string, unknown>,
  docs: [] as unknown[],
  replaceFields: vi.fn(),
  replaceAnnotations: vi.fn(),
  createDocument: vi.fn(),
  updateSourcePageIndices: vi.fn(),
  questionsCreate: vi.fn(),
  questionsDelete: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ exerciseId: '42' }),
  useNavigate: () => vi.fn(),
  useBlocker: () => ({ state: 'unblocked', proceed: vi.fn(), reset: vi.fn() }),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: captured.invalidateQueries }),
}));

const exerciseFixture = {
  id: 42,
  code: 'EX-000042',
  title: 'Упражнение',
  description: 'Описание',
  exerciseType: 'TASK',
  basePoints: 10,
  estimatedTimeMinutes: 15,
  status: 'DRAFT',
  topicId: null,
  schoolId: 1,
  subjectId: 10,
  purpose: null,
  language: null,
  visibilityScope: 'PRIVATE',
  usageCount: 0,
  questionsCount: 0,
  totalPoints: 0,
  averageDifficultyLevel: 3,
  gradeIds: [],
  topicIds: [],
  tagIds: [],
  version: 1,
  createdAt: '2026-08-01T10:00:00Z',
  updatedAt: '2026-08-01T10:00:00Z',
};

const mutation = () => ({ isPending: false, mutate: vi.fn(), mutateAsync: vi.fn() });

vi.mock('../hooks/useExercises', () => ({
  useExercise: () => ({ data: exerciseFixture, isLoading: false, error: null }),
  useCreateExercise: () => mutation(),
  useUpdateExercise: () => mutation(),
  usePublishExercise: () => mutation(),
  useUnpublishExercise: () => mutation(),
  useArchiveExercise: () => mutation(),
  useRestoreExercise: () => mutation(),
  useDeleteExercise: () => mutation(),
  useCopyExercise: () => mutation(),
}));

vi.mock('../../questions/hooks/useQuestions', () => ({
  useQuestionsByExercise: () => ({ data: [] }),
  useDeleteQuestion: () => mutation(),
  useUpdateQuestion: () => mutation(),
  questionKeys: {
    all: ['questions'],
    byExercise: (exerciseId: number) => ['questions', 'byExercise', exerciseId],
  },
}));

vi.mock('../hooks/usePdfExerciseDocuments', () => ({
  usePdfExerciseDocuments: () => ({ data: captured.docs }),
  useUpdatePdfDocumentTitle: () => mutation(),
}));

vi.mock('../../../../shared/rbac', () => ({
  usePermissions: () => ({ hasPermission: () => true }),
  PermissionCode: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));

vi.mock('../../../../shared/context/academic/useAcademicContext', () => ({
  useAcademicContext: () => ({ programId: null, gradeId: null, subjectId: null, schoolId: 1 }),
}));

vi.mock('../../../../shared/design-system/components/ConfirmDialog', () => ({
  ConfirmDialog: () => null,
}));
vi.mock('../../../../shared/utils/date-utils', () => ({ formatDateTime: (v: string) => v }));

vi.mock('../../../document-export/components/DocumentPreview', () => ({ DocumentPreview: () => null }));
vi.mock('../../../document-export/components/ExportPdfButton', () => ({ ExportPdfButton: () => null }));
vi.mock('../../../document-export/hooks/useDocumentExport', () => ({
  useDocumentExport: () => ({
    document: null,
    fetchExerciseForExport: vi.fn(),
    fetchExerciseFromApi: vi.fn(),
  }),
}));
vi.mock('../../../document-export/hooks/usePdfExport', () => ({
  usePdfExport: () => ({ isExporting: false, exportPdf: vi.fn() }),
}));
vi.mock('../../../reference/tags/hooks/useTags', () => ({ useCreateTag: () => mutation() }));
vi.mock('../../../reference/tags/components/TagDialog', () => ({ TagDialog: () => null }));
vi.mock('../../activities/constants/activityLabels', () => ({
  QUESTION_TYPE_LABELS: {},
  EXERCISE_TYPE_LABELS: { TASK: 'Задание' },
  EXERCISE_STATUS_LABELS: { DRAFT: 'Черновик' },
  QUESTION_DIFFICULTY_LABELS: {},
}));

vi.mock('../components/AttachExerciseToLessonDialog', () => ({ AttachExerciseToLessonDialog: () => null }));
vi.mock('../components/QuestionComposer', () => ({ QuestionComposer: () => null }));
vi.mock('../components/ExerciseSolverDialog', () => ({ ExerciseSolverDialog: () => null }));
vi.mock('../components/ImageQuestionComposer', () => ({
  ImageQuestionComposer: (props: Record<string, unknown>) => {
    captured.imageComposerProps = props;
    return null;
  },
}));
vi.mock('../components/ExerciseAudioSection', () => ({ ExerciseAudioSection: () => null }));
vi.mock('../components/SubjectSelector', () => ({ SubjectSelector: () => null }));
vi.mock('../components/ProgramGradeMultiSelect', () => ({ ProgramGradeMultiSelect: () => null }));
vi.mock('../components/TopicMultiSelect', () => ({ TopicMultiSelect: () => null }));
vi.mock('../components/TagInput', () => ({ TagInput: () => null }));
vi.mock('../components/VisibilitySelect', () => ({ VisibilitySelect: () => null }));

vi.mock('../components/PdfQuestionComposer', () => ({
  PdfQuestionComposer: (props: Record<string, unknown>) => {
    captured.composerProps = props;
    return <div data-testid="pdf-question-composer" />;
  },
}));

vi.mock('../../questions/api/questions.api', () => ({
  questionsApi: {
    create: captured.questionsCreate,
    delete: captured.questionsDelete,
  },
}));

vi.mock('../api/pdfExerciseDocument.api', () => ({
  pdfExerciseDocumentApi: {
    createDocument: captured.createDocument,
    replaceFields: captured.replaceFields,
    replaceAnnotations: captured.replaceAnnotations,
    updateSourcePageIndices: captured.updateSourcePageIndices,
  },
}));

import { ExerciseEditorPage } from './ExerciseEditorPage';

const PAGE_FIELD_DTO = {
  id: 'field-1',
  pageIndex: 0,
  sortOrder: 0,
  x: 10,
  y: 20,
  width: 120,
  height: 24,
  fieldType: 'TEXT',
  name: 'answer',
  required: true,
  readOnly: false,
  value: 'Ответ',
  fontSize: 14,
  textColor: '#123456',
  correctAnswers: JSON.stringify(['Ответ', 'ответ']),
  caseSensitive: true,
  exactMatch: true,
  clientKey: null,
};

const PAGE_ANNOTATION_DTO = {
  id: 'ann-1',
  pageIndex: 0,
  sortOrder: 0,
  type: 'TEXT_BOX',
  color: '#ef4444',
  opacity: 1,
  width: null,
  points: JSON.stringify([{ x: 10, y: 20 }]),
  rects: null,
  textContent: 'Пояснение',
  fontSize: 16,
  clientKey: null,
};

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'doc-1',
    version: 4,
    exerciseId: 42,
    mediaAssetId: 1,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [PAGE_FIELD_DTO],
    annotations: [PAGE_ANNOTATION_DTO],
    questionId: null,
    title: 'test.pdf',
    sourceType: 'PDF',
    pageGeometry: [
      { pageIndex: 0, widthPt: 612, heightPt: 792, rotation: 0, cropBoxX: 0, cropBoxY: 0, cropBoxWidth: 612, cropBoxHeight: 792 },
    ],
    isDeleted: false,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <ThemeProvider theme={createTheme()}>
      <ExerciseEditorPage />
    </ThemeProvider>,
  );
}

async function openLegacyComposer() {
  renderPage();
  const openButton = await screen.findByRole('button', { name: 'Открыть' });
  fireEvent.click(openButton);
  await waitFor(() => expect(captured.composerProps).not.toBeNull());
  return captured.composerProps!;
}

async function openImageComposer() {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Добавить' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Интерактивное изображение/ }));
  await waitFor(() => expect(captured.imageComposerProps).not.toBeNull());
  return captured.imageComposerProps!;
}

function makeImageDoc(overrides: Record<string, unknown> = {}) {
  return {
    id: 'doc-img',
    version: 4,
    exerciseId: 42,
    mediaAssetId: 1,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [
      {
        id: 'field-1', pageIndex: 0, sortOrder: 0, x: 10, y: 20, width: 120, height: 24,
        fieldType: 'TEXT', name: 'answer', required: false, readOnly: false,
        value: null, fontSize: 16, textColor: '#000000',
        correctAnswers: null, caseSensitive: false, exactMatch: false, clientKey: null,
      },
    ],
    annotations: [
      {
        id: 'ann-1', pageIndex: 0, sortOrder: 0, type: 'TEXT_BOX', color: '#000000',
        opacity: 1, width: null, points: JSON.stringify([{ x: 10, y: 20 }]), rects: null,
        textContent: 'Старый текст', fontSize: 16, clientKey: null,
      },
    ],
    questionId: null,
    title: 'image.png',
    sourceType: 'IMAGE',
    imageWidth: 800,
    imageHeight: 600,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  captured.composerProps = null;
  captured.imageComposerProps = null;
  captured.docs = [makeDoc()];
  captured.questionsCreate.mockResolvedValue({ id: 'q-new' });
  captured.questionsDelete.mockResolvedValue(undefined);
  captured.invalidateQueries.mockResolvedValue(undefined);
});

describe('ExerciseEditorPage E1.3 PDF save pipeline', () => {
  it('existing document with unchanged annotations skips replaceAnnotations (even non-empty snapshot)', async () => {
    captured.replaceFields.mockResolvedValue({
      fields: [{ ...PAGE_FIELD_DTO, id: 'field-1' }],
      version: 5,
    });
    const props = await openLegacyComposer();
    const fields = [{
      id: 'field-1', name: 'answer', type: 'TEXT' as const, pageIndex: 0,
      rect: { x: 10, y: 20, width: 120, height: 24 }, value: 'Ответ', required: true,
      readOnly: false, fontSize: 14, textColor: '#123456',
      correctAnswers: ['Ответ', 'ответ'], caseSensitive: true, exactMatch: true,
    }];
    const annotations = [{
      id: 'ann-1', pageIndex: 0, type: 'TEXT_BOX' as const, color: '#ef4444', opacity: 1,
      points: [{ x: 10, y: 20 }], text: 'Пояснение', fontSize: 16, sortOrder: 0, createdAt: 123,
    }];

    let result: unknown;
    await act(async () => {
      result = await (props.onSaveExisting as (...args: unknown[]) => Promise<unknown>)(
        'doc-1', fields, null, 4, annotations,
      );
    });

    expect(captured.replaceFields).toHaveBeenCalledTimes(1);
    const fieldDtos = captured.replaceFields.mock.calls[0][2];
    expect(captured.replaceFields.mock.calls[0][3]).toBe(4);
    expect(fieldDtos[0]).toMatchObject({
      id: 'field-1',
      correctAnswers: JSON.stringify(['Ответ', 'ответ']),
      caseSensitive: true,
      exactMatch: true,
      textColor: '#123456',
      clientKey: null,
    });
    expect(captured.replaceAnnotations).not.toHaveBeenCalled();
    expect(captured.updateSourcePageIndices).not.toHaveBeenCalled();
    expect(result).toMatchObject({ version: 5 });
  });

  it('empty annotations (empty -> empty) also skip replaceAnnotations', async () => {
    captured.docs = [makeDoc({ annotations: [] })];
    captured.replaceFields.mockResolvedValue({
      fields: [{ ...PAGE_FIELD_DTO, id: 'field-1' }],
      version: 5,
    });
    const props = await openLegacyComposer();

    await act(async () => {
      await (props.onSaveExisting as (...args: unknown[]) => Promise<unknown>)(
        'doc-1', [], null, 4, [],
      );
    });

    expect(captured.replaceAnnotations).not.toHaveBeenCalled();
  });

  it('strict order: source indices → replaceFields → replaceAnnotations with ETag-incremented expectedVersion', async () => {
    captured.docs = [makeDoc({ annotations: [], sourcePageIndices: [0] })];
    const updatedStructural = makeDoc({ annotations: [], sourcePageIndices: [0, 1], version: 5 });
    captured.updateSourcePageIndices.mockResolvedValue(updatedStructural);
    captured.replaceFields.mockResolvedValue({
      fields: [
        { ...PAGE_FIELD_DTO, id: 'server-field-1', clientKey: 'local-field-1' },
      ],
      version: 7,
    });
    captured.replaceAnnotations.mockResolvedValue({
      annotations: [
        { ...PAGE_ANNOTATION_DTO, id: 'server-ann-1', clientKey: 'local-ann-1' },
      ],
      version: 8,
    });
    const props = await openLegacyComposer();
    const fields = [{
      id: 'local-field-1', name: 'answer', type: 'TEXT' as const, pageIndex: 0,
      rect: { x: 10, y: 20, width: 120, height: 24 }, value: 'Ответ', required: true,
      readOnly: false, fontSize: 14, textColor: '#123456',
      correctAnswers: ['Ответ', 'ответ'], caseSensitive: true, exactMatch: true,
    }];
    const annotations = [{
      id: 'local-ann-1', pageIndex: 0, type: 'TEXT_BOX' as const, color: '#ef4444', opacity: 1,
      points: [{ x: 10, y: 20 }], text: 'Пояснение', fontSize: 16, sortOrder: 0, createdAt: 123,
    }];

    let result: Record<string, unknown> | undefined;
    await act(async () => {
      result = await (props.onSaveExisting as (...args: unknown[]) => Promise<Record<string, unknown>>)(
        'doc-1', fields, [0, 1], 4, annotations,
      );
    });

    expect(captured.updateSourcePageIndices).toHaveBeenCalledWith(42, 'doc-1', [0, 1]);
    expect(captured.replaceFields.mock.calls[0][3]).toBe(5);
    expect(captured.replaceAnnotations.mock.calls[0][3]).toBe(7);
    expect(captured.updateSourcePageIndices.mock.invocationCallOrder[0])
      .toBeLessThan(captured.replaceFields.mock.invocationCallOrder[0]);
    expect(captured.replaceFields.mock.invocationCallOrder[0])
      .toBeLessThan(captured.replaceAnnotations.mock.invocationCallOrder[0]);
    expect(result).toMatchObject({
      version: 8,
      fieldIdMap: { 'local-field-1': 'server-field-1' },
      annotationIdMap: { 'local-ann-1': 'server-ann-1' },
    });
    expect(captured.replaceFields.mock.calls[0][2][0]).toMatchObject({
      id: null,
      clientKey: 'local-field-1',
      correctAnswers: JSON.stringify(['Ответ', 'ответ']),
    });
    expect(captured.replaceAnnotations.mock.calls[0][2][0]).toMatchObject({
      id: null,
      clientKey: 'local-ann-1',
      textContent: 'Пояснение',
      points: JSON.stringify([{ x: 10, y: 20 }]),
    });
  });

  it('second save after annotation creation uses server ID and unchanged annotations stay skipped', async () => {
    captured.docs = [makeDoc({ annotations: [], version: 3 })];
    captured.replaceFields
      .mockResolvedValueOnce({ fields: [{ ...PAGE_FIELD_DTO, id: 'field-1' }], version: 4 })
      .mockResolvedValueOnce({ fields: [{ ...PAGE_FIELD_DTO, id: 'field-1' }], version: 6 });
    captured.replaceAnnotations.mockResolvedValueOnce({
      annotations: [{ ...PAGE_ANNOTATION_DTO, id: 'server-ann-1', clientKey: 'local-ann-1' }],
      version: 5,
    });
    const props = await openLegacyComposer();
    const save = props.onSaveExisting as (...args: unknown[]) => Promise<Record<string, unknown>>;
    const fields = [{
      id: 'field-1', name: 'answer', type: 'TEXT' as const, pageIndex: 0,
      rect: { x: 10, y: 20, width: 120, height: 24 }, value: 'Ответ', required: true,
      readOnly: false, fontSize: 14, textColor: '#123456',
      correctAnswers: ['Ответ'],
    }];
    const localAnn = {
      id: 'local-ann-1', pageIndex: 0, type: 'TEXT_BOX' as const, color: '#ef4444', opacity: 1,
      points: [{ x: 10, y: 20 }], text: 'Пояснение', fontSize: 16, sortOrder: 0, createdAt: 1,
    };

    let first: Record<string, unknown> | undefined;
    await act(async () => {
      first = await save('doc-1', fields, null, 3, [localAnn]);
    });
    expect(first?.annotationIdMap).toEqual({ 'local-ann-1': 'server-ann-1' });
    expect((first?.savedFields as Array<{ id: string }>)[0].id).toBe('field-1');

    // Unchanged reconciled annotation → skip replaceAnnotations.
    const serverAnn = { ...localAnn, id: 'server-ann-1' };
    await act(async () => {
      await save('doc-1', fields, null, 4, [serverAnn]);
    });
    expect(captured.replaceAnnotations).toHaveBeenCalledTimes(1);

    // Changed annotation → second replaceAnnotations sends server id (no local clientKey/id:null).
    await act(async () => {
      await save('doc-1', fields, null, 6, [{ ...serverAnn, color: '#3b82f6' }]);
    });
    expect(captured.replaceAnnotations).toHaveBeenCalledTimes(2);
    const secondDtos = captured.replaceAnnotations.mock.calls[1][2];
    expect(secondDtos[0]).toMatchObject({
      id: 'server-ann-1',
      clientKey: null,
      color: '#3b82f6',
    });
  });

  it('new immediate PDF with annotations: create → replaceFields → replaceAnnotations with incremental expectedVersion', async () => {
    captured.createDocument.mockResolvedValue({
      id: 'doc-new', version: 1, exerciseId: 42, mediaAssetId: 2, pageCount: 1,
      sourcePageIndices: null, fields: [], annotations: [], questionId: 'q-new',
      title: 'new.pdf', pageGeometry: null,
    });
    captured.replaceFields.mockResolvedValue({
      fields: [{ ...PAGE_FIELD_DTO, id: 'server-field-new', clientKey: 'local-field-new' }],
      version: 2,
    });
    captured.replaceAnnotations.mockResolvedValue({
      annotations: [{ ...PAGE_ANNOTATION_DTO, id: 'server-ann-new', clientKey: 'local-ann-new' }],
      version: 3,
    });
    const props = await openLegacyComposer();
    const draft = {
      id: 'draft-1',
      exerciseId: 42,
      fileName: 'new.pdf',
      pageCount: 1,
      fields: [{
        id: 'local-field-new', name: 'answer', type: 'TEXT', pageIndex: 0,
        rect: { x: 10, y: 20, width: 120, height: 24 }, value: 'Ответ', required: true,
        readOnly: false, fontSize: 14, textColor: '#123456',
        correctAnswers: ['Ответ'],
      }],
      annotations: [{
        id: 'local-ann-new', pageIndex: 0, type: 'TEXT_BOX', color: '#ef4444', opacity: 1,
        points: [{ x: 10, y: 20 }], text: 'Пояснение', fontSize: 16, sortOrder: 0, createdAt: 1,
      }],
      sourcePageIndices: null,
      pdfBuffer: new ArrayBuffer(8),
      pageGeometry: null,
      createdAt: '2026-08-01T10:00:00Z',
    };

    await act(async () => {
      await (props.onSaveDraft as (draft: unknown) => Promise<void>)(draft);
    });

    expect(captured.questionsCreate).toHaveBeenCalledTimes(1);
    expect(captured.createDocument).toHaveBeenCalledTimes(1);
    expect(captured.replaceFields).toHaveBeenCalledTimes(1);
    expect(captured.replaceFields.mock.calls[0][3]).toBe(1);
    expect(captured.replaceFields.mock.calls[0][2][0]).toMatchObject({
      id: null,
      clientKey: 'local-field-new',
      correctAnswers: JSON.stringify(['Ответ']),
    });
    expect(captured.replaceAnnotations).toHaveBeenCalledTimes(1);
    expect(captured.replaceAnnotations.mock.calls[0][3]).toBe(2);
    expect(captured.replaceAnnotations.mock.calls[0][2][0]).toMatchObject({
      id: null,
      clientKey: 'local-ann-new',
      textContent: 'Пояснение',
    });
    expect(captured.createDocument.mock.invocationCallOrder[0])
      .toBeLessThan(captured.replaceFields.mock.invocationCallOrder[0]);
    expect(captured.replaceFields.mock.invocationCallOrder[0])
      .toBeLessThan(captured.replaceAnnotations.mock.invocationCallOrder[0]);
  });

  it('new immediate PDF without annotations does not call replaceAnnotations', async () => {
    captured.createDocument.mockResolvedValue({
      id: 'doc-empty', version: 1, exerciseId: 42, mediaAssetId: 2, pageCount: 1,
      sourcePageIndices: null, fields: [], annotations: [], questionId: 'q-new',
      title: 'empty.pdf', pageGeometry: null,
    });
    const props = await openLegacyComposer();
    const draft = {
      id: 'draft-2', exerciseId: 42, fileName: 'empty.pdf', pageCount: 1,
      fields: [], annotations: [], sourcePageIndices: null,
      pdfBuffer: new ArrayBuffer(8), pageGeometry: null, createdAt: '2026-08-01T10:00:00Z',
    };

    await act(async () => {
      await (props.onSaveDraft as (draft: unknown) => Promise<void>)(draft);
    });

    expect(captured.createDocument).toHaveBeenCalledTimes(1);
    expect(captured.replaceFields).not.toHaveBeenCalled();
    expect(captured.replaceAnnotations).not.toHaveBeenCalled();
  });


  it('E1.5: 409 conflict shows user-facing error and keeps composer open with local edits', async () => {
    captured.replaceFields.mockRejectedValueOnce(
      new ConflictError('Document doc-1 version mismatch: expected 4, current 9', 'BUSINESS_CONFLICT'),
    );
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const props = await openLegacyComposer();
    const fields = [{
      id: 'field-1', name: 'answer', type: 'TEXT' as const, pageIndex: 0,
      rect: { x: 10, y: 20, width: 120, height: 24 }, value: 'Ответ', required: true,
      readOnly: false, fontSize: 14, textColor: '#123456',
      correctAnswers: ['Ответ'],
    }];

    try {
      await act(async () => {
        await expect(
          (props.onSaveExisting as (...args: unknown[]) => Promise<unknown>)(
            'doc-1', fields, null, 4, [],
          ),
        ).rejects.toBeInstanceOf(ConflictError);
      });
    } finally {
      consoleErrorSpy.mockRestore();
    }

    expect(await screen.findByText(/Документ был изменён в другой сессии/)).toBeInTheDocument();
    expect(screen.getByTestId('pdf-question-composer')).toBeInTheDocument();
  });

  it('new immediate IMAGE: fields/annotations sent with id:null + clientKey, TEXT_BOX text preserved', async () => {
    captured.createDocument.mockResolvedValue({
      id: 'doc-img-new', version: 1, exerciseId: 42, mediaAssetId: 2, pageCount: 1,
      sourcePageIndices: null, fields: [], annotations: [], questionId: 'q-new',
      title: 'image.png', sourceType: 'IMAGE', imageWidth: 800, imageHeight: 600,
    });
    captured.replaceFields.mockResolvedValue({
      fields: [{
        ...PAGE_FIELD_DTO, id: 'server-field-new', clientKey: 'local-image-field',
        pageIndex: 0, x: 10, y: 20, width: 120, height: 24, fieldType: 'TEXT', name: 'answer',
      }],
      version: 2,
    });
    captured.replaceAnnotations.mockResolvedValue({
      annotations: [{
        ...PAGE_ANNOTATION_DTO, id: 'server-ann-new', clientKey: 'local-image-ann',
        pageIndex: 0, type: 'TEXT_BOX', textContent: 'Пояснение', fontSize: 16,
      }],
      version: 3,
    });
    const props = await openImageComposer();
    const draft = {
      id: 'draft-img-1',
      exerciseId: 42,
      fileName: 'image.png',
      mimeType: 'image/png',
      imageWidth: 800,
      imageHeight: 600,
      fields: [{
        id: 'local-image-field', name: 'answer', type: 'TEXT', pageIndex: 0,
        rect: { x: 10, y: 20, width: 120, height: 24 }, value: '', required: false, readOnly: false,
      }],
      annotations: [{
        id: 'local-image-ann', pageIndex: 0, type: 'TEXT_BOX', color: '#000000', opacity: 1,
        points: [{ x: 10, y: 20 }], text: 'Пояснение', fontSize: 16, sortOrder: 0, createdAt: 1,
      }],
      imageBuffer: new ArrayBuffer(8),
      createdAt: '2026-08-01T10:00:00Z',
    };

    await act(async () => {
      await (props.onSaveDraft as (draft: unknown) => Promise<void>)(draft);
    });

    expect(captured.createDocument).toHaveBeenCalledTimes(1);
    expect(captured.createDocument.mock.calls[0][5]).toBe('IMAGE');
    expect(captured.replaceFields).toHaveBeenCalledTimes(1);
    expect(captured.replaceFields.mock.calls[0][3]).toBe(1);
    expect(captured.replaceFields.mock.calls[0][2][0]).toMatchObject({
      id: null,
      clientKey: 'local-image-field',
      pageIndex: 0,
      x: 10,
      y: 20,
      width: 120,
      height: 24,
    });
    expect(captured.replaceAnnotations).toHaveBeenCalledTimes(1);
    expect(captured.replaceAnnotations.mock.calls[0][3]).toBe(2);
    expect(captured.replaceAnnotations.mock.calls[0][2][0]).toMatchObject({
      id: null,
      clientKey: 'local-image-ann',
      type: 'TEXT_BOX',
      textContent: 'Пояснение',
      fontSize: 16,
      pageIndex: 0,
    });
  });

  it('existing IMAGE update: known ids preserved, new rows use clientKey, TEXT_BOX text saved', async () => {
    captured.docs = [makeImageDoc()];
    captured.questionsCreate.mockResolvedValue({ id: 'q-new' });
    captured.replaceFields.mockResolvedValue({
      fields: [
        { ...PAGE_FIELD_DTO, id: 'field-1', pageIndex: 0, x: 10, y: 20, width: 120, height: 24, fieldType: 'TEXT', name: 'answer', clientKey: null },
        { ...PAGE_FIELD_DTO, id: 'server-field-2', clientKey: 'local-field-2', pageIndex: 0, x: 40, y: 60, width: 120, height: 24, fieldType: 'TEXT', name: 'field_new' },
      ],
      version: 5,
    });
    captured.replaceAnnotations.mockResolvedValue({
      annotations: [
        { ...PAGE_ANNOTATION_DTO, id: 'ann-1', pageIndex: 0, type: 'TEXT_BOX', textContent: 'Старый текст', fontSize: 16, clientKey: null },
        { ...PAGE_ANNOTATION_DTO, id: 'server-ann-2', clientKey: 'local-ann-2', pageIndex: 0, type: 'TEXT_BOX', textContent: 'Новый текст', fontSize: 20 },
      ],
      version: 6,
    });
    const props = await openImageComposer();
    const fields = [
      {
        id: 'field-1', name: 'answer', type: 'TEXT' as const, pageIndex: 0,
        rect: { x: 10, y: 20, width: 120, height: 24 }, value: '', required: false, readOnly: false,
        fontSize: 16, textColor: '#000000',
      },
      {
        id: 'local-field-2', name: 'field_new', type: 'TEXT' as const, pageIndex: 0,
        rect: { x: 40, y: 60, width: 120, height: 24 }, value: '', required: false, readOnly: false,
      },
    ];
    const annotations = [
      {
        id: 'ann-1', pageIndex: 0, type: 'TEXT_BOX' as const, color: '#000000', opacity: 1,
        points: [{ x: 10, y: 20 }], text: 'Старый текст', fontSize: 16, sortOrder: 0, createdAt: 1,
      },
      {
        id: 'local-ann-2', pageIndex: 0, type: 'TEXT_BOX' as const, color: '#ef4444', opacity: 1,
        points: [{ x: 30, y: 40 }], text: 'Новый текст', fontSize: 20, sortOrder: 1, createdAt: 2,
      },
    ];

    await act(async () => {
      await (props.onSaveExisting as (...args: unknown[]) => Promise<void>)(
        'doc-img', fields, annotations, 4,
      );
    });

    expect(captured.replaceFields.mock.calls[0][3]).toBe(4);
    expect(captured.replaceFields.mock.calls[0][2][0]).toMatchObject({
      id: 'field-1', clientKey: null, pageIndex: 0,
    });
    expect(captured.replaceFields.mock.calls[0][2][1]).toMatchObject({
      id: null, clientKey: 'local-field-2', pageIndex: 0,
    });
    expect(captured.replaceAnnotations.mock.calls[0][3]).toBe(5);
    expect(captured.replaceAnnotations.mock.calls[0][2][0]).toMatchObject({
      id: 'ann-1', clientKey: null, textContent: 'Старый текст', fontSize: 16, pageIndex: 0,
    });
    expect(captured.replaceAnnotations.mock.calls[0][2][1]).toMatchObject({
      id: null, clientKey: 'local-ann-2', textContent: 'Новый текст', fontSize: 20, pageIndex: 0,
    });
  });

  it('E1.5: PDF save pipeline does not call console.log', async () => {
    captured.replaceFields.mockResolvedValue({
      fields: [{ ...PAGE_FIELD_DTO, id: 'field-1' }],
      version: 5,
    });
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const props = await openLegacyComposer();
      await act(async () => {
        await (props.onSaveExisting as (...args: unknown[]) => Promise<unknown>)(
          'doc-1', [], null, 4, [],
        );
      });
      expect(consoleLogSpy).not.toHaveBeenCalled();
    } finally {
      consoleLogSpy.mockRestore();
    }
  });
});
