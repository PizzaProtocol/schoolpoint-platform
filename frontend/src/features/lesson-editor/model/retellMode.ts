import { Role } from '../../../shared/types/rbac';
import type { HeadingBlock, LessonBlock, TextBlock } from './types';

/**
 * Roles that may control retell-mode hiding in a lesson/presentation view.
 *
 * Teachers author and present the lesson; elevated staff roles that can
 * manage content are allowed to run the same presentation controls. Students
 * and parents never receive the hide/show controls — they only see the
 * placeholder for an already hidden block.
 */
export function canControlRetellByRoles(
  roles: readonly string[] | null | undefined,
): boolean {
  if (roles == null || roles.length === 0) return false;
  return (
    roles.includes(Role.TEACHER) ||
    roles.includes(Role.CONTENT_MANAGER) ||
    roles.includes(Role.ADMINISTRATOR) ||
    roles.includes(Role.SYSTEM_ADMIN)
  );
}

/** Blocks whose text can be hidden in retell/presentation mode. */
export function isRetellHideableBlock(block: LessonBlock): block is TextBlock | HeadingBlock {
  return block.type === 'TEXT' || block.type === 'HEADING';
}

/** IDs of every TEXT / HEADING block in the document (for «Скрыть все»). */
export function retellHideableBlockIds(blocks: readonly LessonBlock[]): string[] {
  return blocks.filter(isRetellHideableBlock).map((block) => block.id);
}

/**
 * TEXT blocks configured to be hidden in retell/preview mode start hidden
 * when retell mode opens. A block opts in either explicitly via
 * `hiddenByDefault` («Скрыт по умолчанию») or by choosing a concrete hide
 * style (`hideMode` 'blur' / 'collapse') in its text-hide settings. Blocks
 * with no hide configuration stay visible. HEADING blocks have no hide
 * settings and never start hidden automatically.
 *
 * This helper is deliberately pure so entering retell mode can seed the
 * transient `hiddenForRetell` set from the canonical document without
 * mutating it.
 */
export function initialHiddenRetellIds(blocks: readonly LessonBlock[]): string[] {
  return blocks
    .filter(
      (block): block is TextBlock =>
        block.type === 'TEXT' &&
        (block.data.hiddenByDefault === true ||
          block.data.hideMode === 'blur' ||
          block.data.hideMode === 'collapse'),
    )
    .map((block) => block.id);
}
