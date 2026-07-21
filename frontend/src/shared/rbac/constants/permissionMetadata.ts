/**
 * =============================================================================
 * Permission CATEGORY visual metadata
 * =============================================================================
 *
 * The frontend attaches a local icon and color to each permission CATEGORY
 * (USERS, AUDIT, CURRICULUM, ...). Categories are returned by the backend
 * via `PermissionResponse.category` (a plain string).
 *
 * This file is the ONLY place in the frontend that hardcodes anything
 * permission-related. It is intentionally limited to visual concerns:
 *
 *   - icon:  Material icon name (used by <Icon name={...} />)
 *   - color: MUI palette name (used by <Chip color={...} />)
 *
 * Critical design points
 * ----------------------
 * 1. The lookup is keyed by CATEGORY, not by permission code. Adding a new
 *    permission to an existing category on the backend does NOT require any
 *    change to this file.
 * 2. The lookup returns a fallback (icon="lock", color="default") for
 *    unknown categories. A new category introduced by the backend degrades
 *    gracefully without a frontend release.
 * 3. This file never enumerates permission CODES.
 * 4. CATEGORY_STYLES is frozen at build time — neither runtime code nor
 *    tests may modify it.
 */
import type { RoleColor } from '../types';

export interface CategoryStyle {
  icon: string;
  color: RoleColor;
}

/**
 * Known permission categories — the strict union of all keys in
 * CATEGORY_STYLES. Use this in infrastructure code where only known
 * categories are accepted.
 *
 * Guard functions that accept user-supplied category strings should
 * use the broader `string` type and call `getCategoryStyle()` for
 * safe fallback lookup.
 */
export type KnownPermissionCategory =
  | 'DASHBOARD'
  | 'USERS'
  | 'ADMINISTRATOR'
  | 'ROLES'
  | 'PERMISSIONS'
  | 'INVITATIONS'
  | 'AUDIT'
  | 'ORGANIZATIONS'
  | 'SETTINGS'
  | 'SYSTEM_HEALTH'
  | 'QUIZ'
  | 'CURRICULUM'
  | 'SCHOOLS'
  | 'GRADE_LEVELS'
  | 'GRADING_SYSTEMS'
  | 'SCORE_RULES'
  | 'CITIES'
  | 'DISTRICTS'
  | 'STREETS'
  | 'MICRODISTRICTS'
  | 'STATISTICS'
  | 'SUBJECTS'
  | 'SUBJECT_TYPES'
  | 'SECTIONS'
  | 'TOPICS'
  | 'LESSONS'
  | 'PROGRAMS'
  | 'QUESTIONS'
  | 'EXERCISES'
  | 'SCENARIOS'
  | 'LIBRARY'
  | 'CHARACTERS'
  | 'IMAGES'
  | 'VIDEOS'
  | 'AUDIO'
  | 'DRAFTS'
  | 'REVIEW'
  | 'PUBLISHED'
  | 'ARCHIVE'
  | 'COVERAGE'
  | 'USAGE'
  | 'RECOMMENDATIONS'
  | 'WORKSPACES'
  | 'MODERATION'
  | 'SNAPSHOTS'
  | 'EDUCATION_CONTEXT'
  | 'SYSTEM_ADMIN'
  | 'ONBOARDING'
  | 'STAFF'
  | 'TAG'
  | 'ACCESS_RECOVERY';

