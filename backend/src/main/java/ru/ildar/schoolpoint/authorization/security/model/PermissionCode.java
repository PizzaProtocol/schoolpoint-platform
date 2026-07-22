package ru.ildar.schoolpoint.authorization.security.model;

/**
 * Permission codes derived from {@code permission-catalog.yaml} (Single Source of Truth).
 *
 * <p>Every constant in this file corresponds to a permission in the YAML catalog.
 * ACTIVE permissions are listed first in resource-alphabetical order, followed by
 * DEPRECATED permissions. Utility methods are maintained by hand.
 */
public final class PermissionCode {

    private PermissionCode() {
    }

    // =====================================================================
    // ACTIVE PERMISSIONS
    // =====================================================================

    // ---- DASHBOARD ----
    public static final String DASHBOARD_VIEW = "DASHBOARD_VIEW";
    public static final String DASHBOARD_CREATE = "DASHBOARD_CREATE";
    public static final String DASHBOARD_EDIT = "DASHBOARD_EDIT";
    public static final String DASHBOARD_DELETE = "DASHBOARD_DELETE";
    public static final String DASHBOARD_SHARE = "DASHBOARD_SHARE";

    // ---- USER ----
    public static final String USER_VIEW = "USER_VIEW";
    public static final String USER_CREATE = "USER_CREATE";
    public static final String USER_EDIT = "USER_EDIT";
    public static final String USER_DELETE = "USER_DELETE";
    public static final String USER_ACTIVATE = "USER_ACTIVATE";
    public static final String USER_DEACTIVATE = "USER_DEACTIVATE";
    public static final String USER_RESET_PASSWORD = "USER_RESET_PASSWORD";
    public static final String USER_FORCE_LOGOUT = "USER_FORCE_LOGOUT";
    public static final String USER_EMAIL_VERIFY = "USER_EMAIL_VERIFY";

    // ---- ROLE ----
    public static final String ROLE_VIEW = "ROLE_VIEW";
    public static final String ROLE_CREATE = "ROLE_CREATE";
    public static final String ROLE_EDIT = "ROLE_EDIT";
    public static final String ROLE_DELETE = "ROLE_DELETE";
    public static final String ROLE_ASSIGN = "ROLE_ASSIGN";
    public static final String ROLE_ASSIGN_PERMISSION = "ROLE_ASSIGN_PERMISSION";

    // ---- PERMISSION ----
    public static final String PERMISSION_VIEW = "PERMISSION_VIEW";
    public static final String PERMISSION_CREATE = "PERMISSION_CREATE";
    public static final String PERMISSION_EDIT = "PERMISSION_EDIT";
    public static final String PERMISSION_DELETE = "PERMISSION_DELETE";
    public static final String PERMISSION_GRANT = "PERMISSION_GRANT";
    public static final String PERMISSION_REVOKE = "PERMISSION_REVOKE";

    // ---- AUDIT ----
    public static final String AUDIT_VIEW = "AUDIT_VIEW";
    public static final String AUDIT_EXPORT = "AUDIT_EXPORT";

    // ---- SETTINGS ----
    public static final String SETTINGS_VIEW = "SETTINGS_VIEW";
    public static final String SETTINGS_EDIT = "SETTINGS_EDIT";

    // ---- EDUCATION_SYSTEM ----
    public static final String EDUCATION_SYSTEM_VIEW = "EDUCATION_SYSTEM_VIEW";

    // ---- SYSTEM_HEALTH ----
    public static final String SYSTEM_HEALTH_VIEW = "SYSTEM_HEALTH_VIEW";

    // ---- SYSTEM_ADMIN ----
    public static final String SYSTEM_ADMIN_VIEW = "SYSTEM_ADMIN_VIEW";
    public static final String SYSTEM_ADMIN_CREATE = "SYSTEM_ADMIN_CREATE";
    public static final String SYSTEM_ADMIN_EDIT = "SYSTEM_ADMIN_EDIT";
    public static final String SYSTEM_ADMIN_DELETE = "SYSTEM_ADMIN_DELETE";
    public static final String SYSTEM_ADMIN_RESEND_INVITATION = "SYSTEM_ADMIN_RESEND_INVITATION";

    // ---- ACCESS_RECOVERY ----
    public static final String ACCESS_RECOVERY_VIEW = "ACCESS_RECOVERY_VIEW";
    public static final String ACCESS_RECOVERY_RESET_PASSWORD = "ACCESS_RECOVERY_RESET_PASSWORD";

