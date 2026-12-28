import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page, Route } from '@playwright/test';

export type DetectorMode = 'ok' | '503' | '504';

export interface SavedFieldsRecord {
  body: Array<Record<string, unknown>>;
  expectedVersion: number | null;
  saved: Array<Record<string, unknown>>;
  version: number;
}

export interface SavedAnnotationsRecord {
  body: Array<Record<string, unknown>>;
  expectedVersion: number | null;
  saved: Array<Record<string, unknown>>;
  version: number;
}

export interface E6AuthorMockState {
  doc: Record<string, unknown>;
  fieldSaves: SavedFieldsRecord[];
  annotationSaves: SavedAnnotationsRecord[];
  detectCalls: Array<{ url: string }>;
  detectMode: DetectorMode;
  conflictOnNextFieldSave: boolean;
  fieldSeq: number;
  annotationSeq: number;
  newFieldPayloads: Array<Record<string, unknown>>;
  newAnnotationPayloads: Array<Record<string, unknown>>;
}

const FIXTURES_DIR = path.resolve(process.cwd(), 'e2e/fixtures');
const DETECT_RESPONSE_PATH = path.join(FIXTURES_DIR, 'e6-informal-cyrillic.detect.json');
const FIXTURE_PDF_PATH = path.join(FIXTURES_DIR, 'e6-informal-cyrillic.pdf');

export const E6_AUTHOR_DOCUMENT_ID = 'doc-e6';
export const E6_AUTHOR_EXERCISE_ID = 1;

export function initialAuthorDocument(): Record<string, unknown> {
  return {
    id: E6_AUTHOR_DOCUMENT_ID,
    version: 1,
    exerciseId: E6_AUTHOR_EXERCISE_ID,
    mediaAssetId: 1,
    pageCount: 1,
    sourcePageIndices: null,
    fields: [],
    annotations: [],
    questionId: 'q-e6',
    title: 'e6-informal-cyrillic.pdf',
    sourceType: 'PDF',
    imageWidth: null,
    imageHeight: null,
    pageGeometry: [
      {
        pageIndex: 0,
        widthPt: 595,
        heightPt: 842,
        rotation: 0,
        cropBoxX: 0,
        cropBoxY: 0,
        cropBoxWidth: 595,
        cropBoxHeight: 842,
      },
    ],
    isDeleted: false,
  };
}

function nextUuid(prefix: string, seq: number): string {
  const hex = seq.toString(16).padStart(12, '0');
  if (prefix === 'field') return `11111111-1111-4111-8111-${hex}`;
  return `22222222-2222-4222-8222-${hex}`;
}

async function fulfillJson(route: Route, status: number, body: unknown, headers: Record<string, string> = {}): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers,
    body: JSON.stringify(body),
  });
}

/**
 * Installs the E6 author mock backend + detector routes.
 * Browser requests always stay same-origin (`/api/detect-fields` and
 * `/api/v1/...`); no localhost:8000 call is made from the page.
 */
export async function installAuthorMockRoutes(page: Page): Promise<E6AuthorMockState> {
  const detectFixture = JSON.parse(readFileSync(DETECT_RESPONSE_PATH, 'utf-8')) as Record<string, unknown>;
  const state: E6AuthorMockState = {
    doc: initialAuthorDocument(),
    fieldSaves: [],
    annotationSaves: [],
    detectCalls: [],
    detectMode: 'ok',
    conflictOnNextFieldSave: false,
    fieldSeq: 0,
    annotationSeq: 0,
    newFieldPayloads: [],
    newAnnotationPayloads: [],
  };

  await page.route('**/api/detect-fields', async (route) => {
    state.detectCalls.push({ url: route.request().url() });
    if (state.detectMode === '503') {
      await fulfillJson(route, 503, { code: 'DETECTOR_UNAVAILABLE', message: 'detector down' });
      return;
    }
    if (state.detectMode === '504') {
      await fulfillJson(route, 504, { code: 'DETECTOR_TIMEOUT', message: 'detector timeout' });
      return;
    }
    await fulfillJson(route, 200, detectFixture);
  });

  const base = `/api/v1/exercises/${E6_AUTHOR_EXERCISE_ID}/pdf-documents/${E6_AUTHOR_DOCUMENT_ID}`;

  await page.route(`**${base}/document`, async (route) => {
    if (route.request().method() === 'GET') {
      await fulfillJson(route, 200, state.doc);
    } else {
      await route.continue();
    }
  });

  await page.route(`**${base}/fields*`, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await fulfillJson(route, 200, state.doc.fields);
      return;
    }
    if (method !== 'PUT') {
      await route.continue();
      return;
    }
    if (state.conflictOnNextFieldSave) {
      state.conflictOnNextFieldSave = false;
      await fulfillJson(route, 409, {
        status: 409,
        code: 'BUSINESS_CONFLICT',
        message: 'Document was modified in another session',
      });
      return;
    }
    const body = (route.request().postDataJSON() ?? []) as Array<Record<string, unknown>>;
    const expectedRaw = new URL(route.request().url()).searchParams.get('expectedVersion');
    const expectedVersion = expectedRaw != null && expectedRaw !== '' ? Number(expectedRaw) : null;
    const saved = body.map((field) => {
      const isNew = field.id == null;
      if (isNew) state.newFieldPayloads.push(field);
      return {
        ...field,
        id: isNew ? nextUuid('field', ++state.fieldSeq) : String(field.id),
      };
    });
    const nextVersion = Number(state.doc.version) + 1;
    state.doc = {
      ...state.doc,
      version: nextVersion,
      fields: saved,
    };
    state.fieldSaves.push({ body, expectedVersion, saved, version: nextVersion });
    await fulfillJson(route, 200, saved, { ETag: `"${nextVersion}"` });
  });

  await page.route(`**${base}/annotations*`, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await fulfillJson(route, 200, state.doc.annotations ?? []);
      return;
    }
    if (method !== 'PUT') {
      await route.continue();
      return;
    }
    const body = (route.request().postDataJSON() ?? []) as Array<Record<string, unknown>>;
    const expectedRaw = new URL(route.request().url()).searchParams.get('expectedVersion');
    const expectedVersion = expectedRaw != null && expectedRaw !== '' ? Number(expectedRaw) : null;
    const saved = body.map((annotation) => {
      const isNew = annotation.id == null;
      if (isNew) state.newAnnotationPayloads.push(annotation);
      return {
        ...annotation,
        id: isNew ? nextUuid('annotation', ++state.annotationSeq) : String(annotation.id),
      };
    });
    const nextVersion = Number(state.doc.version) + 1;
    state.doc = {
      ...state.doc,
      version: nextVersion,
      annotations: saved,
    };
    state.annotationSaves.push({ body, expectedVersion, saved, version: nextVersion });
    await fulfillJson(route, 200, saved, { ETag: `"${nextVersion}"` });
  });

  await page.route(`**${base}/page-geometry`, async (route) => {
    if (route.request().method() === 'PUT') {
      await fulfillJson(route, 200, state.doc);
    } else {
      await route.continue();
    }
  });

  await page.route(`**${base}/file`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/pdf',
      path: FIXTURE_PDF_PATH,
    });
  });

  return state;
}

