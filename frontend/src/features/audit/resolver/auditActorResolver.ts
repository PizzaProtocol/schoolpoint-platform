import type { ActorType } from '../../../shared/audit/generated/ActorType';
import type { AuditActorDto } from '../api/models/AuditActorDto';

export interface ActorAvatarInfo {
  type: 'initials' | 'icon';
  value: string;
  color: string;
}

export interface ActorDisplayInfo {
  displayName: string;
  tooltip: string | null;
  avatar: ActorAvatarInfo;
}

const ACTOR_ICON_MAP: Record<string, { icon: string; color: string }> = {
  SYSTEM: { icon: 'Settings', color: '#6B7280' },
  SCHEDULER: { icon: 'Settings', color: '#6B7280' },
  SERVICE_ACCOUNT: { icon: 'Settings', color: '#6B7280' },
  ANONYMOUS: { icon: 'PersonOutline', color: '#8B8B8B' },
  UNAUTHORIZED: { icon: 'LockPerson', color: '#EF4444' },
};

const SYSTEM_TYPES: string[] = ['SYSTEM', 'SCHEDULER', 'SERVICE_ACCOUNT'];

function getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

function avatarColor(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = hash % 360;
  return `hsl(${Math.abs(hue)}, 55%, 50%)`;
}

export function resolveActorDisplay(
  t: (key: string) => string,
  actorType: ActorType | null,
  actorDisplay: string | null,
  actor: AuditActorDto | null,
): ActorDisplayInfo {
  const actorTypeStr = actorType ?? '';

  if (actorTypeStr === 'ANONYMOUS') {
    return {
      displayName: t('audit.anonymous'),
      tooltip: null,
      avatar: { type: 'icon', value: 'A', color: '#8B8B8B' },
    };
  }

  if (actorTypeStr === 'UNAUTHORIZED') {
    return {
      displayName: t('audit.unauthorized'),
      tooltip: null,
      avatar: { type: 'icon', value: '\u0021', color: '#EF4444' },
    };
  }

  if (SYSTEM_TYPES.includes(actorTypeStr)) {
    return {
      displayName: t('audit.system'),
      tooltip: null,
      avatar: { type: 'icon', value: 'S', color: '#6B7280' },
    };
  }

  if (actorDisplay && actorDisplay.trim()) {
    return {
      displayName: actorDisplay,
      tooltip: actorDisplay,
      avatar: resolveUserAvatar(actor),
    };
  }

  if (actor) {
    const displayName = actor.displayName || actor.username || null;
    if (displayName) {
      return {
        displayName,
        tooltip: displayName,
        avatar: resolveUserAvatar(actor),
      };
    }
  }

  return {
    displayName: t('audit.deletedUser'),
    tooltip: null,
    avatar: { type: 'icon', value: '\u003F', color: '#9CA3AF' },
  };
}

function resolveUserAvatar(actor: AuditActorDto | null): ActorAvatarInfo {
  const name = actor?.username || actor?.displayName || '';
  if (name) {
    return {
      type: 'initials',
      value: getInitials(name),
      color: avatarColor(name),
    };
  }
  return { type: 'icon', value: '\u003F', color: '#9CA3AF' };
}
