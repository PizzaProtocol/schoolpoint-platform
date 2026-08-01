import type { CrudColumn } from '../types';

export class ColumnBuilder<TEntity extends { id: number }> {
  private col: Partial<CrudColumn<TEntity>> & { id: string; headerKey: string; accessor: (item: TEntity) => React.ReactNode } = {
    id: '',
    headerKey: '',
    accessor: () => null,
  };

  id(v: string): this {
    this.col.id = v;
    return this;
  }

  header(v: string): this {
    this.col.headerKey = v;
    return this;
  }

  accessor(v: (item: TEntity) => React.ReactNode): this {
    this.col.accessor = v;
    return this;
  }

  width(v: string | number): this {
    this.col.width = v;
    return this;
  }

  sortable(v = true): this {
    this.col.sortable = v;
    return this;
  }

  build(): CrudColumn<TEntity> {
    return {
      id: this.col.id,
      headerKey: this.col.headerKey,
      accessor: this.col.accessor,
      width: this.col.width,
      sortable: this.col.sortable,
    };
  }
}
