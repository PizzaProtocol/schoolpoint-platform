export type FieldValue = string | boolean;
export type FillValuesMap = Record<string, FieldValue>;

export interface PdfFillState {
  values: FillValuesMap;
  activeFieldId: string | null;
  isDirty: boolean;
}
