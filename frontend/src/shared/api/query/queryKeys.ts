import { queryKeyFactory } from './queryFactory';

export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
    login: ['auth', 'login'] as const,
  },
  context: {
    context: ['context'] as const,
    contextPrograms: ['context', 'programs'] as const,
    contextSubjects: (programId: number) => ['context', 'subjects', programId] as const,
    contextGrades: (programId: number, subjectId: number) =>
      ['context', 'grades', programId, subjectId] as const,
    contextGradesByProgram: (programId: number) =>
      ['context', 'gradesByProgram', programId] as const,
    contextSubjectsByGrade: (programId: number, gradeId: number) =>
      ['context', 'subjectsByGrade', programId, gradeId] as const,
  },
  users: {
    ...queryKeyFactory('users'),
    byStatus: (status: string) => ['users', 'status', status] as const,
    deleted: () => ['users', 'deleted'] as const,
    statistics: () => ['users', 'statistics'] as const,
  },
  roles: {
    ...queryKeyFactory('roles'),
    assignment: {
      ...queryKeyFactory('role-assignment'),
      byRole: (roleCode: string) => ['role-assignment', 'by-role', roleCode] as const,
    },
    audit: (roleCode: string, filters: Record<string, unknown>) =>
      ['roleAudit', roleCode, filters] as const,
  },
  permissions: {
    ...queryKeyFactory('permissions'),
    catalog: () => ['permissions', 'catalog'] as const,
    userPermissions: (userId: number) => ['permissions', 'user', userId] as const,
  },
  programs: {
    ...queryKeyFactory('programs'),
  },
  gradeSubjects: {
    ...queryKeyFactory('grade-subjects'),
    withCurriculum: (programId: number) =>
      ['grade-subjects', 'with-curriculum', programId] as const,
  },
  subjects: {
    ...queryKeyFactory('subjects'),
  },
  topics: {
    ...queryKeyFactory('topics'),
    byGradeSubject: (gradeSubjectId: number) =>
      ['topics', 'by-grade-subject', gradeSubjectId] as const,
  },
  lessons: {
    ...queryKeyFactory('lessons'),
    byTopic: (topicId: number) => ['lessons', 'by-topic', topicId] as const,
  },
  activities: {
    ...queryKeyFactory('activities'),
    byLesson: (lessonId: number) => ['activities', 'by-lesson', lessonId] as const,
  },
  gradeLevels: {
    all: ['grade-levels'] as const,
    lists: () => ['grade-levels', 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      ['grade-levels', 'list', filters] as const,
  },
  assessment: {
    questions: {
      ...queryKeyFactory('questions'),
    },
    tags: {
      ...queryKeyFactory('tags'),
    },
    questionVersions: (questionId: number) =>
      ['question-versions', questionId] as const,
    cascade: {
      curricula: (programId: number) =>
        ['cascade', 'curricula', programId] as const,
      topics: (curriculumId: number) =>
        ['cascade', 'topics', curriculumId] as const,
      lessons: (topicId: number) =>
        ['cascade', 'lessons', topicId] as const,
    },
  },
  onboarding: {
    quiz: ['onboarding', 'quiz'] as const,
    submit: ['onboarding', 'submit'] as const,
  },
  dashboard: {
    statistics: ['dashboard', 'statistics'] as const,
    admin: {
      stats: ['dashboard', 'admin', 'stats'] as const,
      recentActivity: ['dashboard', 'admin', 'recent-activity'] as const,
      health: ['dashboard', 'admin', 'health'] as const,
    },
  },
  administrators: {
    ...queryKeyFactory('administrators'),
    audit: (adminId: number) => ['administrators', 'audit', adminId] as const,
  },
  staff: {
    ...queryKeyFactory('staff'),
  },
  audit: {
    events: (filters: Record<string, unknown>) => ['audit', filters] as const,
    analytics: {
      statistics: (filters: Record<string, unknown>) =>
        ['auditStats', 'statistics', filters] as const,
      topActors: (filters: Record<string, unknown>) =>
        ['auditStats', 'topActors', filters] as const,
    },
  },
  learningAreas: {
    ...queryKeyFactory('learning-areas'),
  },
  subjectTypes: {
    ...queryKeyFactory('subject-types'),
  },
  account: {
    emailChange: ['email-change'] as const,
    settings: ['user-settings'] as const,
    preferences: ['profile-preferences'] as const,
  },
  navigation: {
    tree: ['navigation', 'tree'] as const,
    version: ['navigation', 'version'] as const,
  },
  educationSystem: {
    ...queryKeyFactory('education-system'),
  },
  accessRecovery: {
    history: (filters: Record<string, unknown>) =>
      ['access-recovery', 'history', filters] as const,
  },
  developer: {
    session: ['developer', 'session'] as const,
    users: {
      ...queryKeyFactory('developer-users'),
    },
  },
  system: {
    health: ['system-admin', 'health'] as const,
  },
} as const;
