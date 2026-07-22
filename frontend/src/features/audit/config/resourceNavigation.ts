import type { ResourceType } from '../../../shared/audit/generated/ResourceType';
import type { AuditTargetDto } from '../api/models/AuditTargetDto';

export type NavigationType = 'url' | 'drawer' | 'modal' | 'tab';

export interface RouteResolver {
  type: NavigationType;
  resolve(target: AuditTargetDto): { path?: string; query?: Record<string, string> } | null;
}

export const RESOURCE_NAVIGATION: Partial<Record<ResourceType, RouteResolver>> = {
  USER: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/admin/users/${t.id}` } : null),
  },
  ROLE: {
    type: 'url',
    resolve: (t) => (t.code ? { path: `/admin/roles/${t.code}` } : null),
  },
  SUBJECT: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/reference/subjects/${t.id}` } : null),
  },
  SUBJECT_TYPE: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/reference/subject-types/${t.id}` } : null),
  },
  TOPIC: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/content/topics/${t.id}` } : null),
  },
  LESSON: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/content/lessons/${t.id}` } : null),
  },
  SCHOOL: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/admin/schools/${t.id}` } : null),
  },
  QUIZ: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/assessment/quizzes/${t.id}` } : null),
  },
  QUESTION: {
    type: 'url',
    resolve: (t) => (t.id ? { path: `/assessment/questions/${t.id}` } : null),
  },
};

export function resolveResource(target: AuditTargetDto | null): RouteResolver | null {
  if (!target?.type) return null;
  return RESOURCE_NAVIGATION[target.type as ResourceType] ?? null;
}
