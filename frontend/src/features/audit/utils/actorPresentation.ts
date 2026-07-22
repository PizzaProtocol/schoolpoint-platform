import type { ActorType } from '../../../shared/audit/generated/ActorType';
import type { AuditActorDto } from '../api/models/AuditActorDto';
import { avatarColor, getInitials } from '../../../shared/utils/avatarColor';

export interface ActorPresentation {
  avatar: string;
  color: string;
}

/**
 * Maps an actorType + actor payload to a stable presentation model.
 *
 * Rules:
 *   - `avatar` is either initials (USER) or an icon name from MUI
 *   - `color` is a stable hex from avatarColor() or a fixed colour per actorType
 *   - exhaustiveness: adding a new ActorType will cause a compile error here
 */
export function getActorPresentation(
  actorType: ActorType | null,
  actor: AuditActorDto | null,
): ActorPresentation {
  switch (actorType) {
    case 'SYSTEM':
    case 'SCHEDULER':
    case 'SERVICE_ACCOUNT':
      return { avatar: 'Settings', color: '#6B7280' };
    case 'SYSTEM_ADMIN':
    case 'ADMINISTRATOR':
    case 'USER':
    case null: {
      const name = actor?.username || actor?.displayName || '';
      return {
        avatar: getInitials(name),
        color: actor?.username ? avatarColor(actor.username) : '#6B7280',
      };
    }
    case 'ANONYMOUS':
      return { avatar: 'PersonOutline', color: '#8B8B8B' };
    case 'UNAUTHORIZED':
      return { avatar: 'LockPerson', color: '#EF4444' };
  }
}

export type DisplayNameResult = {
  display: string;
  isKey: boolean;
};

/**
 * Returns the display name for the actor cell.
 * Returns i18n keys for fallback cases so the caller can translate them.
 */
export function getActorDisplayName(
  actorType: ActorType | null,
  actor: AuditActorDto | null,
  actorDisplay: string | null,
): DisplayNameResult {
  if (actorDisplay) return { display: actorDisplay, isKey: false };

  switch (actorType) {
    case 'SYSTEM':
    case 'SCHEDULER':
    case 'SERVICE_ACCOUNT':
      return { display: 'audit.system', isKey: true };
    case 'SYSTEM_ADMIN':
    case 'ADMINISTRATOR':
    case 'USER':
    case null:
      return { display: actor?.username || actor?.displayName || 'audit.unknown', isKey: !(actor?.username || actor?.displayName) };
    case 'ANONYMOUS':
      return { display: 'audit.unknown', isKey: true };
    case 'UNAUTHORIZED':
      return { display: 'audit.unauthorized', isKey: true };
    default:
      return { display: 'audit.unknown', isKey: true };
  }
}
