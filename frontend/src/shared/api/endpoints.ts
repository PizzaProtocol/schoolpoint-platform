/**
 * Centralized API endpoint registry.
 *
 * All API services MUST use this registry instead of hardcoded strings.
 * Single source of truth for all backend route definitions.
 */
export const API_ENDPOINTS = {
  /** Identity & authentication */
  identity: {
    login: '/api/v1/identity/login',
    me: '/api/v1/identity/me',
  },

  /** Password management */
  password: {
    change: '/api/v1/auth/password/change',
    changeRequired: '/api/v1/auth/change-password-required',
    resetRequest: '/api/v1/auth/password/reset/request',
    resetConfirm: '/api/v1/auth/password/reset/confirm',
  },

  /** Email verification */
  email: {
    verify: '/api/v1/auth/verify-email',
    resendVerification: '/api/v1/auth/resend-verification',
  },

  /** Application context */
  context: {
    get: '/api/v1/context',
    schools: '/api/v1/schools',
  },

  /** Content Studio academic context */
  contentContext: {
    programs: '/api/content/context/programs',
    subjects: (programId: number) => `/api/content/context/programs/${programId}/subjects`,
    gradesByProgram: (programId: number) =>
      `/api/content/context/programs/${programId}/grades`,
  },

  /** Reference data endpoints — excluded from tenant context headers */
  reference: {
    subjects: '/api/v1/subjects',
    subjectTypes: '/api/v1/subject-types',
    learningAreas: '/api/v1/learning-areas',
    educationSystems: '/api/v1/education-systems',
    gradeLevels: '/api/v1/grade-levels',
  },

  /**
   * Content hierarchy endpoints (Program → ProgramGrade → ProgramGradeSubject →
   * Curriculum → Topic → Lesson → Activity). All paths are built from the
   * owning parent id to enforce the linear chain.
   */
  content: {
    programs: '/api/v1/programs',
    programsByEducationSystem: (id: number) => `/api/v1/programs/by-education-system/${id}`,
    program: (id: number) => `/api/v1/programs/${id}`,
    programPublish: (id: number) => `/api/v1/programs/${id}/publish`,
    programArchive: (id: number) => `/api/v1/programs/${id}/archive`,
    programRestore: (id: number) => `/api/v1/programs/${id}/restore`,
    programGrades: (programId: number) => `/api/v1/programs/${programId}/grades`,
    programSubjects: (programId: number) => `/api/v1/programs/${programId}/subjects`,
    programSubject: (programId: number, subjectId: number) =>
      `/api/v1/programs/${programId}/subjects/${subjectId}`,
    programGradeSubjectCurriculums: (subjectId: number) =>
      `/api/v1/program-grade-subjects/${subjectId}/curriculums`,
    curriculums: '/api/v1/curriculums',
    curriculumsByProgram: (programId: number) => `/api/v1/curriculums/by-program/${programId}`,
    curriculum: (id: number) => `/api/v1/curriculums/${id}`,
    curriculumPublish: (id: number) => `/api/v1/curriculums/${id}/publish`,
    curriculumArchive: (id: number) => `/api/v1/curriculums/${id}/archive`,
    curriculumRestore: (id: number) => `/api/v1/curriculums/${id}/restore`,
    curriculumTopics: (curriculumId: number) => `/api/v1/curricula/${curriculumId}/topics`,
    curriculumTopic: (curriculumId: number, id: number) =>
      `/api/v1/curricula/${curriculumId}/topics/${id}`,
    curriculumTopicPublish: (curriculumId: number, id: number) =>
      `/api/v1/curricula/${curriculumId}/topics/${id}/publish`,
    curriculumTopicArchive: (curriculumId: number, id: number) =>
      `/api/v1/curricula/${curriculumId}/topics/${id}/archive`,
    curriculumTopicRestore: (curriculumId: number, id: number) =>
      `/api/v1/curricula/${curriculumId}/topics/${id}/restore`,
    topicLessons: (topicId: number) => `/api/v1/topics/${topicId}/lessons`,
    topicLesson: (topicId: number, id: number) => `/api/v1/topics/${topicId}/lessons/${id}`,
    topicLessonMove: (topicId: number, id: number) => `/api/v1/topics/${topicId}/lessons/${id}/move`,
    lessonActivities: (lessonId: number) => `/api/v1/lessons/${lessonId}/activities`,
    lessonActivity: (lessonId: number, id: number) => `/api/v1/lessons/${lessonId}/activities/${id}`,
  },

  /** User management */
  users: {
    list: '/api/v1/users',
    detail: '/api/v1/users',
    settings: '/api/v1/users/me/settings',
  },

  /** Account & profile */
  account: {
    email: '/api/v1/account/email',
    emailConfirm: '/api/v1/account/email/confirm',
    preferences: '/api/v1/profile/preferences',
  },

  /** Onboarding */
  onboarding: {
    quiz: '/api/v1/onboarding/quiz',
    submit: '/api/v1/onboarding/quiz/submit',
  },

  /** Assessment */
  assessment: {
    questions: '/api/v1/questions',
    tags: '/api/v1/tags',
    questionVersions: (questionId: number) => `/api/v1/questions/${questionId}/versions`,
  },

  /** Admin */
  admin: {
    staff: '/api/v1/admin/staff',
    administrators: '/api/v1/admin/administrators',
    audit: {
      events: '/api/v1/admin/audit/events',
      exportCsv: '/api/v1/admin/audit/export/csv',
      exportJson: '/api/v1/admin/audit/export/json',
    },
    users: '/api/v1/admin/users',
  },

  /** Navigation */
  navigation: {
    tree: '/api/navigation',
    version: '/api/navigation/version',
  },

  /** Translations */
  translations: {
    get: (lang: string) => `/api/v1/translations/${lang}`,
    languages: '/api/v1/languages',
  },
} as const;
