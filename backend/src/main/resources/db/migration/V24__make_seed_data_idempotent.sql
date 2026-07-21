-- =============================================================================
-- V24: Make seed data idempotent
-- =============================================================================
-- Ensures all INSERT statements in V12 can be safely re-run.
-- Uses ON CONFLICT DO NOTHING for all seed data.
-- =============================================================================

-- =============================================================================
-- Roles (idempotent)
-- =============================================================================
INSERT INTO roles (code, priority, name_key, description_key) VALUES
    ('SYSTEM_ADMIN', 100, 'role.system_admin.name', 'role.system_admin.description'),
    ('ADMINISTRATOR', 80, 'role.administrator.name', 'role.administrator.description'),
    ('CONTENT_MANAGER', 60, 'role.content_manager.name', 'role.content_manager.description'),
    ('TEACHER', 40, 'role.teacher.name', 'role.teacher.description'),
    ('STUDENT', 20, 'role.student.name', 'role.student.description'),
    ('PARENT', 10, 'role.parent.name', 'role.parent.description')
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- Permissions (idempotent)
-- =============================================================================
INSERT INTO permissions (id, code, name, description, category, active, assignable, name_key, description_key) VALUES
    (1001, 'DASHBOARD_VIEW', 'View Dashboard', 'View dashboards and dashboard data', 'DASHBOARD', true, true, 'permission.dashboard_view.name', 'permission.dashboard_view.description'),
    (1002, 'DASHBOARD_CREATE', 'Create Dashboard', 'Create new dashboards', 'DASHBOARD', true, true, 'permission.dashboard_create.name', 'permission.dashboard_create.description'),
    (1003, 'DASHBOARD_EDIT', 'Edit Dashboard', 'Edit existing dashboards', 'DASHBOARD', true, true, 'permission.dashboard_edit.name', 'permission.dashboard_edit.description'),
    (1004, 'DASHBOARD_DELETE', 'Delete Dashboard', 'Delete dashboards', 'DASHBOARD', true, true, 'permission.dashboard_delete.name', 'permission.dashboard_delete.description'),
    (1005, 'DASHBOARD_SHARE', 'Share Dashboard', 'Share dashboards with other users', 'DASHBOARD', true, true, 'permission.dashboard_share.name', 'permission.dashboard_share.description'),
    (1010, 'USER_VIEW', 'View Users', 'View user list and details', 'USERS', true, true, 'permission.user_view.name', 'permission.user_view.description'),
    (1011, 'USER_CREATE', 'Create Users', 'Create new user accounts', 'USERS', true, true, 'permission.user_create.name', 'permission.user_create.description'),
    (1012, 'USER_EDIT', 'Edit Users', 'Modify existing user accounts', 'USERS', true, true, 'permission.user_edit.name', 'permission.user_edit.description'),
    (1013, 'USER_DELETE', 'Delete Users', 'Soft-delete user accounts', 'USERS', true, true, 'permission.user_delete.name', 'permission.user_delete.description'),
    (1014, 'USER_ACTIVATE', 'Activate Users', 'Unblock or restore user accounts', 'USERS', true, true, 'permission.user_activate.name', 'permission.user_activate.description'),
    (1015, 'USER_DEACTIVATE', 'Deactivate Users', 'Block or deactivate user accounts', 'USERS', true, true, 'permission.user_deactivate.name', 'permission.user_deactivate.description'),
    (1016, 'USER_RESET_PASSWORD', 'Reset User Password', 'Reset user password', 'USERS', true, true, 'permission.user_reset_password.name', 'permission.user_reset_password.description'),
    (1017, 'USER_FORCE_LOGOUT', 'Force User Logout', 'Force user logout', 'USERS', true, true, 'permission.user_force_logout.name', 'permission.user_force_logout.description'),
    (1018, 'USER_VERIFY_EMAIL', 'Verify User Email', 'Verify user email address', 'USERS', true, true, 'permission.user_verify_email.name', 'permission.user_verify_email.description'),
    (1021, 'ROLE_VIEW', 'View Roles', 'View roles and role assignments', 'SECURITY', true, true, 'permission.role_view.name', 'permission.role_view.description'),
    (1022, 'ROLE_ASSIGN', 'Assign Roles', 'Assign and revoke system roles to users', 'SECURITY', true, true, 'permission.role_assign.name', 'permission.role_assign.description'),
    (1023, 'ROLE_PERMISSION_ASSIGN', 'Assign Role Permissions', 'Add or remove permissions from roles', 'SECURITY', true, true, 'permission.role_permission_assign.name', 'permission.role_permission_assign.description'),
    (1031, 'PERMISSION_VIEW', 'View Permissions', 'View permission assignments', 'SECURITY', true, true, 'permission.permission_view.name', 'permission.permission_view.description'),
    (1032, 'PERMISSION_GRANT', 'Grant Permissions', 'Grant temporary permissions to users', 'SECURITY', true, true, 'permission.permission_grant.name', 'permission.permission_grant.description'),
    (1033, 'PERMISSION_REVOKE', 'Revoke Permissions', 'Revoke temporary permissions from users', 'SECURITY', true, true, 'permission.permission_revoke.name', 'permission.permission_revoke.description'),
    (1041, 'AUDIT_VIEW', 'View Audit Log', 'View audit event logs', 'AUDIT', true, true, 'permission.audit_view.name', 'permission.audit_view.description'),
    (1042, 'AUDIT_EXPORT', 'Export Audit Log', 'Export audit events for external systems', 'AUDIT', true, true, 'permission.audit_export.name', 'permission.audit_export.description'),
    (1051, 'SETTINGS_VIEW', 'View Settings', 'View system configuration settings', 'SETTINGS', true, true, 'permission.settings_view.name', 'permission.settings_view.description'),
    (1052, 'SETTINGS_EDIT', 'Edit Settings', 'Modify system configuration settings', 'SETTINGS', true, true, 'permission.settings_edit.name', 'permission.settings_edit.description'),
    (1053, 'SETTINGS_MANAGE', 'Manage Settings', 'Manage system settings (legacy)', 'SETTINGS', true, true, 'permission.settings_manage.name', 'permission.settings_manage.description'),
    (1061, 'SYSTEM_HEALTH_VIEW', 'View System Health', 'View platform health status and monitoring data', 'SECURITY', true, true, 'permission.system_health_view.name', 'permission.system_health_view.description'),
    (1062, 'SYSTEM_ADMIN_CREATE', 'Create System Admin', 'Create new SYSTEM_ADMIN accounts', 'SECURITY', true, true, 'permission.system_admin_create.name', 'permission.system_admin_create.description'),
    (1063, 'SYSTEM_ADMIN_INVITATION_RESEND', 'Resend System Admin Invitation', 'Resend system admin invitation', 'SECURITY', true, true, 'permission.system_admin_invitation_resend.name', 'permission.system_admin_invitation_resend.description'),
    (1071, 'ACCESS_RECOVERY_MANAGE', 'Manage Access Recovery', 'Bulk password reset and access recovery operations', 'SECURITY', false, true, 'permission.access_recovery_manage.name', 'permission.access_recovery_manage.description'),
    (1072, 'ACCESS_RECOVERY_VIEW', 'View Access Recovery', 'View access recovery operations', 'SECURITY', true, true, 'permission.access_recovery_view.name', 'permission.access_recovery_view.description'),
    (1073, 'ACCESS_RECOVERY_RESET_PASSWORD', 'Reset Access Recovery', 'Bulk password reset and access recovery operations', 'SECURITY', true, true, 'permission.access_recovery_reset_password.name', 'permission.access_recovery_reset_password.description'),
    (1081, 'ORGANIZATION_VIEW', 'View Organizations', 'View organization information', 'ORGANIZATION', true, true, 'permission.organization_view.name', 'permission.organization_view.description'),
    (1082, 'ORGANIZATION_CREATE', 'Create Organization', 'Create new organizations', 'ORGANIZATION', true, true, 'permission.organization_create.name', 'permission.organization_create.description'),
    (1083, 'ORGANIZATION_EDIT', 'Edit Organization', 'Modify organization settings', 'ORGANIZATION', true, true, 'permission.organization_edit.name', 'permission.organization_edit.description'),
    (1084, 'ORGANIZATION_DELETE', 'Delete Organization', 'Delete organizations', 'ORGANIZATION', true, true, 'permission.organization_delete.name', 'permission.organization_delete.description'),
    (1085, 'MEMBERSHIP_VIEW', 'View Memberships', 'View organization memberships', 'ORGANIZATION', true, true, 'permission.membership_view.name', 'permission.membership_view.description'),
    (1086, 'MEMBERSHIP_CREATE', 'Create Membership', 'Add members to organizations', 'ORGANIZATION', true, true, 'permission.membership_create.name', 'permission.membership_create.description'),
    (1087, 'MEMBERSHIP_EDIT', 'Edit Membership', 'Modify organization membership roles', 'ORGANIZATION', true, true, 'permission.membership_edit.name', 'permission.membership_edit.description'),
    (1088, 'MEMBERSHIP_DELETE', 'Delete Membership', 'Remove members from organizations', 'ORGANIZATION', true, true, 'permission.membership_delete.name', 'permission.membership_delete.description'),
    (1091, 'INVITATION_VIEW', 'View Invitations', 'View invitations', 'ORGANIZATION', true, true, 'permission.invitation_view.name', 'permission.invitation_view.description'),
    (1092, 'INVITATION_CREATE', 'Create Invitation', 'Send invitations to new users', 'ORGANIZATION', true, true, 'permission.invitation_create.name', 'permission.invitation_create.description'),
    (1093, 'INVITATION_REVOKE', 'Revoke Invitation', 'Revoke pending invitations', 'ORGANIZATION', true, true, 'permission.invitation_revoke.name', 'permission.invitation_revoke.description'),
    (1101, 'TEACHER_PROFILE_VIEW', 'View Teacher Profiles', 'View teacher profile information', 'USERS', true, true, 'permission.teacher_profile_view.name', 'permission.teacher_profile_view.description'),
    (1102, 'TEACHER_PROFILE_EDIT', 'Edit Teacher Profiles', 'Edit teacher profile information', 'USERS', true, true, 'permission.teacher_profile_edit.name', 'permission.teacher_profile_edit.description'),
    (1103, 'STUDENT_PROFILE_VIEW', 'View Student Profiles', 'View student profile information', 'USERS', true, true, 'permission.student_profile_view.name', 'permission.student_profile_view.description'),
    (1104, 'STUDENT_PROFILE_EDIT', 'Edit Student Profiles', 'Edit student profile information', 'USERS', true, true, 'permission.student_profile_edit.name', 'permission.student_profile_edit.description'),
    (1105, 'PARENT_PROFILE_VIEW', 'View Parent Profiles', 'View parent profile information', 'USERS', true, true, 'permission.parent_profile_view.name', 'permission.parent_profile_view.description'),
    (1106, 'PARENT_PROFILE_EDIT', 'Edit Parent Profiles', 'Edit parent profile information', 'USERS', true, true, 'permission.parent_profile_edit.name', 'permission.parent_profile_edit.description'),
    (1111, 'ONBOARDING_VIEW', 'View Onboarding', 'View onboarding process and progress', 'SETTINGS', true, true, 'permission.onboarding_view.name', 'permission.onboarding_view.description'),
    (1112, 'ONBOARDING_ANSWER', 'Answer Onboarding', 'Submit answers to onboarding questions', 'SETTINGS', true, true, 'permission.onboarding_answer.name', 'permission.onboarding_answer.description'),
    (1121, 'SUBJECT_MANAGE', 'Manage Subjects', 'Create, update, and delete school subjects', 'CURRICULUM', true, true, 'permission.subject_manage.name', 'permission.subject_manage.description'),
    (1122, 'SUBJECT_TYPE_MANAGE', 'Manage Subject Types', 'Create, update, and delete subject types', 'CURRICULUM', true, true, 'permission.subject_type_manage.name', 'permission.subject_type_manage.description'),
    (1123, 'TAG_MANAGE', 'Manage Tags', 'Create, update, and delete tags', 'CURRICULUM', true, true, 'permission.tag_manage.name', 'permission.tag_manage.description'),
    (1124, 'GRADE_SCALE_MANAGE', 'Manage Grade Scales', 'Create, update, and delete grading scales', 'CURRICULUM', true, true, 'permission.grade_scale_manage.name', 'permission.grade_scale_manage.description'),
    (1125, 'GRADE_VALUE_MANAGE', 'Manage Grade Values', 'Create, update, and delete grade values within scales', 'CURRICULUM', true, true, 'permission.grade_value_manage.name', 'permission.grade_value_manage.description'),
    (1126, 'GRADE_RULE_MANAGE', 'Manage Grade Rules', 'Create, update, and delete grading rules', 'CURRICULUM', true, true, 'permission.grade_rule_manage.name', 'permission.grade_rule_manage.description'),
    (1127, 'GRADE_LEVEL_MANAGE', 'Manage Grade Levels', 'Create, update, and delete school grade levels', 'CURRICULUM', true, true, 'permission.grade_level_manage.name', 'permission.grade_level_manage.description'),
    (1131, 'CLASS_TEMPLATE_MANAGE', 'Manage Class Templates', 'Create, update, and delete class templates', 'CURRICULUM', true, true, 'permission.class_template_manage.name', 'permission.class_template_manage.description'),
    (1132, 'CLASS_LETTER_MANAGE', 'Manage Class Letters', 'Create, update, and delete class letter designations', 'CURRICULUM', true, true, 'permission.class_letter_manage.name', 'permission.class_letter_manage.description'),
    (1133, 'SCHOOL_CLASS_VIEW', 'View School Classes', 'View school class instances', 'CURRICULUM', true, true, 'permission.school_class_view.name', 'permission.school_class_view.description'),
    (1134, 'SCHOOL_CLASS_CREATE', 'Create School Class', 'Create new school class instances', 'CURRICULUM', true, true, 'permission.school_class_create.name', 'permission.school_class_create.description'),
    (1135, 'SCHOOL_CLASS_EDIT', 'Edit School Class', 'Modify school class instances', 'CURRICULUM', true, true, 'permission.school_class_edit.name', 'permission.school_class_edit.description'),
    (1136, 'SCHOOL_CLASS_DELETE', 'Delete School Class', 'Delete school class instances', 'CURRICULUM', true, true, 'permission.school_class_delete.name', 'permission.school_class_delete.description'),
    (1141, 'COURSE_VIEW', 'View Courses', 'View courses', 'ASSESSMENT', true, true, 'permission.course_view.name', 'permission.course_view.description'),
    (1142, 'COURSE_CREATE', 'Create Course', 'Create new courses', 'ASSESSMENT', true, true, 'permission.course_create.name', 'permission.course_create.description'),
    (1143, 'COURSE_EDIT', 'Edit Course', 'Modify existing courses', 'ASSESSMENT', true, true, 'permission.course_edit.name', 'permission.course_edit.description'),
    (1144, 'COURSE_DELETE', 'Delete Course', 'Delete courses', 'ASSESSMENT', true, true, 'permission.course_delete.name', 'permission.course_delete.description'),
    (1151, 'GRADE_VIEW', 'View Grades', 'View student grades (scope determined by role)', 'ASSESSMENT', true, true, 'permission.grade_view.name', 'permission.grade_view.description'),
    (1152, 'GRADE_CREATE', 'Create Grade', 'Create grade entries for students', 'ASSESSMENT', true, true, 'permission.grade_create.name', 'permission.grade_create.description'),
    (1153, 'GRADE_EDIT', 'Edit Grade', 'Modify existing grade entries', 'ASSESSMENT', true, true, 'permission.grade_edit.name', 'permission.grade_edit.description'),
    (1154, 'GRADE_APPROVE', 'Approve Grade', 'Approve pending grade entries', 'ASSESSMENT', true, true, 'permission.grade_approve.name', 'permission.grade_approve.description'),
    (1155, 'GRADE_REJECT', 'Reject Grade', 'Reject pending grade entries', 'ASSESSMENT', true, true, 'permission.grade_reject.name', 'permission.grade_reject.description'),
    (1201, 'TOPIC_VIEW', 'View Topics', 'View educational topics', 'CURRICULUM', true, true, 'permission.topic_view.name', 'permission.topic_view.description'),
    (1202, 'TOPIC_CREATE', 'Create Topic', 'Create educational topics', 'CURRICULUM', true, true, 'permission.topic_create.name', 'permission.topic_create.description'),
    (1203, 'TOPIC_EDIT', 'Edit Topic', 'Edit educational topics', 'CURRICULUM', true, true, 'permission.topic_edit.name', 'permission.topic_edit.description'),
    (1204, 'TOPIC_DELETE', 'Delete Topic', 'Delete educational topics', 'CURRICULUM', true, true, 'permission.topic_delete.name', 'permission.topic_delete.description'),
    (1205, 'TOPIC_PUBLISH', 'Publish Topic', 'Publish topics', 'CURRICULUM', true, true, 'permission.topic_publish.name', 'permission.topic_publish.description'),
    (1206, 'TOPIC_ARCHIVE', 'Archive Topic', 'Archive topics', 'CURRICULUM', true, true, 'permission.topic_archive.name', 'permission.topic_archive.description'),
    (1207, 'TOPIC_RESTORE', 'Restore Topic', 'Restore archived topics', 'CURRICULUM', true, true, 'permission.topic_restore.name', 'permission.topic_restore.description'),
    (1211, 'CHAPTER_VIEW', 'View Chapters', 'View chapters', 'CURRICULUM', true, true, 'permission.chapter_view.name', 'permission.chapter_view.description'),
    (1212, 'CHAPTER_CREATE', 'Create Chapter', 'Create chapters', 'CURRICULUM', true, true, 'permission.chapter_create.name', 'permission.chapter_create.description'),
    (1213, 'CHAPTER_EDIT', 'Edit Chapter', 'Edit chapters', 'CURRICULUM', true, true, 'permission.chapter_edit.name', 'permission.chapter_edit.description'),
    (1214, 'CHAPTER_DELETE', 'Delete Chapter', 'Delete chapters', 'CURRICULUM', true, true, 'permission.chapter_delete.name', 'permission.chapter_delete.description'),
    (1215, 'CHAPTER_PUBLISH', 'Publish Chapter', 'Publish chapters', 'CURRICULUM', true, true, 'permission.chapter_publish.name', 'permission.chapter_publish.description'),
    (1216, 'CHAPTER_ARCHIVE', 'Archive Chapter', 'Archive chapters', 'CURRICULUM', true, true, 'permission.chapter_archive.name', 'permission.chapter_archive.description'),
    (1217, 'CHAPTER_RESTORE', 'Restore Chapter', 'Restore archived chapters', 'CURRICULUM', true, true, 'permission.chapter_restore.name', 'permission.chapter_restore.description'),
    (1221, 'LESSON_VIEW', 'View Lessons', 'View lessons', 'CURRICULUM', true, true, 'permission.lesson_view.name', 'permission.lesson_view.description'),
    (1222, 'LESSON_CREATE', 'Create Lesson', 'Create lessons', 'CURRICULUM', true, true, 'permission.lesson_create.name', 'permission.lesson_create.description'),
    (1223, 'LESSON_EDIT', 'Edit Lesson', 'Edit lessons', 'CURRICULUM', true, true, 'permission.lesson_edit.name', 'permission.lesson_edit.description'),
    (1224, 'LESSON_DELETE', 'Delete Lesson', 'Delete lessons', 'CURRICULUM', true, true, 'permission.lesson_delete.name', 'permission.lesson_delete.description'),
    (1225, 'LESSON_PUBLISH', 'Publish Lesson', 'Publish lessons', 'CURRICULUM', true, true, 'permission.lesson_publish.name', 'permission.lesson_publish.description'),
    (1226, 'LESSON_ARCHIVE', 'Archive Lesson', 'Archive lessons', 'CURRICULUM', true, true, 'permission.lesson_archive.name', 'permission.lesson_archive.description'),
    (1227, 'LESSON_RESTORE', 'Restore Lesson', 'Restore archived lessons', 'CURRICULUM', true, true, 'permission.lesson_restore.name', 'permission.lesson_restore.description'),
    (1231, 'ACTIVITY_VIEW', 'View Activities', 'View activities', 'CURRICULUM', true, true, 'permission.activity_view.name', 'permission.activity_view.description'),
    (1232, 'ACTIVITY_CREATE', 'Create Activity', 'Create activities', 'CURRICULUM', true, true, 'permission.activity_create.name', 'permission.activity_create.description'),
    (1233, 'ACTIVITY_EDIT', 'Edit Activity', 'Edit activities', 'CURRICULUM', true, true, 'permission.activity_edit.name', 'permission.activity_edit.description'),
    (1234, 'ACTIVITY_DELETE', 'Delete Activity', 'Delete activities', 'CURRICULUM', true, true, 'permission.activity_delete.name', 'permission.activity_delete.description'),
    (1235, 'ACTIVITY_PUBLISH', 'Publish Activity', 'Publish activities', 'CURRICULUM', true, true, 'permission.activity_publish.name', 'permission.activity_publish.description'),
    (1236, 'ACTIVITY_ARCHIVE', 'Archive Activity', 'Archive activities', 'CURRICULUM', true, true, 'permission.activity_archive.name', 'permission.activity_archive.description'),
    (1237, 'ACTIVITY_RESTORE', 'Restore Activity', 'Restore archived activities', 'CURRICULUM', true, true, 'permission.activity_restore.name', 'permission.activity_restore.description'),
    (1241, 'QUIZ_VIEW', 'View Quizzes', 'View quizzes', 'ASSESSMENT', true, true, 'permission.quiz_view.name', 'permission.quiz_view.description'),
    (1242, 'QUIZ_CREATE', 'Create Quiz', 'Create quizzes', 'ASSESSMENT', true, true, 'permission.quiz_create.name', 'permission.quiz_create.description'),
    (1243, 'QUIZ_EDIT', 'Edit Quiz', 'Edit quizzes', 'ASSESSMENT', true, true, 'permission.quiz_edit.name', 'permission.quiz_edit.description'),
    (1244, 'QUIZ_DELETE', 'Delete Quiz', 'Delete quizzes', 'ASSESSMENT', true, true, 'permission.quiz_delete.name', 'permission.quiz_delete.description'),
    (1245, 'QUIZ_PUBLISH', 'Publish Quiz', 'Publish quizzes', 'ASSESSMENT', true, true, 'permission.quiz_publish.name', 'permission.quiz_publish.description'),
    (1246, 'QUIZ_ARCHIVE', 'Archive Quiz', 'Archive quizzes', 'ASSESSMENT', true, true, 'permission.quiz_archive.name', 'permission.quiz_archive.description'),
    (1247, 'QUIZ_REVIEW', 'Review Quiz', 'Submit quizzes for review', 'ASSESSMENT', true, true, 'permission.quiz_review.name', 'permission.quiz_review.description'),
    (1248, 'QUIZ_ASSIGN', 'Assign Quiz', 'Assign quizzes', 'ASSESSMENT', true, true, 'permission.quiz_assign.name', 'permission.quiz_assign.description'),
    (1249, 'QUIZ_ATTEMPT', 'Attempt Quiz', 'Attempt quizzes', 'ASSESSMENT', true, true, 'permission.quiz_attempt.name', 'permission.quiz_attempt.description'),
    (1251, 'QUESTION_VIEW', 'View Questions', 'View questions', 'ASSESSMENT', true, true, 'permission.question_view.name', 'permission.question_view.description'),
    (1252, 'QUESTION_CREATE', 'Create Question', 'Create questions', 'ASSESSMENT', true, true, 'permission.question_create.name', 'permission.question_create.description'),
    (1253, 'QUESTION_EDIT', 'Edit Question', 'Edit questions', 'ASSESSMENT', true, true, 'permission.question_edit.name', 'permission.question_edit.description'),
    (1254, 'QUESTION_DELETE', 'Delete Question', 'Delete questions', 'ASSESSMENT', true, true, 'permission.question_delete.name', 'permission.question_delete.description'),
    (1255, 'QUESTION_PUBLISH', 'Publish Question', 'Publish questions', 'ASSESSMENT', true, true, 'permission.question_publish.name', 'permission.question_publish.description'),
    (1256, 'QUESTION_ARCHIVE', 'Archive Question', 'Archive questions', 'ASSESSMENT', true, true, 'permission.question_archive.name', 'permission.question_archive.description'),
    (1257, 'QUESTION_REVIEW', 'Review Question', 'Submit questions for review', 'ASSESSMENT', true, true, 'permission.question_review.name', 'permission.question_review.description'),
    (1258, 'QUESTION_ANSWER', 'Answer Question', 'Answer questions', 'ASSESSMENT', true, true, 'permission.question_answer.name', 'permission.question_answer.description'),
    (1261, 'PROGRAM_VIEW', 'View Programs', 'View programs', 'CURRICULUM', true, true, 'permission.program_view.name', 'permission.program_view.description'),
    (1262, 'PROGRAM_CREATE', 'Create Program', 'Create programs', 'CURRICULUM', true, true, 'permission.program_create.name', 'permission.program_create.description'),
    (1263, 'PROGRAM_EDIT', 'Edit Program', 'Edit programs', 'CURRICULUM', true, true, 'permission.program_edit.name', 'permission.program_edit.description'),
    (1264, 'PROGRAM_DELETE', 'Delete Program', 'Delete programs', 'CURRICULUM', true, true, 'permission.program_delete.name', 'permission.program_delete.description'),
    (1265, 'PROGRAM_ACTIVATE', 'Activate Program', 'Activate programs', 'CURRICULUM', true, true, 'permission.program_activate.name', 'permission.program_activate.description'),
    (1266, 'PROGRAM_DEACTIVATE', 'Deactivate Program', 'Deactivate programs', 'CURRICULUM', true, true, 'permission.program_deactivate.name', 'permission.program_deactivate.description'),
    (1271, 'CURRICULUM_VIEW', 'View Curriculum', 'View curriculum structure', 'CURRICULUM', true, true, 'permission.curriculum_view.name', 'permission.curriculum_view.description'),
    (1272, 'CURRICULUM_CREATE', 'Create Curriculum', 'Create curriculum entries', 'CURRICULUM', true, true, 'permission.curriculum_create.name', 'permission.curriculum_create.description'),
    (1273, 'CURRICULUM_EDIT', 'Edit Curriculum', 'Edit curriculum entries', 'CURRICULUM', true, true, 'permission.curriculum_edit.name', 'permission.curriculum_edit.description'),
    (1274, 'CURRICULUM_PUBLISH', 'Publish Curriculum', 'Publish curriculum entries', 'CURRICULUM', true, true, 'permission.curriculum_publish.name', 'permission.curriculum_publish.description'),
    (1275, 'CURRICULUM_ARCHIVE', 'Archive Curriculum', 'Archive curriculum entries', 'CURRICULUM', true, true, 'permission.curriculum_archive.name', 'permission.curriculum_archive.description'),
    (1276, 'CURRICULUM_RESTORE', 'Restore Curriculum', 'Restore archived curriculum entries', 'CURRICULUM', true, true, 'permission.curriculum_restore.name', 'permission.curriculum_restore.description'),
    (1281, 'GRADE_SUBJECT_VIEW', 'View Grade Subjects', 'View subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_view.name', 'permission.grade_subject_view.description'),
    (1282, 'GRADE_SUBJECT_CREATE', 'Create Grade Subject', 'Create new subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_create.name', 'permission.grade_subject_create.description'),
    (1283, 'GRADE_SUBJECT_EDIT', 'Edit Grade Subject', 'Modify existing subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_edit.name', 'permission.grade_subject_edit.description'),
    (1284, 'GRADE_SUBJECT_DELETE', 'Delete Grade Subject', 'Delete subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_delete.name', 'permission.grade_subject_delete.description'),
    (1285, 'GRADE_SUBJECT_PUBLISH', 'Publish Grade Subject', 'Publish subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_publish.name', 'permission.grade_subject_publish.description'),
    (1286, 'GRADE_SUBJECT_ARCHIVE', 'Archive Grade Subject', 'Archive subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_archive.name', 'permission.grade_subject_archive.description'),
    (1287, 'GRADE_SUBJECT_RESTORE', 'Restore Grade Subject', 'Restore archived subject-grade combinations', 'CURRICULUM', true, true, 'permission.grade_subject_restore.name', 'permission.grade_subject_restore.description'),
    (1291, 'PROGRAM_CURRICULUM_VIEW', 'View Program Curricula', 'View curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_view.name', 'permission.program_curriculum_view.description'),
    (1292, 'PROGRAM_CURRICULUM_CREATE', 'Create Program Curriculum', 'Create curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_create.name', 'permission.program_curriculum_create.description'),
    (1293, 'PROGRAM_CURRICULUM_EDIT', 'Edit Program Curriculum', 'Edit curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_edit.name', 'permission.program_curriculum_edit.description'),
    (1294, 'PROGRAM_CURRICULUM_DELETE', 'Delete Program Curriculum', 'Delete curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_delete.name', 'permission.program_curriculum_delete.description'),
    (1295, 'PROGRAM_CURRICULUM_ACTIVATE', 'Activate Program Curriculum', 'Activate curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_activate.name', 'permission.program_curriculum_activate.description'),
    (1296, 'PROGRAM_CURRICULUM_DEACTIVATE', 'Deactivate Program Curriculum', 'Deactivate curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_deactivate.name', 'permission.program_curriculum_deactivate.description'),
    (1297, 'PROGRAM_CURRICULUM_ARCHIVE', 'Archive Program Curriculum', 'Archive curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_archive.name', 'permission.program_curriculum_archive.description'),
    (1298, 'PROGRAM_CURRICULUM_RESTORE', 'Restore Program Curriculum', 'Restore archived curriculum versions', 'CURRICULUM', true, true, 'permission.program_curriculum_restore.name', 'permission.program_curriculum_restore.description'),
    (1301, 'CURRICULUM_GRADE_SUBJECT_VIEW', 'View Curriculum Grade Subjects', 'View subjects within curriculum grades', 'CURRICULUM', true, true, 'permission.curriculum_grade_subject_view.name', 'permission.curriculum_grade_subject_view.description'),
    (1302, 'CURRICULUM_GRADE_SUBJECT_CREATE', 'Create Curriculum Grade Subject', 'Add subjects to curriculum grades', 'CURRICULUM', true, true, 'permission.curriculum_grade_subject_create.name', 'permission.curriculum_grade_subject_create.description'),
    (1303, 'CURRICULUM_GRADE_SUBJECT_EDIT', 'Edit Curriculum Grade Subject', 'Edit subjects within curriculum grades', 'CURRICULUM', true, true, 'permission.curriculum_grade_subject_edit.name', 'permission.curriculum_grade_subject_edit.description'),
    (1304, 'CURRICULUM_GRADE_SUBJECT_DELETE', 'Delete Curriculum Grade Subject', 'Remove subjects from curriculum grades', 'CURRICULUM', true, true, 'permission.curriculum_grade_subject_delete.name', 'permission.curriculum_grade_subject_delete.description'),
    (1305, 'CURRICULUM_GRADE_SUBJECT_ACTIVATE', 'Activate Curriculum Grade Subject', 'Activate subjects within curriculum grades', 'CURRICULUM', true, true, 'permission.curriculum_grade_subject_activate.name', 'permission.curriculum_grade_subject_activate.description'),
    (1306, 'CURRICULUM_GRADE_SUBJECT_DEACTIVATE', 'Deactivate Curriculum Grade Subject', 'Deactivate subjects within curriculum grades', 'CURRICULUM', true, true, 'permission.curriculum_grade_subject_deactivate.name', 'permission.curriculum_grade_subject_deactivate.description'),
    (1311, 'TOPIC_PROPOSAL_VIEW', 'View Topic Proposals', 'View topic proposals', 'CURRICULUM', true, true, 'permission.topic_proposal_view.name', 'permission.topic_proposal_view.description'),
    (1312, 'TOPIC_PROPOSAL_CREATE', 'Create Topic Proposal', 'Create topic proposals', 'CURRICULUM', true, true, 'permission.topic_proposal_create.name', 'permission.topic_proposal_create.description'),
    (1313, 'TOPIC_PROPOSAL_MODERATE', 'Moderate Topic Proposals', 'Moderate topic proposals', 'CURRICULUM', true, true, 'permission.topic_proposal_moderate.name', 'permission.topic_proposal_moderate.description'),
    (1321, 'DELEGATION_RULE_VIEW', 'View Delegation Rules', 'View permission delegation rules', 'SECURITY', true, true, 'permission.delegation_rule_view.name', 'permission.delegation_rule_view.description'),
    (1322, 'DELEGATION_RULE_CREATE', 'Create Delegation Rule', 'Create permission delegation rules', 'SECURITY', true, true, 'permission.delegation_rule_create.name', 'permission.delegation_rule_create.description'),
    (1323, 'DELEGATION_RULE_EDIT', 'Edit Delegation Rule', 'Modify permission delegation rules', 'SECURITY', true, true, 'permission.delegation_rule_edit.name', 'permission.delegation_rule_edit.description'),
    (1324, 'DELEGATION_RULE_DELETE', 'Delete Delegation Rule', 'Delete permission delegation rules', 'SECURITY', true, true, 'permission.delegation_rule_delete.name', 'permission.delegation_rule_delete.description'),
    (1351, 'SYSTEM_WORKSPACE', 'System Workspace', 'Access to the system administration workspace', 'WORKSPACE', true, false, 'permission.system_workspace.name', 'permission.system_workspace.description'),
    (1352, 'ADMIN_WORKSPACE', 'Admin Workspace', 'Access to the administrative workspace', 'WORKSPACE', true, false, 'permission.admin_workspace.name', 'permission.admin_workspace.description'),
    (1353, 'CONTENT_WORKSPACE', 'Content Workspace', 'Access to the content management workspace', 'WORKSPACE', true, false, 'permission.content_workspace.name', 'permission.content_workspace.description'),
    (1354, 'TEACHER_WORKSPACE', 'Teacher Workspace', 'Access to the teacher workspace', 'WORKSPACE', true, false, 'permission.teacher_workspace.name', 'permission.teacher_workspace.description'),
    (1355, 'STUDENT_WORKSPACE', 'Student Workspace', 'Access to the student workspace', 'WORKSPACE', true, false, 'permission.student_workspace.name', 'permission.student_workspace.description'),
    (1356, 'PARENT_WORKSPACE', 'Parent Workspace', 'Access to the parent workspace', 'WORKSPACE', true, false, 'permission.parent_workspace.name', 'permission.parent_workspace.description'),
    (1401, 'ACHIEVEMENT_MANAGE', 'Manage Achievements', 'Create, update, and delete achievements', 'GAMIFICATION', true, true, 'permission.achievement_manage.name', 'permission.achievement_manage.description'),
    (1402, 'REWARD_MANAGE', 'Manage Rewards', 'Create, update, and delete rewards', 'GAMIFICATION', true, true, 'permission.reward_manage.name', 'permission.reward_manage.description'),
    (1403, 'TITLE_MANAGE', 'Manage Titles', 'Create, update, and delete titles', 'GAMIFICATION', true, true, 'permission.title_manage.name', 'permission.title_manage.description'),
    (1404, 'GAMIFICATION_RULE_MANAGE', 'Manage Gamification Rules', 'Create, update, and delete gamification rules', 'GAMIFICATION', true, true, 'permission.gamification_rule_manage.name', 'permission.gamification_rule_manage.description'),
    (1451, 'REPORT_VIEW', 'View Reports', 'View system reports', 'SETTINGS', true, true, 'permission.report_view.name', 'permission.report_view.description'),
    (1452, 'REPORT_GENERATE', 'Generate Reports', 'Generate system reports', 'SETTINGS', true, true, 'permission.report_generate.name', 'permission.report_generate.description')
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- Role-Permission assignments (idempotent)
-- =============================================================================
WITH system_admin_role AS (
    SELECT id FROM roles WHERE code = 'SYSTEM_ADMIN'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT sar.id, p.id
FROM permissions p
CROSS JOIN system_admin_role sar
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = sar.id
      AND rp.permission_id = p.id
);

