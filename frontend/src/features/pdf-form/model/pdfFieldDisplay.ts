import type { PdfExerciseField, PdfExerciseFieldType } from './types';

export function getPdfFieldDisplayName(field: Pick<PdfExerciseField, 'name'>): string {
  const match = field.name.match(/^field_(\d+)$/i);
  if (match) {
    return `Поле ${match[1]}`;
  }
  return field.name;
}

export function getPdfFieldTypeLabel(type: PdfExerciseFieldType): string {
  switch (type) {
    case 'TEXT':
      return 'Текст';
    case 'CHECKBOX':
      return 'Флажок';
    case 'TRUE_FALSE':
      return 'Верно/Неверно (T/F)';
    default:
      return type;
  }
}

/** Server DTO → form type. Unknown/legacy values fall back to TEXT. */
export function dtoFieldTypeToFormType(dtoType: string | null | undefined): PdfExerciseFieldType {
  if (dtoType === 'CHECKBOX') return 'CHECKBOX';
  if (dtoType === 'TRUE_FALSE') return 'TRUE_FALSE';
  return 'TEXT';
}

/** Form type → server DTO value (identity: all union members are valid). */
export function formTypeToDtoFieldType(type: PdfExerciseFieldType): string {
  return type;
}
