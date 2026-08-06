export interface ReorderItemRequest {
  id: number;
  sortOrder: number;
}

export interface ReorderRequest {
  items: ReorderItemRequest[];
}