-- =============================================================================
-- Grade levels (idempotent)
-- =============================================================================
INSERT INTO grade_level (code, name, level, name_key) VALUES
    ('GRADE_1', '1', 1, 'grade.level.grade_1.name'),
    ('GRADE_2', '2', 2, 'grade.level.grade_2.name'),
    ('GRADE_3', '3', 3, 'grade.level.grade_3.name'),
    ('GRADE_4', '4', 4, 'grade.level.grade_4.name'),
    ('GRADE_5', '5', 5, 'grade.level.grade_5.name'),
    ('GRADE_6', '6', 6, 'grade.level.grade_6.name'),
    ('GRADE_7', '7', 7, 'grade.level.grade_7.name'),
    ('GRADE_8', '8', 8, 'grade.level.grade_8.name'),
    ('GRADE_9', '9', 9, 'grade.level.grade_9.name'),
    ('GRADE_10', '10', 10, 'grade.level.grade_10.name'),
    ('GRADE_11', '11', 11, 'grade.level.grade_11.name')
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- Class letters (idempotent)
-- =============================================================================
INSERT INTO class_letter (code, name, sort_order, name_key) VALUES
    ('A', 'A', 1, 'class.letter.a.name'),
    ('B', 'Б', 2, 'class.letter.b.name'),
    ('V', 'В', 3, 'class.letter.v.name'),
    ('G', 'Г', 4, 'class.letter.g.name'),
    ('D', 'Д', 5, 'class.letter.d.name'),
    ('E', 'Е', 6, 'class.letter.e.name'),
    ('ZH', 'Ж', 7, 'class.letter.zh.name'),
    ('Z', 'З', 8, 'class.letter.z.name'),
    ('I', 'И', 9, 'class.letter.i.name'),
    ('K', 'К', 10, 'class.letter.k.name'),
    ('L', 'Л', 11, 'class.letter.l.name'),
    ('M', 'М', 12, 'class.letter.m.name'),
    ('N', 'Н', 13, 'class.letter.n.name')
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- Reset sequences (safe for empty tables via COALESCE)
-- =============================================================================
SELECT setval('permissions_id_seq', COALESCE((SELECT MAX(id) FROM permissions), 1));
SELECT setval('roles_id_seq', COALESCE((SELECT MAX(id) FROM roles), 1));