export interface E6StudentMockState {
  studentDocs: Array<Record<string, unknown>>;
  authorAnnotations: Array<Record<string, unknown>>;
  submittedAnswers: Record<string, string | boolean> | null;
  storedAnswerJson: Record<string, string | boolean> | null;
  storedSnapshotJson: Array<Record<string, unknown>> | null;
  submitCalls: number;
  studentDocResponseKeys: string[] | null;
  studentFieldResponseKeys: string[] | null;
}

export async function installStudentMockRoutes(page: Page): Promise<E6StudentMockState> {
  const state: E6StudentMockState = {
    studentDocs: [],
    authorAnnotations: [],
    submittedAnswers: null,
    storedAnswerJson: null,
    storedSnapshotJson: null,
    submitCalls: 0,
    studentDocResponseKeys: null,
    studentFieldResponseKeys: null,
  };

  const serverFieldIds = [
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',
  ];
  const authorReferenceAnswers: Record<string, string[]> = {
    [serverFieldIds[0]]: ['Привет, мир'],
    [serverFieldIds[1]]: ['Столица'],
    [serverFieldIds[2]]: ['Париж'],
  };
  state.authorAnnotations = [
    {
      id: 'author-ann-1',
      pageIndex: 0,
      sortOrder: 0,
      type: 'TEXT_BOX',
      color: '#ef4444',
      opacity: 1,
      width: null,
      points: JSON.stringify([{ x: 60, y: 700 }]),
      rects: null,
      textContent: 'Секретная пометка автора',
      fontSize: 14,
      clientKey: null,
    },
  ];
  state.studentDocs = [
    {
      id: E6_AUTHOR_DOCUMENT_ID,
      exerciseId: 7,
      pageCount: 1,
      sourcePageIndices: null,
      title: 'e6-informal-cyrillic.pdf',
      sourceType: 'PDF',
      imageWidth: null,
      imageHeight: null,
      fields: serverFieldIds.map((id, idx) => ({
        id,
        pageIndex: 0,
        sortOrder: idx,
        x: 80,
        y: 680 - idx * 70,
        width: 180,
        height: 24,
        fieldType: 'TEXT',
        name: `Поле ${idx + 1}`,
        required: false,
        readOnly: false,
        fontSize: 12,
        textColor: '#111111',
      })),
    },
  ];

  await page.route('**/api/v1/exercises/7/pdf-documents/student-documents', async (route) => {
    state.studentDocResponseKeys = Object.keys(state.studentDocs[0] ?? {});
    state.studentFieldResponseKeys = Object.keys(
      ((state.studentDocs[0]?.fields as Array<Record<string, unknown>>) ?? [])[0] ?? {},
    );
    await fulfillJson(route, 200, state.studentDocs);
  });

  await page.route('**/api/v1/exercises/7/pdf-documents/doc-e6/file', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/pdf',
      path: FIXTURE_PDF_PATH,
    });
  });

  await page.route('**/api/v1/exercises/7/pdf-documents/doc-e6/submit', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    state.submitCalls += 1;
    const body = (route.request().postDataJSON() ?? {}) as {
      documentId?: string;
      answers?: Record<string, string | boolean>;
    };
    state.submittedAnswers = body.answers ?? {};
    state.storedAnswerJson = body.answers ?? {};
    // Server-side snapshot of the gradable fields' reference answers (student
    // never sees correctAnswers in the response DTO).
    state.storedSnapshotJson = serverFieldIds.map((id) => ({
      fieldId: id,
      correctAnswers: authorReferenceAnswers[id],
    }));
    const allCorrect = serverFieldIds.every(
      (id) => state.submittedAnswers?.[id] === authorReferenceAnswers[id][0],
    );
    await fulfillJson(route, 200, {
      attemptId: 'attempt-e6-1',
      documentId: E6_AUTHOR_DOCUMENT_ID,
      evaluationStatus: 'EVALUATED',
      fieldStatuses: Object.fromEntries(
        serverFieldIds.map((id) => [
          id,
          state.submittedAnswers?.[id] === authorReferenceAnswers[id][0] ? 'CORRECT' : 'INCORRECT',
        ]),
      ),
      correct: allCorrect,
      earnedPoints: allCorrect ? 3 : 0,
      maxPoints: 3,
    });
  });

  return state;
}
