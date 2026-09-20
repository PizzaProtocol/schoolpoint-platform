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
    default:
      return type;
  }
}