    // ---- ORGANIZATION ----
    public static final String ORGANIZATION_VIEW = "ORGANIZATION_VIEW";
    public static final String ORGANIZATION_CREATE = "ORGANIZATION_CREATE";
    public static final String ORGANIZATION_EDIT = "ORGANIZATION_EDIT";
    public static final String ORGANIZATION_DELETE = "ORGANIZATION_DELETE";

    // ---- MEMBERSHIP ----
    public static final String MEMBERSHIP_VIEW = "MEMBERSHIP_VIEW";
    public static final String MEMBERSHIP_CREATE = "MEMBERSHIP_CREATE";
    public static final String MEMBERSHIP_EDIT = "MEMBERSHIP_EDIT";
    public static final String MEMBERSHIP_DELETE = "MEMBERSHIP_DELETE";

    // ---- INVITATION ----
    public static final String INVITATION_VIEW = "INVITATION_VIEW";
    public static final String INVITATION_CREATE = "INVITATION_CREATE";
    public static final String INVITATION_REVOKE = "INVITATION_REVOKE";

    // ---- TEACHER_PROFILE ----
    public static final String TEACHER_PROFILE_VIEW = "TEACHER_PROFILE_VIEW";
    public static final String TEACHER_PROFILE_EDIT = "TEACHER_PROFILE_EDIT";

    // ---- STUDENT_PROFILE ----
    public static final String STUDENT_PROFILE_VIEW = "STUDENT_PROFILE_VIEW";
    public static final String STUDENT_PROFILE_EDIT = "STUDENT_PROFILE_EDIT";

    // ---- PARENT_PROFILE ----
    public static final String PARENT_PROFILE_VIEW = "PARENT_PROFILE_VIEW";
    public static final String PARENT_PROFILE_EDIT = "PARENT_PROFILE_EDIT";

    // ---- ONBOARDING ----
    public static final String ONBOARDING_VIEW = "ONBOARDING_VIEW";
    public static final String ONBOARDING_ANSWER = "ONBOARDING_ANSWER";

    // ---- SUBJECT ----
    public static final String SUBJECT_VIEW = "SUBJECT_VIEW";
    public static final String SUBJECT_MANAGE = "SUBJECT_MANAGE";

    // ---- SUBJECT_TYPE ----
    public static final String SUBJECT_TYPE_VIEW = "SUBJECT_TYPE_VIEW";
    public static final String SUBJECT_TYPE_MANAGE = "SUBJECT_TYPE_MANAGE";

    // ---- LEARNING_AREA ----
    public static final String LEARNING_AREA_VIEW = "LEARNING_AREA_VIEW";
    public static final String LEARNING_AREA_MANAGE = "LEARNING_AREA_MANAGE";

    // ---- TAG ----
    public static final String TAG_VIEW = "TAG_VIEW";
    public static final String TAG_MANAGE = "TAG_MANAGE";

    // ---- GRADE_SCALE ----
    public static final String GRADE_SCALE_VIEW = "GRADE_SCALE_VIEW";
    public static final String GRADE_SCALE_MANAGE = "GRADE_SCALE_MANAGE";

    // ---- GRADE_VALUE ----
    public static final String GRADE_VALUE_VIEW = "GRADE_VALUE_VIEW";
    public static final String GRADE_VALUE_MANAGE = "GRADE_VALUE_MANAGE";

    // ---- GRADE_RULE ----
    public static final String GRADE_RULE_VIEW = "GRADE_RULE_VIEW";
    public static final String GRADE_RULE_MANAGE = "GRADE_RULE_MANAGE";

    // ---- GRADE_LEVEL ----
    public static final String GRADE_LEVEL_VIEW = "GRADE_LEVEL_VIEW";
    public static final String GRADE_LEVEL_MANAGE = "GRADE_LEVEL_MANAGE";

    // ---- CLASS_TEMPLATE ----
    public static final String CLASS_TEMPLATE_VIEW = "CLASS_TEMPLATE_VIEW";
    public static final String CLASS_TEMPLATE_MANAGE = "CLASS_TEMPLATE_MANAGE";

    // ---- CLASS_LETTER ----
    public static final String CLASS_LETTER_VIEW = "CLASS_LETTER_VIEW";
    public static final String CLASS_LETTER_MANAGE = "CLASS_LETTER_MANAGE";

    // ---- SCHOOL ----
    public static final String SCHOOL_VIEW = "SCHOOL_VIEW";
    public static final String SCHOOL_MANAGE = "SCHOOL_MANAGE";

