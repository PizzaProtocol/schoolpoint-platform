import type { ReactNode } from 'react';
import type { CrudColumn, CrudFormField } from '../../crud/types/config';
import type { FieldMetadata } from '../core/types/field';

import React, { createContext, useContext, useMemo, useCallback } from 'react';
import { toCrudColumns } from '../adapters/toCrudColumns';
import { toCrudFormFields } from '../adapters/toCrudFormFields';
import { crudEventBus } from '../events/CrudEventBus';

interface MetadataContextValue<TEntity extends Record<string, unknown> = Record<string, unknown>> {
  columns: CrudColumn<TEntity>[];
  formFields: CrudFormField[];
  getField: (name: string) => FieldMetadata | undefined;
  registerFieldRenderer: (fieldName: string, rendererName: string) => void;
  registerFieldEditor: (fieldName: string, editorName: string) => void;
}

const MetadataContext = createContext<MetadataContextValue | null>(null);

interface MetadataProviderProps {
  fields: FieldMetadata[];
  children: ReactNode;
}

export function MetadataProvider({
  fields,
  children,
}: MetadataProviderProps) {
  const [overrides, setOverrides] = React.useState<Record<string, { renderer?: string; editor?: string }>>({});

  const columns = useMemo(() => toCrudColumns(fields.map((f) => ({ ...f, ...overrides[f.name] }))), [fields, overrides]);
  const formFields = useMemo(() => toCrudFormFields(fields.map((f) => ({ ...f, ...overrides[f.name] }))), [fields, overrides]);

  const getField = useCallback(
    (name: string) => fields.find((f) => f.name === name),
    [fields],
  );

  const registerFieldRenderer = useCallback((fieldName: string, rendererName: string) => {
    setOverrides((prev) => ({
      ...prev,
      [fieldName]: { ...prev[fieldName], renderer: rendererName },
    }));
    crudEventBus.emit('entity.loaded', 'metadata', { fieldName, renderer: rendererName });
  }, []);

  const registerFieldEditor = useCallback((fieldName: string, editorName: string) => {
    setOverrides((prev) => ({
      ...prev,
      [fieldName]: { ...prev[fieldName], editor: editorName },
    }));
    crudEventBus.emit('entity.loaded', 'metadata', { fieldName, editor: editorName });
  }, []);

  const value = useMemo(
    () => ({ columns, formFields, getField, registerFieldRenderer, registerFieldEditor }),
    [columns, formFields, getField, registerFieldRenderer, registerFieldEditor],
  );

  return React.createElement(MetadataContext.Provider, { value }, children);
}

export function useMetadata<TEntity extends Record<string, unknown> = Record<string, unknown>>(): MetadataContextValue<TEntity> {
  const ctx = useContext(MetadataContext);
  if (!ctx) throw new Error('useMetadata must be used within a MetadataProvider');
  return ctx as MetadataContextValue<TEntity>;
}
