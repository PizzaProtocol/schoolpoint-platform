/** Dashboard DTO for lesson drafts (GET /api/v1/lessons/drafts). */
export interface LessonDraftResponse {
  id: number;
  code: string;
  /** null until the user sets a title in the editor. */
  title: string | null;
  status: 'DRAFT';
  topicId: number;
  topicTitle: string;
  updatedAt: string;
}