    // ---- SCHOOL_CLASS ----
    public static final String SCHOOL_CLASS_VIEW = "SCHOOL_CLASS_VIEW";
    public static final String SCHOOL_CLASS_MANAGE = "SCHOOL_CLASS_MANAGE";

    // ---- COURSE ----
    public static final String COURSE_VIEW = "COURSE_VIEW";
    public static final String COURSE_CREATE = "COURSE_CREATE";
    public static final String COURSE_EDIT = "COURSE_EDIT";
    public static final String COURSE_DELETE = "COURSE_DELETE";

    // ---- STUDENT_GRADE ----
    public static final String STUDENT_GRADE_VIEW = "STUDENT_GRADE_VIEW";
    public static final String STUDENT_GRADE_CREATE = "STUDENT_GRADE_CREATE";
    public static final String STUDENT_GRADE_EDIT = "STUDENT_GRADE_EDIT";
    public static final String STUDENT_GRADE_APPROVE = "STUDENT_GRADE_APPROVE";
    public static final String STUDENT_GRADE_REJECT = "STUDENT_GRADE_REJECT";

    // ---- TOPIC ----
    public static final String TOPIC_VIEW = "TOPIC_VIEW";
    public static final String TOPIC_CREATE = "TOPIC_CREATE";
    public static final String TOPIC_EDIT = "TOPIC_EDIT";
    public static final String TOPIC_DELETE = "TOPIC_DELETE";
    public static final String TOPIC_PUBLISH = "TOPIC_PUBLISH";
    public static final String TOPIC_ARCHIVE = "TOPIC_ARCHIVE";
    public static final String TOPIC_RESTORE = "TOPIC_RESTORE";

    // ---- CHAPTER ----
    public static final String CHAPTER_VIEW = "CHAPTER_VIEW";
    public static final String CHAPTER_CREATE = "CHAPTER_CREATE";
    public static final String CHAPTER_EDIT = "CHAPTER_EDIT";
    public static final String CHAPTER_DELETE = "CHAPTER_DELETE";
    public static final String CHAPTER_PUBLISH = "CHAPTER_PUBLISH";
    public static final String CHAPTER_ARCHIVE = "CHAPTER_ARCHIVE";
    public static final String CHAPTER_RESTORE = "CHAPTER_RESTORE";

    // ---- LESSON ----
    public static final String LESSON_VIEW = "LESSON_VIEW";
    public static final String LESSON_CREATE = "LESSON_CREATE";
    public static final String LESSON_EDIT = "LESSON_EDIT";
    public static final String LESSON_DELETE = "LESSON_DELETE";
    public static final String LESSON_PUBLISH = "LESSON_PUBLISH";
    public static final String LESSON_ARCHIVE = "LESSON_ARCHIVE";
    public static final String LESSON_RESTORE = "LESSON_RESTORE";

    // ---- ACTIVITY ----
    public static final String ACTIVITY_VIEW = "ACTIVITY_VIEW";
    public static final String ACTIVITY_CREATE = "ACTIVITY_CREATE";
    public static final String ACTIVITY_EDIT = "ACTIVITY_EDIT";
    public static final String ACTIVITY_DELETE = "ACTIVITY_DELETE";
    public static final String ACTIVITY_PUBLISH = "ACTIVITY_PUBLISH";
    public static final String ACTIVITY_ARCHIVE = "ACTIVITY_ARCHIVE";
    public static final String ACTIVITY_RESTORE = "ACTIVITY_RESTORE";

    // ---- QUIZ ----
    public static final String QUIZ_VIEW = "QUIZ_VIEW";
    public static final String QUIZ_CREATE = "QUIZ_CREATE";
    public static final String QUIZ_EDIT = "QUIZ_EDIT";
    public static final String QUIZ_DELETE = "QUIZ_DELETE";
    public static final String QUIZ_PUBLISH = "QUIZ_PUBLISH";
    public static final String QUIZ_ARCHIVE = "QUIZ_ARCHIVE";
    public static final String QUIZ_REVIEW = "QUIZ_REVIEW";
    public static final String QUIZ_ASSIGN = "QUIZ_ASSIGN";
    public static final String QUIZ_ATTEMPT = "QUIZ_ATTEMPT";
    public static final String QUIZ_RESTORE = "QUIZ_RESTORE";

