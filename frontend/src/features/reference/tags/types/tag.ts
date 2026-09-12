export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

export interface TagFilters {
  search?: string;
}

export interface CreateTagRequest {
  name: string;
  color?: string | null;
}
