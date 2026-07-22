// AUTO-GENERATED from audit-event-types.yaml. DO NOT EDIT.

export const ActorType = {
  USER: 'USER',
  SYSTEM_ADMIN: 'SYSTEM_ADMIN',
  ADMINISTRATOR: 'ADMINISTRATOR',
  SYSTEM: 'SYSTEM',
  SCHEDULER: 'SCHEDULER',
  SERVICE_ACCOUNT: 'SERVICE_ACCOUNT',
  ANONYMOUS: 'ANONYMOUS',
  UNAUTHORIZED: 'UNAUTHORIZED',
} as const;

export type ActorType = (typeof ActorType)[keyof typeof ActorType];