    // ---- QUESTION ----
    public static final String QUESTION_VIEW = "QUESTION_VIEW";
    public static final String QUESTION_CREATE = "QUESTION_CREATE";
    public static final String QUESTION_EDIT = "QUESTION_EDIT";
    public static final String QUESTION_DELETE = "QUESTION_DELETE";
    public static final String QUESTION_PUBLISH = "QUESTION_PUBLISH";
    public static final String QUESTION_ARCHIVE = "QUESTION_ARCHIVE";
    public static final String QUESTION_REVIEW = "QUESTION_REVIEW";
    public static final String QUESTION_ANSWER = "QUESTION_ANSWER";
    public static final String QUESTION_RESTORE = "QUESTION_RESTORE";

    // ---- PROGRAM ----
    public static final String PROGRAM_VIEW = "PROGRAM_VIEW";
    public static final String PROGRAM_CREATE = "PROGRAM_CREATE";
    public static final String PROGRAM_EDIT = "PROGRAM_EDIT";
    public static final String PROGRAM_DELETE = "PROGRAM_DELETE";
    public static final String PROGRAM_ACTIVATE = "PROGRAM_ACTIVATE";
    public static final String PROGRAM_DEACTIVATE = "PROGRAM_DEACTIVATE";

    // ---- CURRICULUM ----
    public static final String CURRICULUM_VIEW = "CURRICULUM_VIEW";
    public static final String CURRICULUM_CREATE = "CURRICULUM_CREATE";
    public static final String CURRICULUM_EDIT = "CURRICULUM_EDIT";
    public static final String CURRICULUM_PUBLISH = "CURRICULUM_PUBLISH";
    public static final String CURRICULUM_ARCHIVE = "CURRICULUM_ARCHIVE";
    public static final String CURRICULUM_RESTORE = "CURRICULUM_RESTORE";

    // ---- PROGRAM_CURRICULUM ----
    public static final String PROGRAM_CURRICULUM_VIEW = "PROGRAM_CURRICULUM_VIEW";
    public static final String PROGRAM_CURRICULUM_CREATE = "PROGRAM_CURRICULUM_CREATE";
    public static final String PROGRAM_CURRICULUM_EDIT = "PROGRAM_CURRICULUM_EDIT";
    public static final String PROGRAM_CURRICULUM_DELETE = "PROGRAM_CURRICULUM_DELETE";
    public static final String PROGRAM_CURRICULUM_ACTIVATE = "PROGRAM_CURRICULUM_ACTIVATE";
    public static final String PROGRAM_CURRICULUM_DEACTIVATE = "PROGRAM_CURRICULUM_DEACTIVATE";
    public static final String PROGRAM_CURRICULUM_ARCHIVE = "PROGRAM_CURRICULUM_ARCHIVE";
    public static final String PROGRAM_CURRICULUM_RESTORE = "PROGRAM_CURRICULUM_RESTORE";

    // ---- CURRICULUM_GRADE_SUBJECT ----
    public static final String CURRICULUM_GRADE_SUBJECT_VIEW = "CURRICULUM_GRADE_SUBJECT_VIEW";
    public static final String CURRICULUM_GRADE_SUBJECT_CREATE = "CURRICULUM_GRADE_SUBJECT_CREATE";
    public static final String CURRICULUM_GRADE_SUBJECT_EDIT = "CURRICULUM_GRADE_SUBJECT_EDIT";
    public static final String CURRICULUM_GRADE_SUBJECT_DELETE = "CURRICULUM_GRADE_SUBJECT_DELETE";
    public static final String CURRICULUM_GRADE_SUBJECT_ACTIVATE = "CURRICULUM_GRADE_SUBJECT_ACTIVATE";
    public static final String CURRICULUM_GRADE_SUBJECT_DEACTIVATE = "CURRICULUM_GRADE_SUBJECT_DEACTIVATE";

    // ---- TOPIC_PROPOSAL ----
    public static final String TOPIC_PROPOSAL_VIEW = "TOPIC_PROPOSAL_VIEW";
    public static final String TOPIC_PROPOSAL_CREATE = "TOPIC_PROPOSAL_CREATE";
    public static final String TOPIC_PROPOSAL_MODERATE = "TOPIC_PROPOSAL_MODERATE";

    // ---- DELEGATION_RULE ----
    public static final String DELEGATION_RULE_VIEW = "DELEGATION_RULE_VIEW";
    public static final String DELEGATION_RULE_CREATE = "DELEGATION_RULE_CREATE";
    public static final String DELEGATION_RULE_EDIT = "DELEGATION_RULE_EDIT";
    public static final String DELEGATION_RULE_DELETE = "DELEGATION_RULE_DELETE";