const CATEGORY_STYLES: Record<KnownPermissionCategory, CategoryStyle> = Object.freeze({
  DASHBOARD:        { icon: 'dashboard',           color: 'primary' },
  USERS:            { icon: 'people',              color: 'info' },
  ADMINISTRATOR:    { icon: 'admin_panel_settings', color: 'warning' },
  ROLES:            { icon: 'badge',               color: 'info' },
  PERMISSIONS:      { icon: 'lock',                color: 'warning' },
  INVITATIONS:      { icon: 'mail',                color: 'primary' },
  AUDIT:            { icon: 'history',             color: 'secondary' },
  ORGANIZATIONS:    { icon: 'business',            color: 'info' },
  SETTINGS:         { icon: 'settings',            color: 'default' },
  SYSTEM_HEALTH:    { icon: 'monitoring',          color: 'error' },
  QUIZ:             { icon: 'assignment',          color: 'success' },
  CURRICULUM:       { icon: 'menu_book',           color: 'primary' },
  SCHOOLS:          { icon: 'school',              color: 'success' },
  GRADE_LEVELS:     { icon: 'layers',              color: 'info' },
  GRADING_SYSTEMS:  { icon: 'check',               color: 'secondary' },
  SCORE_RULES:      { icon: 'verified_user',       color: 'warning' },
  CITIES:           { icon: 'location_city',       color: 'info' },
  DISTRICTS:        { icon: 'map',                 color: 'primary' },
  STREETS:          { icon: 'arrow_forward',       color: 'secondary' },
  MICRODISTRICTS:   { icon: 'apps',                color: 'default' },
  STATISTICS:       { icon: 'insights',            color: 'info' },
  SUBJECTS:         { icon: 'menu_book',           color: 'primary' },
  SUBJECT_TYPES:    { icon: 'folder',              color: 'secondary' },
  SECTIONS:         { icon: 'widgets',             color: 'info' },
  TOPICS:           { icon: 'flag',                color: 'primary' },
  LESSONS:          { icon: 'school',              color: 'success' },
  PROGRAMS:         { icon: 'assignment',          color: 'warning' },
  QUESTIONS:        { icon: 'help',                color: 'info' },
  EXERCISES:        { icon: 'school',              color: 'success' },
  SCENARIOS:        { icon: 'groups',              color: 'primary' },
  LIBRARY:          { icon: 'folder',              color: 'info' },
  CHARACTERS:       { icon: 'badge',               color: 'secondary' },
  IMAGES:           { icon: 'image',               color: 'info' },
  VIDEOS:           { icon: 'videocam',            color: 'error' },
  AUDIO:            { icon: 'volume_up',           color: 'secondary' },
  DRAFTS:           { icon: 'draft',               color: 'default' },
  REVIEW:           { icon: 'rate_review',         color: 'warning' },
  PUBLISHED:        { icon: 'publish',             color: 'success' },
  ARCHIVE:          { icon: 'archive',             color: 'default' },
  COVERAGE:         { icon: 'coverage',            color: 'info' },
  USAGE:            { icon: 'analytics',           color: 'primary' },
  RECOMMENDATIONS:  { icon: 'recommend',           color: 'info' },
  WORKSPACES:       { icon: 'workspaces',          color: 'primary' },
  MODERATION:       { icon: 'rate_review',         color: 'warning' },
  SNAPSHOTS:        { icon: 'history',             color: 'info' },
  EDUCATION_CONTEXT:{ icon: 'school',              color: 'success' },
  SYSTEM_ADMIN:     { icon: 'admin_panel_settings', color: 'error' },
  ONBOARDING:       { icon: 'rocket_launch',       color: 'info' },
  STAFF:            { icon: 'group',               color: 'warning' },
  TAG:              { icon: 'label',               color: 'info' },
  ACCESS_RECOVERY:  { icon: 'vpn_key',             color: 'warning' },
});

const FALLBACK: CategoryStyle = { icon: 'lock', color: 'default' };

/**
 * Look up the visual style for a permission CATEGORY.
 *
 * The function does NOT throw on unknown categories — a new category
 * introduced by the backend degrades to the default style automatically.
 *
 * In development mode, an unknown category logs a warning to the console
 * so the frontend team knows to add metadata for it.
 */
export function getCategoryStyle(category: string): CategoryStyle {
  if (!(category in CATEGORY_STYLES)) {
    if (typeof document !== 'undefined' && import.meta.env.DEV) {
      console.warn(`Unknown permission category: "${category}". Add metadata to permissionMetadata.ts to enable proper icon/color rendering.`);
    }
    return FALLBACK;
  }
  return CATEGORY_STYLES[category as KnownPermissionCategory];
}

export { CATEGORY_STYLES };
