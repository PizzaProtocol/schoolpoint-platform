import type { CrudColumn } from '../../crud/types/config';
import type { FieldMetadata } from '../core/types/field';
import { rendererRegistry } from '../registries/RendererRegistry';
import React from 'react';

export function toCrudColumns<TEntity extends Record<string, unknown>>(
  fields: FieldMetadata[],
): CrudColumn<TEntity>[] {
  return fields
    .filter((f) => f.visible !== false)
    .map((field) => {
      const rendererDef = rendererRegistry.resolve(field);
      const RendererComp = rendererDef.component;

      return {
        id: field.name,
        headerKey: field.label,
        accessor: (item: TEntity) => {
          const value = item[field.name];
          return React.createElement(RendererComp, {
            field,
            value,
            entity: item,
            row: item,
          });
        },
        width: field.width,
        sortable: field.sortable ?? false,
        visible: field.visible ?? true,
      } as CrudColumn<TEntity>;
    });
}
