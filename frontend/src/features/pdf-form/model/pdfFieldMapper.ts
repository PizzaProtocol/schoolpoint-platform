import type { PdfExerciseField } from './types';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from './types';
import { dtoFieldTypeToFormType, formTypeToDtoFieldType } from './pdfFieldDisplay';
import { normalizeTrueFalse } from './trueFalse';
import { MIN_FIELD_WIDTH, MIN_FIELD_HEIGHT } from './fieldConstraints';
import type { PdfAnnotation } from './annotationTypes';

/**
 * Shared pure mappers for PDF exercise fields/annotations (E1.1).
 *
 * Kept structurally independent from the Content Studio API module to avoid a
 * reverse feature dependency: the API DTO interfaces are structurally compatible
 * with the `*DtoInput` / `*DtoPayload` types below.
 */

export function parseCorrectAnswersRaw(raw?: string | null): string[] | undefined {
  if (raw == null || raw.trim() === '') return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* fallback to single value */
    }
  }
  return [trimmed];
}

export function serializeCorrectAnswersRaw(answers?: string[] | null): string | null {
  if (!answers || answers.length === 0) return null;
  return JSON.stringify(answers.filter((a) => a != null));
}

export interface EditorPdfFieldDtoInput {
  id: string;
  pageIndex: number;
  sortOrder?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType: string;
  name: string;
  required: boolean;
  readOnly: boolean;
  value?: string | null;
  fontSize?: number | null;
  textColor?: string | null;
  correctAnswers?: string | null;
  caseSensitive?: boolean | null;
  exactMatch?: boolean | null;
  clientKey?: string | null;
}

export interface EditorPdfFieldDtoPayload {
  id: string | null;
  pageIndex: number;
  sortOrder: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType: string;
  name: string;
  required: boolean;
  readOnly: boolean;
  value: string | null;
  fontSize: number;
  textColor: string;
  correctAnswers: string | null;
  caseSensitive: boolean;
  exactMatch: boolean;
  clientKey: string | null;
}

export interface StudentPdfFieldDtoInput {
  id: string;
  pageIndex: number;
  sortOrder: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType: string;
  name: string;
  required: boolean;
  readOnly: boolean;
  fontSize?: number | null;
  textColor?: string | null;
}

export function fromEditorFieldDto(dto: EditorPdfFieldDtoInput): PdfExerciseField {
  const rawValue = dto.value;
  const type = dtoFieldTypeToFormType(dto.fieldType);
  const value: string | boolean = rawValue == null
    ? ''
    : type === 'CHECKBOX'
      ? rawValue === 'true'
      : type === 'TRUE_FALSE'
        ? (normalizeTrueFalse(rawValue) ?? '')
        : rawValue;
  return {
    id: dto.id,
    name: dto.name,
    type,
    pageIndex: dto.pageIndex,
    rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
    value,
    required: dto.required,
    readOnly: dto.readOnly,
    fontSize: dto.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: dto.textColor ?? '#000000',
    correctAnswers: parseCorrectAnswersRaw(dto.correctAnswers ?? null),
    caseSensitive: dto.caseSensitive ?? false,
    exactMatch: dto.exactMatch ?? false,
  };
}

export interface ToEditorFieldDtoOptions {
  /** true = send field.id as-is (known server id); false = send id:null + clientKey. */
  serverId?: boolean;
  /** Override clientKey (defaults to field.id when serverId=false). */
  clientKey?: string | null;
}

export function toEditorFieldDto(
  field: PdfExerciseField,
  sortOrder: number,
  opts?: ToEditorFieldDtoOptions,
): EditorPdfFieldDtoPayload {
  const useServerId = opts?.serverId ?? true;
  // API-side validator enforces min field geometry (20x8) for every document
  // type, including IMAGE where coordinates are pixels. Normalize legacy /
  // checkbox / resized-past-minimum rects on the save boundary so PUT
  // /fields never fails with 400 for a valid editor state.
  const width = Number.isFinite(field.rect.width)
    ? Math.max(field.rect.width, MIN_FIELD_WIDTH)
    : field.rect.width;
  const height = Number.isFinite(field.rect.height)
    ? Math.max(field.rect.height, MIN_FIELD_HEIGHT)
    : field.rect.height;
  return {
    id: useServerId ? field.id : null,
    pageIndex: field.pageIndex,
    sortOrder,
    x: field.rect.x,
    y: field.rect.y,
    width,
    height,
    fieldType: formTypeToDtoFieldType(field.type),
    name: field.name,
    required: field.required,
    readOnly: field.readOnly,
    value: field.value == null || field.value === '' ? null : String(field.value),
    fontSize: field.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: field.textColor ?? '#000000',
    correctAnswers: serializeCorrectAnswersRaw(field.correctAnswers),
    caseSensitive: !!field.caseSensitive,
    exactMatch: !!field.exactMatch,
    clientKey: useServerId ? (opts?.clientKey ?? null) : (opts?.clientKey ?? field.id),
  };
}