    // ---- WORKSPACE ----
    public static final String SYSTEM_WORKSPACE_ACCESS = "SYSTEM_WORKSPACE_ACCESS";
    public static final String ADMIN_WORKSPACE_ACCESS = "ADMIN_WORKSPACE_ACCESS";
    public static final String CONTENT_WORKSPACE_ACCESS = "CONTENT_WORKSPACE_ACCESS";
    public static final String TEACHER_WORKSPACE_ACCESS = "TEACHER_WORKSPACE_ACCESS";
    public static final String STUDENT_WORKSPACE_ACCESS = "STUDENT_WORKSPACE_ACCESS";
    public static final String PARENT_WORKSPACE_ACCESS = "PARENT_WORKSPACE_ACCESS";

    // ---- ACHIEVEMENT ----
    public static final String ACHIEVEMENT_VIEW = "ACHIEVEMENT_VIEW";
    public static final String ACHIEVEMENT_MANAGE = "ACHIEVEMENT_MANAGE";

    // ---- REWARD ----
    public static final String REWARD_VIEW = "REWARD_VIEW";
    public static final String REWARD_MANAGE = "REWARD_MANAGE";

    // ---- TITLE ----
    public static final String TITLE_VIEW = "TITLE_VIEW";
    public static final String TITLE_MANAGE = "TITLE_MANAGE";

    // ---- GAMIFICATION_RULE ----
    public static final String GAMIFICATION_RULE_VIEW = "GAMIFICATION_RULE_VIEW";
    public static final String GAMIFICATION_RULE_MANAGE = "GAMIFICATION_RULE_MANAGE";

    // ---- REPORT ----
    public static final String REPORT_VIEW = "REPORT_VIEW";
    public static final String REPORT_GENERATE = "REPORT_GENERATE";

    // =====================================================================
    // DEPRECATED PERMISSIONS
    // =====================================================================
    // These permissions are kept for backward compatibility but MUST NOT be
    // used in new code. See permission-catalog.yaml for replacement codes.

    // ---- USER ----
    @Deprecated(since = "5")
    public static final String USER_VERIFY_EMAIL = "USER_VERIFY_EMAIL";

    // ---- ROLE ----
    @Deprecated(since = "5")
    public static final String ROLE_PERMISSION_ASSIGN = "ROLE_PERMISSION_ASSIGN";

    // ---- SETTINGS ----
    @Deprecated(since = "3")
    public static final String SETTINGS_MANAGE = "SETTINGS_MANAGE";

    // ---- ACCESS_RECOVERY ----
    @Deprecated(since = "2")
    public static final String ACCESS_RECOVERY_MANAGE = "ACCESS_RECOVERY_MANAGE";

    // ---- SCHOOL ----
    @Deprecated(since = "5")
    public static final String SCHOOL_CREATE = "SCHOOL_CREATE";
    @Deprecated(since = "5")
    public static final String SCHOOL_EDIT = "SCHOOL_EDIT";
    @Deprecated(since = "5")
    public static final String SCHOOL_DELETE = "SCHOOL_DELETE";

    // ---- SCHOOL_CLASS ----
    @Deprecated(since = "5")
    public static final String SCHOOL_CLASS_CREATE = "SCHOOL_CLASS_CREATE";
    @Deprecated(since = "5")
    public static final String SCHOOL_CLASS_EDIT = "SCHOOL_CLASS_EDIT";
    @Deprecated(since = "5")
    public static final String SCHOOL_CLASS_DELETE = "SCHOOL_CLASS_DELETE";

    // ---- GRADE ----
    @Deprecated(since = "5")
    public static final String GRADE_VIEW = "GRADE_VIEW";
    @Deprecated(since = "5")
    public static final String GRADE_CREATE = "GRADE_CREATE";
    @Deprecated(since = "5")
    public static final String GRADE_EDIT = "GRADE_EDIT";
    @Deprecated(since = "5")
    public static final String GRADE_APPROVE = "GRADE_APPROVE";
    @Deprecated(since = "5")
    public static final String GRADE_REJECT = "GRADE_REJECT";

    // ---- GRADE_SUBJECT ----
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_VIEW = "GRADE_SUBJECT_VIEW";
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_CREATE = "GRADE_SUBJECT_CREATE";
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_EDIT = "GRADE_SUBJECT_EDIT";
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_DELETE = "GRADE_SUBJECT_DELETE";
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_PUBLISH = "GRADE_SUBJECT_PUBLISH";
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_ARCHIVE = "GRADE_SUBJECT_ARCHIVE";
    @Deprecated(since = "2")
    public static final String GRADE_SUBJECT_RESTORE = "GRADE_SUBJECT_RESTORE";
}
