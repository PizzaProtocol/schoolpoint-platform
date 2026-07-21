-- =============================================================================
-- Seed roles
-- =============================================================================
INSERT INTO roles (code, priority) VALUES
    ('SYSTEM_ADMIN', 100),
    ('ADMINISTRATOR', 80),
    ('CONTENT_MANAGER', 60),
    ('TEACHER', 40),
    ('STUDENT', 20),
    ('PARENT', 10);

-- =============================================================================
-- Seed permissions (from permission-catalog.yaml + legacy SETTINGS_MANAGE)
-- =============================================================================
INSERT INTO permissions (id, code, name, description, category, active) VALUES
    (1001, 'DASHBOARD_VIEW', 'View Dashboard', 'View dashboards and dashboard data', 'DASHBOARD', true),
    (1002, 'DASHBOARD_CREATE', 'Create Dashboard', 'Create new dashboards', 'DASHBOARD', true),
    (1003, 'DASHBOARD_EDIT', 'Edit Dashboard', 'Edit existing dashboards', 'DASHBOARD', true),
    (1004, 'DASHBOARD_DELETE', 'Delete Dashboard', 'Delete dashboards', 'DASHBOARD', true),
    (1005, 'DASHBOARD_SHARE', 'Share Dashboard', 'Share dashboards with other users', 'DASHBOARD', true),
    (1010, 'USER_VIEW', 'View Users', 'View user list and details', 'USERS', true),
    (1011, 'USER_CREATE', 'Create Users', 'Create new user accounts', 'USERS', true),
    (1012, 'USER_EDIT', 'Edit Users', 'Modify existing user accounts', 'USERS', true),
    (1013, 'USER_DELETE', 'Delete Users', 'Soft-delete user accounts', 'USERS', true),
    (1014, 'USER_ACTIVATE', 'Activate Users', 'Unblock or restore user accounts', 'USERS', true),
    (1015, 'USER_DEACTIVATE', 'Deactivate Users', 'Block or deactivate user accounts', 'USERS', true),
    (1016, 'USER_RESET_PASSWORD', 'Reset User Password', 'Reset user password', 'USERS', true),
    (1017, 'USER_FORCE_LOGOUT', 'Force User Logout', 'Force user logout', 'USERS', true),
    (1018, 'USER_VERIFY_EMAIL', 'Verify User Email', 'Verify user email address', 'USERS', true),
    (1021, 'ROLE_VIEW', 'View Roles', 'View roles and role assignments', 'SECURITY', true),
    (1022, 'ROLE_ASSIGN', 'Assign Roles', 'Assign and revoke system roles to users', 'SECURITY', true),
    (1023, 'ROLE_PERMISSION_ASSIGN', 'Assign Role Permissions', 'Add or remove permissions from roles', 'SECURITY', true),
    (1031, 'PERMISSION_VIEW', 'View Permissions', 'View permission assignments', 'SECURITY', true),
    (1032, 'PERMISSION_GRANT', 'Grant Permissions', 'Grant temporary permissions to users', 'SECURITY', true),
    (1033, 'PERMISSION_REVOKE', 'Revoke Permissions', 'Revoke temporary permissions from users', 'SECURITY', true),
    (1041, 'AUDIT_VIEW', 'View Audit Log', 'View audit event logs', 'AUDIT', true),
    (1042, 'AUDIT_EXPORT', 'Export Audit Log', 'Export audit events for external systems', 'AUDIT', true),
    (1051, 'SETTINGS_VIEW', 'View Settings', 'View system configuration settings', 'SETTINGS', true),
    (1052, 'SETTINGS_EDIT', 'Edit Settings', 'Modify system configuration settings', 'SETTINGS', true),
    (1053, 'SETTINGS_MANAGE', 'Manage Settings', 'Manage system settings (legacy)', 'SETTINGS', true),
    (1061, 'SYSTEM_HEALTH_VIEW', 'View System Health', 'View platform health status and monitoring data', 'SECURITY', true),
    (1062, 'SYSTEM_ADMIN_CREATE', 'Create System Admin', 'Create new SYSTEM_ADMIN accounts', 'SECURITY', true),
    (1063, 'SYSTEM_ADMIN_INVITATION_RESEND', 'Resend System Admin Invitation', 'Resend system admin invitation', 'SECURITY', true),
    (1071, 'ACCESS_RECOVERY_MANAGE', 'Manage Access Recovery', 'Bulk password reset and access recovery operations', 'SECURITY', false),
    (1072, 'ACCESS_RECOVERY_VIEW', 'View Access Recovery', 'View access recovery operations', 'SECURITY', true),
    (1073, 'ACCESS_RECOVERY_RESET_PASSWORD', 'Reset Access Recovery', 'Bulk password reset and access recovery operations', 'SECURITY', true),
    (1081, 'ORGANIZATION_VIEW', 'View Organizations', 'View organization information', 'ORGANIZATION', true),
    (1082, 'ORGANIZATION_CREATE', 'Create Organization', 'Create new organizations', 'ORGANIZATION', true),
    (1083, 'ORGANIZATION_EDIT', 'Edit Organization', 'Modify organization settings', 'ORGANIZATION', true),
    (1084, 'ORGANIZATION_DELETE', 'Delete Organization', 'Delete organizations', 'ORGANIZATION', true),
    (1085, 'MEMBERSHIP_VIEW', 'View Memberships', 'View organization memberships', 'ORGANIZATION', true),
    (1086, 'MEMBERSHIP_CREATE', 'Create Membership', 'Add members to organizations', 'ORGANIZATION', true),
    (1087, 'MEMBERSHIP_EDIT', 'Edit Membership', 'Modify organization membership roles', 'ORGANIZATION', true),
    (1088, 'MEMBERSHIP_DELETE', 'Delete Membership', 'Remove members from organizations', 'ORGANIZATION', true),
    (1091, 'INVITATION_VIEW', 'View Invitations', 'View invitations', 'ORGANIZATION', true),
    (1092, 'INVITATION_CREATE', 'Create Invitation', 'Send invitations to new users', 'ORGANIZATION', true),
    (1093, 'INVITATION_REVOKE', 'Revoke Invitation', 'Revoke pending invitations', 'ORGANIZATION', true),
    (1101, 'TEACHER_PROFILE_VIEW', 'View Teacher Profiles', 'View teacher profile information', 'USERS', true),
    (1102, 'TEACHER_PROFILE_EDIT', 'Edit Teacher Profiles', 'Edit teacher profile information', 'USERS', true),
    (1103, 'STUDENT_PROFILE_VIEW', 'View Student Profiles', 'View student profile information', 'USERS', true),
    (1104, 'STUDENT_PROFILE_EDIT', 'Edit Student Profiles', 'Edit student profile information', 'USERS', true),
    (1105, 'PARENT_PROFILE_VIEW', 'View Parent Profiles', 'View parent profile information', 'USERS', true),
    (1106, 'PARENT_PROFILE_EDIT', 'Edit Parent Profiles', 'Edit parent profile information', 'USERS', true),
    (1111, 'ONBOARDING_VIEW', 'View Onboarding', 'View onboarding process and progress', 'SETTINGS', true),
    (1112, 'ONBOARDING_ANSWER', 'Answer Onboarding', 'Submit answers to onboarding questions', 'SETTINGS', true),
    (1121, 'SUBJECT_MANAGE', 'Manage Subjects', 'Create, update, and delete school subjects', 'CURRICULUM', true),
    (1122, 'SUBJECT_TYPE_MANAGE', 'Manage Subject Types', 'Create, update, and delete subject types', 'CURRICULUM', true),
    (1123, 'TAG_MANAGE', 'Manage Tags', 'Create, update, and delete tags', 'CURRICULUM', true),
    (1124, 'GRADE_SCALE_MANAGE', 'Manage Grade Scales', 'Create, update, and delete grading scales', 'CURRICULUM', true),
    (1125, 'GRADE_VALUE_MANAGE', 'Manage Grade Values', 'Create, update, and delete grade values within scales', 'CURRICULUM', true),
    (1126, 'GRADE_RULE_MANAGE', 'Manage Grade Rules', 'Create, update, and delete grading rules', 'CURRICULUM', true),
    (1127, 'GRADE_LEVEL_MANAGE', 'Manage Grade Levels', 'Create, update, and delete school grade levels', 'CURRICULUM', true),
    (1131, 'CLASS_TEMPLATE_MANAGE', 'Manage Class Templates', 'Create, update, and delete class templates', 'CURRICULUM', true),
    (1132, 'CLASS_LETTER_MANAGE', 'Manage Class Letters', 'Create, update, and delete class letter designations', 'CURRICULUM', true),
    (1133, 'SCHOOL_CLASS_VIEW', 'View School Classes', 'View school class instances', 'CURRICULUM', true),
    (1134, 'SCHOOL_CLASS_CREATE', 'Create School Class', 'Create new school class instances', 'CURRICULUM', true),
    (1135, 'SCHOOL_CLASS_EDIT', 'Edit School Class', 'Modify school class instances', 'CURRICULUM', true),
    (1136, 'SCHOOL_CLASS_DELETE', 'Delete School Class', 'Delete school class instances', 'CURRICULUM', true),
    (1141, 'COURSE_VIEW', 'View Courses', 'View courses', 'ASSESSMENT', true),
    (1142, 'COURSE_CREATE', 'Create Course', 'Create new courses', 'ASSESSMENT', true),
    (1143, 'COURSE_EDIT', 'Edit Course', 'Modify existing courses', 'ASSESSMENT', true),
    (1144, 'COURSE_DELETE', 'Delete Course', 'Delete courses', 'ASSESSMENT', true),
    (1151, 'GRADE_VIEW', 'View Grades', 'View student grades (scope determined by role)', 'ASSESSMENT', true),
    (1152, 'GRADE_CREATE', 'Create Grade', 'Create grade entries for students', 'ASSESSMENT', true),
    (1153, 'GRADE_EDIT', 'Edit Grade', 'Modify existing grade entries', 'ASSESSMENT', true),
    (1154, 'GRADE_APPROVE', 'Approve Grade', 'Approve pending grade entries', 'ASSESSMENT', true),
    (1155, 'GRADE_REJECT', 'Reject Grade', 'Reject pending grade entries', 'ASSESSMENT', true),
    (1201, 'TOPIC_VIEW', 'View Topics', 'View educational topics', 'CURRICULUM', true),
    (1202, 'TOPIC_CREATE', 'Create Topic', 'Create educational topics', 'CURRICULUM', true),
    (1203, 'TOPIC_EDIT', 'Edit Topic', 'Edit educational topics', 'CURRICULUM', true),
    (1204, 'TOPIC_DELETE', 'Delete Topic', 'Delete educational topics', 'CURRICULUM', true),
    (1205, 'TOPIC_PUBLISH', 'Publish Topic', 'Publish topics', 'CURRICULUM', true),
    (1206, 'TOPIC_ARCHIVE', 'Archive Topic', 'Archive topics', 'CURRICULUM', true),
    (1207, 'TOPIC_RESTORE', 'Restore Topic', 'Restore archived topics', 'CURRICULUM', true),
    (1211, 'CHAPTER_VIEW', 'View Chapters', 'View chapters', 'CURRICULUM', true),
    (1212, 'CHAPTER_CREATE', 'Create Chapter', 'Create chapters', 'CURRICULUM', true),
    (1213, 'CHAPTER_EDIT', 'Edit Chapter', 'Edit chapters', 'CURRICULUM', true),
    (1214, 'CHAPTER_DELETE', 'Delete Chapter', 'Delete chapters', 'CURRICULUM', true),
    (1215, 'CHAPTER_PUBLISH', 'Publish Chapter', 'Publish chapters', 'CURRICULUM', true),
    (1216, 'CHAPTER_ARCHIVE', 'Archive Chapter', 'Archive chapters', 'CURRICULUM', true),
    (1217, 'CHAPTER_RESTORE', 'Restore Chapter', 'Restore archived chapters', 'CURRICULUM', true),
    (1221, 'LESSON_VIEW', 'View Lessons', 'View lessons', 'CURRICULUM', true),
    (1222, 'LESSON_CREATE', 'Create Lesson', 'Create lessons', 'CURRICULUM', true),
    (1223, 'LESSON_EDIT', 'Edit Lesson', 'Edit lessons', 'CURRICULUM', true),
    (1224, 'LESSON_DELETE', 'Delete Lesson', 'Delete lessons', 'CURRICULUM', true),
    (1225, 'LESSON_PUBLISH', 'Publish Lesson', 'Publish lessons', 'CURRICULUM', true),
    (1226, 'LESSON_ARCHIVE', 'Archive Lesson', 'Archive lessons', 'CURRICULUM', true),
    (1227, 'LESSON_RESTORE', 'Restore Lesson', 'Restore archived lessons', 'CURRICULUM', true),
    (1231, 'ACTIVITY_VIEW', 'View Activities', 'View activities', 'CURRICULUM', true),
    (1232, 'ACTIVITY_CREATE', 'Create Activity', 'Create activities', 'CURRICULUM', true),
    (1233, 'ACTIVITY_EDIT', 'Edit Activity', 'Edit activities', 'CURRICULUM', true),
    (1234, 'ACTIVITY_DELETE', 'Delete Activity', 'Delete activities', 'CURRICULUM', true),
    (1235, 'ACTIVITY_PUBLISH', 'Publish Activity', 'Publish activities', 'CURRICULUM', true),
    (1236, 'ACTIVITY_ARCHIVE', 'Archive Activity', 'Archive activities', 'CURRICULUM', true),
    (1237, 'ACTIVITY_RESTORE', 'Restore Activity', 'Restore archived activities', 'CURRICULUM', true),
    (1241, 'QUIZ_VIEW', 'View Quizzes', 'View quizzes', 'ASSESSMENT', true),
    (1242, 'QUIZ_CREATE', 'Create Quiz', 'Create quizzes', 'ASSESSMENT', true),
    (1243, 'QUIZ_EDIT', 'Edit Quiz', 'Edit quizzes', 'ASSESSMENT', true),
    (1244, 'QUIZ_DELETE', 'Delete Quiz', 'Delete quizzes', 'ASSESSMENT', true),
    (1245, 'QUIZ_PUBLISH', 'Publish Quiz', 'Publish quizzes', 'ASSESSMENT', true),
    (1246, 'QUIZ_ARCHIVE', 'Archive Quiz', 'Archive quizzes', 'ASSESSMENT', true),
    (1247, 'QUIZ_REVIEW', 'Review Quiz', 'Submit quizzes for review', 'ASSESSMENT', true),
    (1248, 'QUIZ_ASSIGN', 'Assign Quiz', 'Assign quizzes', 'ASSESSMENT', true),
    (1249, 'QUIZ_ATTEMPT', 'Attempt Quiz', 'Attempt quizzes', 'ASSESSMENT', true),
    (1251, 'QUESTION_VIEW', 'View Questions', 'View questions', 'ASSESSMENT', true),
    (1252, 'QUESTION_CREATE', 'Create Question', 'Create questions', 'ASSESSMENT', true),
    (1253, 'QUESTION_EDIT', 'Edit Question', 'Edit questions', 'ASSESSMENT', true),
    (1254, 'QUESTION_DELETE', 'Delete Question', 'Delete questions', 'ASSESSMENT', true),
    (1255, 'QUESTION_PUBLISH', 'Publish Question', 'Publish questions', 'ASSESSMENT', true),
    (1256, 'QUESTION_ARCHIVE', 'Archive Question', 'Archive questions', 'ASSESSMENT', true),
    (1257, 'QUESTION_REVIEW', 'Review Question', 'Submit questions for review', 'ASSESSMENT', true),
    (1258, 'QUESTION_ANSWER', 'Answer Question', 'Answer questions', 'ASSESSMENT', true),
    (1261, 'PROGRAM_VIEW', 'View Programs', 'View programs', 'CURRICULUM', true),
    (1262, 'PROGRAM_CREATE', 'Create Program', 'Create programs', 'CURRICULUM', true),
    (1263, 'PROGRAM_EDIT', 'Edit Program', 'Edit programs', 'CURRICULUM', true),
    (1264, 'PROGRAM_DELETE', 'Delete Program', 'Delete programs', 'CURRICULUM', true),
    (1265, 'PROGRAM_ACTIVATE', 'Activate Program', 'Activate programs', 'CURRICULUM', true),
    (1266, 'PROGRAM_DEACTIVATE', 'Deactivate Program', 'Deactivate programs', 'CURRICULUM', true),
    (1271, 'CURRICULUM_VIEW', 'View Curriculum', 'View curriculum structure', 'CURRICULUM', true),
    (1272, 'CURRICULUM_CREATE', 'Create Curriculum', 'Create curriculum entries', 'CURRICULUM', true),
    (1273, 'CURRICULUM_EDIT', 'Edit Curriculum', 'Edit curriculum entries', 'CURRICULUM', true),
    (1274, 'CURRICULUM_PUBLISH', 'Publish Curriculum', 'Publish curriculum entries', 'CURRICULUM', true),
    (1275, 'CURRICULUM_ARCHIVE', 'Archive Curriculum', 'Archive curriculum entries', 'CURRICULUM', true),
    (1276, 'CURRICULUM_RESTORE', 'Restore Curriculum', 'Restore archived curriculum entries', 'CURRICULUM', true),
    (1281, 'GRADE_SUBJECT_VIEW', 'View Grade Subjects', 'View subject-grade combinations', 'CURRICULUM', true),
    (1282, 'GRADE_SUBJECT_CREATE', 'Create Grade Subject', 'Create new subject-grade combinations', 'CURRICULUM', true),
    (1283, 'GRADE_SUBJECT_EDIT', 'Edit Grade Subject', 'Modify existing subject-grade combinations', 'CURRICULUM', true),
    (1284, 'GRADE_SUBJECT_DELETE', 'Delete Grade Subject', 'Delete subject-grade combinations', 'CURRICULUM', true),
    (1285, 'GRADE_SUBJECT_PUBLISH', 'Publish Grade Subject', 'Publish subject-grade combinations', 'CURRICULUM', true),
    (1286, 'GRADE_SUBJECT_ARCHIVE', 'Archive Grade Subject', 'Archive subject-grade combinations', 'CURRICULUM', true),
    (1287, 'GRADE_SUBJECT_RESTORE', 'Restore Grade Subject', 'Restore archived subject-grade combinations', 'CURRICULUM', true),
    (1291, 'PROGRAM_CURRICULUM_VIEW', 'View Program Curricula', 'View curriculum versions', 'CURRICULUM', true),
    (1292, 'PROGRAM_CURRICULUM_CREATE', 'Create Program Curriculum', 'Create curriculum versions', 'CURRICULUM', true),
    (1293, 'PROGRAM_CURRICULUM_EDIT', 'Edit Program Curriculum', 'Edit curriculum versions', 'CURRICULUM', true),
    (1294, 'PROGRAM_CURRICULUM_DELETE', 'Delete Program Curriculum', 'Delete curriculum versions', 'CURRICULUM', true),
    (1295, 'PROGRAM_CURRICULUM_ACTIVATE', 'Activate Program Curriculum', 'Activate curriculum versions', 'CURRICULUM', true),
    (1296, 'PROGRAM_CURRICULUM_DEACTIVATE', 'Deactivate Program Curriculum', 'Deactivate curriculum versions', 'CURRICULUM', true),
    (1297, 'PROGRAM_CURRICULUM_ARCHIVE', 'Archive Program Curriculum', 'Archive curriculum versions', 'CURRICULUM', true),
    (1298, 'PROGRAM_CURRICULUM_RESTORE', 'Restore Program Curriculum', 'Restore archived curriculum versions', 'CURRICULUM', true),
    (1301, 'CURRICULUM_GRADE_SUBJECT_VIEW', 'View Curriculum Grade Subjects', 'View subjects within curriculum grades', 'CURRICULUM', true),
    (1302, 'CURRICULUM_GRADE_SUBJECT_CREATE', 'Create Curriculum Grade Subject', 'Add subjects to curriculum grades', 'CURRICULUM', true),
    (1303, 'CURRICULUM_GRADE_SUBJECT_EDIT', 'Edit Curriculum Grade Subject', 'Edit subjects within curriculum grades', 'CURRICULUM', true),
    (1304, 'CURRICULUM_GRADE_SUBJECT_DELETE', 'Delete Curriculum Grade Subject', 'Remove subjects from curriculum grades', 'CURRICULUM', true),
    (1305, 'CURRICULUM_GRADE_SUBJECT_ACTIVATE', 'Activate Curriculum Grade Subject', 'Activate subjects within curriculum grades', 'CURRICULUM', true),
    (1306, 'CURRICULUM_GRADE_SUBJECT_DEACTIVATE', 'Deactivate Curriculum Grade Subject', 'Deactivate subjects within curriculum grades', 'CURRICULUM', true),
    (1311, 'TOPIC_PROPOSAL_VIEW', 'View Topic Proposals', 'View topic proposals', 'CURRICULUM', true),
    (1312, 'TOPIC_PROPOSAL_CREATE', 'Create Topic Proposal', 'Create topic proposals', 'CURRICULUM', true),
    (1313, 'TOPIC_PROPOSAL_MODERATE', 'Moderate Topic Proposals', 'Moderate topic proposals', 'CURRICULUM', true),
    (1321, 'DELEGATION_RULE_VIEW', 'View Delegation Rules', 'View permission delegation rules', 'SECURITY', true),
    (1322, 'DELEGATION_RULE_CREATE', 'Create Delegation Rule', 'Create permission delegation rules', 'SECURITY', true),
    (1323, 'DELEGATION_RULE_EDIT', 'Edit Delegation Rule', 'Modify permission delegation rules', 'SECURITY', true),
    (1324, 'DELEGATION_RULE_DELETE', 'Delete Delegation Rule', 'Delete permission delegation rules', 'SECURITY', true),
    (1351, 'SYSTEM_WORKSPACE', 'System Workspace', 'Access to the system administration workspace', 'WORKSPACE', true),
    (1352, 'ADMIN_WORKSPACE', 'Admin Workspace', 'Access to the administrative workspace', 'WORKSPACE', true),
    (1353, 'CONTENT_WORKSPACE', 'Content Workspace', 'Access to the content management workspace', 'WORKSPACE', true),
    (1354, 'TEACHER_WORKSPACE', 'Teacher Workspace', 'Access to the teacher workspace', 'WORKSPACE', true),
    (1355, 'STUDENT_WORKSPACE', 'Student Workspace', 'Access to the student workspace', 'WORKSPACE', true),
    (1356, 'PARENT_WORKSPACE', 'Parent Workspace', 'Access to the parent workspace', 'WORKSPACE', true),
    (1401, 'ACHIEVEMENT_MANAGE', 'Manage Achievements', 'Create, update, and delete achievements', 'GAMIFICATION', true),
    (1402, 'REWARD_MANAGE', 'Manage Rewards', 'Create, update, and delete rewards', 'GAMIFICATION', true),
    (1403, 'TITLE_MANAGE', 'Manage Titles', 'Create, update, and delete titles', 'GAMIFICATION', true),
    (1404, 'GAMIFICATION_RULE_MANAGE', 'Manage Gamification Rules', 'Create, update, and delete gamification rules', 'GAMIFICATION', true),
    (1451, 'REPORT_VIEW', 'View Reports', 'View system reports', 'SETTINGS', true),
    (1452, 'REPORT_GENERATE', 'Generate Reports', 'Generate system reports', 'SETTINGS', true);

