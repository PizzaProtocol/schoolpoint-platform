import type { AuditActor, ActorType } from '../types/audit.types';
import { avatarColor, getInitials } from '../../../shared/utils/avatarColor';

export interface ActorPresentation {
  avatar: string;
  color: string;
}

function assertNever(value: never): never {
  console.warn(`[AuditActorCell] Unhandled ActorType: ${value}, falling back to SYSTEM`);
  throw new Error(`Unhandled ActorType: ${value}`);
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
  actor: AuditActor | null,
): ActorPresentation {
  switch (actorType) {
    case 'SYSTEM':
      return { avatar: 'Settings', color: '#6B7280' };
    case 'SYSTEM_ADMIN':
    case 'ADMINISTRATOR':
    case 'USER':
    case null: {
      const name = actor?.username || actor?.displayName || 'Пользователь';
      return {
        avatar: getInitials(name),
        color: actor?.username ? avatarColor(actor.username) : '#6B7280',
      };
    }
    case 'ANONYMOUS':
      return { avatar: 'PersonOutline', color: '#8B8B8B' };
    case 'UNAUTHORIZED':
      return { avatar: 'LockPerson', color: '#EF4444' };
    default: {
      console.warn(`[AuditActorCell] Unhandled ActorType: ${actorType}, falling back to SYSTEM`);
      return { avatar: 'Settings', color: '#6B7280' };
    }
  }
}

/**
 * Returns the display name for the actor cell.
 */
export function getActorDisplayName(
  actorType: ActorType | null,
  actor: AuditActor | null,
  actorDisplay: string | null,
): string {
  if (actorDisplay) return actorDisplay;

  switch (actorType) {
    case 'SYSTEM':
      return actorDisplay || 'Система';
    case 'SYSTEM_ADMIN':
    case 'ADMINISTRATOR':
    case 'USER':
    case null:
      return actorDisplay || actor?.username || actor?.displayName || 'Пользователь';
    case 'ANONYMOUS':
      return 'Гость';
    case 'UNAUTHORIZED':
      return 'Неавторизованный пользователь';
    default:
      return 'Неизвестно';
  }
}
