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
    subjectsByGrade: (programId: number, gradeId: number) =>
      `/api/content/context/programs/${programId}/grades/${gradeId}/subjects`,
  },

  /** Reference data endpoints — excluded from tenant context headers */
  reference: {
    subjects: '/api/v1/subjects',
    subjectTypes: '/api/v1/subject-types',
    learningAreas: '/api/v1/learning-areas',
    educationSystems: '/api/v1/education-systems',
    /** @deprecated GradeLevel reference — will be removed after migration to ProgramGrade model */
    gradeLevels: '/api/v1/grade-levels',
  },

  /**
   * Content hierarchy endpoints (Program → ProgramGrade → ProgramGradeSubject →
   * Topic → Lesson → Activity). All paths are built from the owning parent id
   * to enforce the linear chain.
   */
  content: {
    programs: '/api/v1/programs',
    programsByEducationSystem: (id: number) => `/api/v1/programs/by-education-system/${id}`,
    program: (id: number) => `/api/v1/programs/${id}`,
    programPublish: (id: number) => `/api/v1/programs/${id}/publish`,
    programDraft: (id: number) => `/api/v1/programs/${id}/draft`,
    programArchive: (id: number) => `/api/v1/programs/${id}/archive`,
    programRestore: (id: number) => `/api/v1/programs/${id}/restore`,
    programGrades: (programId: number) => `/api/v1/programs/${programId}/grades`,
    programSubjects: (programId: number) => `/api/v1/programs/${programId}/subjects`,
    programSubject: (programId: number, subjectId: number) =>
      `/api/v1/programs/${programId}/subjects/${subjectId}`,
    programStructure: (programId: number) => `/api/v1/programs/${programId}/structure`,
    programStructureGenerate: (programId: number) =>
      `/api/v1/programs/${programId}/structure/generate`,
    programGrade: (programId: number, programGradeId: number) =>
      `/api/v1/programs/${programId}/grades/${programGradeId}`,
    programGradeSubjects: (programId: number, programGradeId: number) =>
      `/api/v1/programs/${programId}/grades/${programGradeId}/subjects`,
    programGradeSubject: (programId: number, programGradeId: number, subjectId: number) =>
      `/api/v1/programs/${programId}/grades/${programGradeId}/subjects/${subjectId}`,
    programGradesReorder: (programId: number) =>
      `/api/v1/programs/${programId}/grades/reorder`,
    programGradeSubjectsReorder: (programId: number, programGradeId: number) =>
      `/api/v1/programs/${programId}/grades/${programGradeId}/subjects/reorder`,
    programGradeSubjectsCopy: (programId: number) =>
      `/api/v1/programs/${programId}/grades/copy-subjects`,
    programGradeSubjectById: (programGradeSubjectId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}`,
    programGradeSubjectTopics: (programGradeSubjectId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics`,
    programGradeSubjectTopic: (programGradeSubjectId: number, topicId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/${topicId}`,
    programGradeSubjectTopicsReorder: (programGradeSubjectId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/reorder`,
    programGradeSubjectTopicDuplicate: (programGradeSubjectId: number, topicId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/${topicId}/duplicate`,
    programGradeSubjectTopicPublish: (programGradeSubjectId: number, topicId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/${topicId}/publish`,
    programGradeSubjectTopicArchive: (programGradeSubjectId: number, topicId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/${topicId}/archive`,
    programGradeSubjectTopicRestore: (programGradeSubjectId: number, topicId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/${topicId}/restore`,
    programGradeSubjectTopicVisibility: (programGradeSubjectId: number, topicId: number) =>
      `/api/v1/program-grade-subjects/${programGradeSubjectId}/topics/${topicId}/visibility`,
    topicLessons: (topicId: number) => `/api/v1/topics/${topicId}/lessons`,
    topicLessonsReorder: (topicId: number) => `/api/v1/topics/${topicId}/lessons/reorder`,
    topicLesson: (topicId: number, id: number) => `/api/v1/topics/${topicId}/lessons/${id}`,
    topicLessonMove: (topicId: number, id: number) => `/api/v1/topics/${topicId}/lessons/${id}/move`,
    lessonActivities: (lessonId: number) => `/api/v1/lessons/${lessonId}/activities`,
    lessonActivitiesReorder: (lessonId: number) => `/api/v1/lessons/${lessonId}/activities/reorder`,
    lessonActivity: (lessonId: number, id: number) => `/api/v1/lessons/${lessonId}/activities/${id}`,
    /** Lesson document workspace (RFC: LESSON_DOCUMENT_RFC v3) */
    lessonDrafts: '/api/v1/lessons/drafts',
    lessonDocument: (topicId: number, lessonId: number) => `/api/v1/topics/${topicId}/lessons/${lessonId}/document`,
    lessonAssets: (lessonId: number) => `/api/v1/lessons/${lessonId}/assets`,
    /** Lesson "Аудио урока": lesson-owned AUDIO assets + attach existing flow. */
    lessonAudioAssets: (lessonId: number) => `/api/v1/lessons/${lessonId}/audio-assets`,
    lessonAudioAvailableAssets: (lessonId: number) => `/api/v1/assets/available-audio?lessonId=${lessonId}`,
    lessonAudioImport: (lessonId: number) => `/api/v1/lessons/${lessonId}/assets/import-audio`,
    assetDownload: (assetUuid: string) => `/api/v1/assets/${assetUuid}/download`,
    /** AUDIO playback stream (Phase 2 backend: Range-capable, inline disposition). */
    assetStream: (assetUuid: string) => `/api/v1/assets/${assetUuid}/stream`,
    lessonPublish: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/publish`,
    lessonUnpublish: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/unpublish`,
    lessonArchive: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/archive`,
    lessonRestore: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/restore`,
    /** Lesson readiness (system requirements + author confirmation). Backend is the source of truth. */
    lessonReadiness: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/readiness`,
    /** Per-user Lesson Editor state (expanded PDF panel). Backend is the source of truth. */
    lessonEditorState: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/editor-state`,
    lessonReadinessAuthor: (topicId: number, lessonId: number) =>
      `/api/v1/topics/${topicId}/lessons/${lessonId}/readiness/author`,
    /** Homework (lesson-scoped + homework-scoped) */
    lessonHomework: (lessonId: number) => `/api/v1/lessons/${lessonId}/homework`,
    homework: (homeworkId: number) => `/api/v1/homework/${homeworkId}`,
    homeworkArchive: (homeworkId: number) => `/api/v1/homework/${homeworkId}/archive`,
    homeworkRestore: (homeworkId: number) => `/api/v1/homework/${homeworkId}/restore`,
    homeworkItems: (homeworkId: number) => `/api/v1/homework/${homeworkId}/items`,
    homeworkItem: (homeworkId: number, itemId: number) =>
      `/api/v1/homework/${homeworkId}/items/${itemId}`,
    homeworkItemsReorder: (homeworkId: number) => `/api/v1/homework/${homeworkId}/items/reorder`,
    /** Exercise Library (reusable exercises) */
    exercises: '/api/v1/exercises',
    exercise: (id: number) => `/api/v1/exercises/${id}`,
    exercisePublish: (id: number) => `/api/v1/exercises/${id}/publish`,
    exerciseUnpublish: (id: number) => `/api/v1/exercises/${id}/unpublish`,
    exerciseArchive: (id: number) => `/api/v1/exercises/${id}/archive`,
    exerciseRestore: (id: number) => `/api/v1/exercises/${id}/restore`,
    exerciseCopy: (id: number) => `/api/v1/exercises/${id}/copy`,
    exerciseRestoreDeleted: (id: number) => `/api/v1/exercises/${id}/restore-deleted`,
    exerciseGrades: (id: number) => `/api/v1/exercises/${id}/grades`,
    exerciseTopics: (id: number) => `/api/v1/exercises/${id}/topics`,
    exerciseTags: (id: number) => `/api/v1/exercises/${id}/tags`,
    exerciseExportDocument: (id: number) => `/api/v1/exercises/${id}/export-document`,
    exercisePdfDocuments: (id: number) => `/api/v1/exercises/${id}/pdf-documents`,
    exercisePdfDocument: (id: number, docId: string) => `/api/v1/exercises/${id}/pdf-documents/${docId}`,
    exercisePdfDocumentFields: (id: number, docId: string) => `/api/v1/exercises/${id}/pdf-documents/${docId}/fields`,
    exercisePdfDocumentAnnotations: (id: number, docId: string) => `/api/v1/exercises/${id}/pdf-documents/${docId}/annotations`,
    exercisePdfDocumentSourcePages: (id: number, docId: string) => `/api/v1/exercises/${id}/pdf-documents/${docId}/source-page-indices`,
    exercisePdfStudentDocuments: (id: number) => `/api/v1/exercises/${id}/pdf-documents/student-documents`,
    exercisePdfSubmit: (id: number, docId: string) => `/api/v1/exercises/${id}/pdf-documents/${docId}/submit`,
    exerciseAudioDocuments: (id: number) => `/api/v1/exercises/${id}/audio-documents`,
    exerciseAudioStudentDocuments: (id: number) => `/api/v1/exercises/${id}/audio-documents/student-list`,
    exerciseAudioAttach: (id: number) => `/api/v1/exercises/${id}/audio-documents/attach`,
    exerciseAudioAvailableAssets: (id: number) => `/api/v1/exercises/${id}/audio-documents/available-audio-assets`,
    exerciseAudioDocument: (id: number, audioId: string) => `/api/v1/exercises/${id}/audio-documents/${audioId}`,
    exerciseAudioDocumentFile: (id: number, audioId: string) => `/api/v1/exercises/${id}/audio-documents/${audioId}/file`,
    exerciseAudioDocumentsReorder: (id: number) => `/api/v1/exercises/${id}/audio-documents/reorder`,
    lessonExportDocument: (id: number) => `/api/v1/lessons/${id}/export-document`,
    /** YouTube video verification (YT-3) */
    youtubeVerify: (videoId: string) => `/api/youtube/verify?videoId=${encodeURIComponent(videoId)}`,
  },

  /** User management */
  users: {
    list: '/api/v1/users',
    detail: '/api/v1/users',
    settings: '/api/v1/users/me/settings',
    preferences: '/api/v1/users/me/preferences',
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
    quizzes: '/api/v1/quizzes',
    questions: '/api/v1/questions',
    tags: '/api/v1/tags',
    questionVersions: (questionId: number) => `/api/v1/questions/${questionId}/versions`,
    studentQuestion: (questionId: string) => `/api/v1/questions/${questionId}/student`,
    submitAnswer: (questionVersionId: string) => `/api/v1/questions/${questionVersionId}/answer`,
    studentSnapshotAttempt: (exerciseReferenceId: string, questionSnapshotId: string) => `/api/v1/student/exercise-references/${exerciseReferenceId}/questions/${questionSnapshotId}/attempts`,
  },

  /** Admin */
  admin: {
    staff: '/api/v1/admin/staff',
    staffPasswordReset: (userId: number) => `/api/v1/admin/staff/${userId}/password-reset`,
    administrators: '/api/v1/admin/administrators',
    systemHealth: '/api/v1/admin/system-health',
    systemAdmins: '/api/v1/admin/system-admins',
    accessRecovery: {
      base: '/api/v1/admin/access-recovery',
      bulkResetPasswords: '/api/v1/admin/access-recovery/bulk-reset-passwords',
      bulkUnlock: '/api/v1/admin/access-recovery/bulk-unlock',
      sendResetLinks: '/api/v1/admin/access-recovery/send-reset-links',
      history: (page: number, size: number) =>
        `/api/v1/admin/access-recovery/history?page=${page}&size=${size}`,
    },
    audit: {
      events: '/api/v1/admin/audit/events',
      timeline: (resourceType: string, resourceId: string | number) =>
        `/api/v1/admin/audit/timeline/${resourceType}/${resourceId}`,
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

  /** Dashboards (statistics / activity / health brief) */
  dashboard: {
    statistics: '/api/v1/dashboard/statistics',
    activity: '/api/v1/dashboard/activity',
    health: '/api/v1/dashboard/health',
  },

  /** Topic proposals workflow */
  topicProposals: {
    base: '/api/v1/topic-proposals',
    my: '/api/v1/topic-proposals/my',
    byId: (id: number) => `/api/v1/topic-proposals/${id}`,
    approve: (id: number) => `/api/v1/topic-proposals/${id}/approve`,
    reject: (id: number) => `/api/v1/topic-proposals/${id}/reject`,
    cancel: (id: number) => `/api/v1/topic-proposals/${id}/cancel`,
  },

  /**
   * System-admin health alias.
   * Backend serves both `/api/v1/admin/system-health` and
   * `/api/v1/system-admin/health` from the same handler — keep both
   * entries distinct and do not unify them.
   */
  systemAdmin: {
    health: '/api/v1/system-admin/health',
  },

  /** Translations */
  translations: {
    get: (lang: string) => `/api/v1/translations/${lang}`,
    languages: '/api/v1/languages',
  },
} as const;