-- =============================================================================
-- Reset permission IDs sequence
-- =============================================================================
SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));
SELECT setval('roles_id_seq', (SELECT MAX(id) FROM roles));

-- =============================================================================
-- Assign ALL permissions to SYSTEM_ADMIN role (id=1)
-- =============================================================================
INSERT INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions;

-- =============================================================================
-- Seed reference: grade levels (1-11)
-- =============================================================================
INSERT INTO grade_level (code, name, level) VALUES
    ('GRADE_1', '1', 1),
    ('GRADE_2', '2', 2),
    ('GRADE_3', '3', 3),
    ('GRADE_4', '4', 4),
    ('GRADE_5', '5', 5),
    ('GRADE_6', '6', 6),
    ('GRADE_7', '7', 7),
    ('GRADE_8', '8', 8),
    ('GRADE_9', '9', 9),
    ('GRADE_10', '10', 10),
    ('GRADE_11', '11', 11);

-- =============================================================================
-- Seed reference: class letters
-- =============================================================================
INSERT INTO class_letter (code, name, sort_order) VALUES
    ('A', 'A', 1),
    ('B', 'Б', 2),
    ('V', 'В', 3),
    ('G', 'Г', 4),
    ('D', 'Д', 5),
    ('E', 'Е', 6),
    ('ZH', 'Ж', 7),
    ('Z', 'З', 8),
    ('I', 'И', 9),
    ('K', 'К', 10),
    ('L', 'Л', 11),
    ('M', 'М', 12),
    ('N', 'Н', 13);

-- =============================================================================
-- Seed reference: grade scales
-- =============================================================================
INSERT INTO grade_scales (code, name, min_value, max_value) VALUES
    ('FIVE_POINT', '5-балльная', 2, 5),
    ('HUNDRED_POINT', '100-балльная', 0, 100);

-- =============================================================================
-- Seed reference: grade values for FIVE_POINT scale
-- =============================================================================
INSERT INTO grade_values (scale_id, grade_value, label, short_label, sort_order) VALUES
    (1, 2, '2 (неудовлетворительно)', '2', 1),
    (1, 3, '3 (удовлетворительно)', '3', 2),
    (1, 4, '4 (хорошо)', '4', 3),
    (1, 5, '5 (отлично)', '5', 4);

-- =============================================================================
-- Seed reference: grade values for HUNDRED_POINT scale
-- =============================================================================
INSERT INTO grade_values (scale_id, grade_value, label, short_label, sort_order) VALUES
    (2, 0, '0', '0', 1),
    (2, 25, '25', '25', 2),
    (2, 50, '50', '50', 3),
    (2, 75, '75', '75', 4),
    (2, 100, '100', '100', 5);
