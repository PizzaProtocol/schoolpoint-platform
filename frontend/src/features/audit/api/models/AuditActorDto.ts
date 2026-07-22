import type { ActorType } from '../../../../shared/audit/generated/ActorType';

export interface AuditActorDto {
  id: number | null;
  username: string | null;
  displayName: string | null;
  roles: string[] | null;
  actorType: ActorType | null;
}
