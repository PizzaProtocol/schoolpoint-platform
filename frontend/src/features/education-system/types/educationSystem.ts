/**
 * Represents the currently selected education system in the UI.
 *
 * Stored as a full object (id, code, name) so the UI can display
 * the name without additional API calls on page reload.
 */
export interface ActiveEducationSystem {
  id: number;
  code: string;
  name: string;
}