export function fromStudentFieldDto(dto: StudentPdfFieldDtoInput): PdfExerciseField {
  const type = dtoFieldTypeToFormType(dto.fieldType);
  return {
    id: dto.id,
    name: dto.name,
    type,
    pageIndex: dto.pageIndex,
    rect: { x: dto.x, y: dto.y, width: dto.width, height: dto.height },
    value: type === 'CHECKBOX' ? false : '',
    required: dto.required,
    readOnly: dto.readOnly,
    fontSize: dto.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
    textColor: dto.textColor ?? '#000000',
  };
}

export function buildFieldSaveDtos(
  fields: PdfExerciseField[],
  knownServerIds: ReadonlySet<string>,
): EditorPdfFieldDtoPayload[] {
  return fields.map((f, idx) =>
    toEditorFieldDto(f, idx, { serverId: knownServerIds.has(f.id) }));
}

export interface EditorPdfAnnotationDtoInput {
  id: string;
  pageIndex: number;
  sortOrder: number;
  type: string;
  color: string;
  opacity: number;
  width?: number | null;
  points?: string | null;
  rects?: string | null;
  textContent?: string | null;
  fontSize?: number | null;
  clientKey?: string | null;
}

export interface EditorPdfAnnotationDtoPayload {
  id: string | null;
  pageIndex: number;
  sortOrder: number;
  type: string;
  color: string;
  opacity: number;
  width: number | null;
  points: string | null;
  rects: string | null;
  textContent: string | null;
  fontSize: number | null;
  clientKey: string | null;
}

export function fromEditorAnnotationDto(dto: EditorPdfAnnotationDtoInput): PdfAnnotation {
  const points = dto.points
    ? (JSON.parse(dto.points) as PdfAnnotation['points'])
    : undefined;
  const rects = dto.rects
    ? (JSON.parse(dto.rects) as PdfAnnotation['rects'])
    : undefined;
  return {
    id: dto.id,
    pageIndex: dto.pageIndex,
    type: dto.type as PdfAnnotation['type'],
    color: dto.color,
    opacity: dto.opacity,
    width: dto.width ?? undefined,
    points: points as PdfAnnotation['points'],
    rects: rects as PdfAnnotation['rects'],
    text: dto.textContent ?? undefined,
    fontSize: dto.fontSize ?? undefined,
    sortOrder: dto.sortOrder,
    createdAt: Date.now(),
  };
}

export function toEditorAnnotationDto(
  annotation: PdfAnnotation,
  sortOrder: number,
  opts?: ToEditorFieldDtoOptions,
): EditorPdfAnnotationDtoPayload {
  const useServerId = opts?.serverId ?? true;
  return {
    id: useServerId ? annotation.id : null,
    pageIndex: annotation.pageIndex,
    sortOrder,
    type: annotation.type,
    color: annotation.color,
    opacity: annotation.opacity,
    width: annotation.width ?? null,
    points: annotation.points ? JSON.stringify(annotation.points) : null,
    rects: annotation.rects ? JSON.stringify(annotation.rects) : null,
    textContent: annotation.text ?? null,
    fontSize: annotation.fontSize ?? null,
    clientKey: useServerId ? (opts?.clientKey ?? null) : (opts?.clientKey ?? annotation.id),
  };
}

export function buildAnnotationSaveDtos(
  annotations: PdfAnnotation[],
  knownServerAnnotationIds: ReadonlySet<string>,
): EditorPdfAnnotationDtoPayload[] {
  return annotations
    .slice()
    .sort((x, y) => x.sortOrder - y.sortOrder || x.id.localeCompare(y.id))
    .map((a, idx) => toEditorAnnotationDto(a, idx, { serverId: knownServerAnnotationIds.has(a.id) }));
}

export interface ServerIdResponseDto {
  id?: string | null;
  clientKey?: string | null;
}

/**
 * Build oldId -> serverId reconciliation map from sent payloads and saved DTOs.
 * Primary key is echoed clientKey; positional fallback supports legacy responses.
 */
export function buildIdReconciliationMap(
  sentDtos: ReadonlyArray<{ id?: string | null; clientKey?: string | null }>,
  savedDtos: ReadonlyArray<ServerIdResponseDto>,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (let i = 0; i < savedDtos.length; i++) {
    const saved = savedDtos[i];
    const sent = sentDtos[i];
    if (!saved?.id) continue;
    const localId = saved.clientKey
      ?? (sent && sent.id == null ? sent.clientKey : null);
    if (localId && localId !== saved.id) {
      map[localId] = saved.id;
    }
  }
  return map;
}

/** knownServerIds is fully replaced by the server response ids (never append-only). */
export function serverIdSetFromResponse(
  savedDtos: ReadonlyArray<{ id?: string | null }>,
): Set<string> {
  const ids = new Set<string>();
  for (const dto of savedDtos) {
    if (dto.id) ids.add(dto.id);
  }
  return ids;
}

export function remapFieldIdsInPlace(
  fields: PdfExerciseField[],
  map: Record<string, string>,
): PdfExerciseField[] {
  if (Object.keys(map).length === 0) return fields;
  return fields.map((f) => (map[f.id] ? { ...f, id: map[f.id] } : f));
}

export function remapAnnotationIdsInPlace(
  annotations: PdfAnnotation[],
  map: Record<string, string>,
): PdfAnnotation[] {
  if (Object.keys(map).length === 0) return annotations;
  return annotations.map((a) => (map[a.id] ? { ...a, id: map[a.id] } : a));
}
