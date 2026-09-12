insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'SYSTEM_ADMIN', 'role.system_admin.name', 'role.system_admin.description', 100, now(), now());
insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'ADMINISTRATOR', 'role.administrator.name', 'role.administrator.description', 150, now(), now());
insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'CONTENT_MANAGER', 'role.content_manager.name', 'role.content_manager.description', 160, now(), now());
insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'TEACHER', 'role.teacher.name', 'role.teacher.description', 300, now(), now());
insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'PARENT', 'role.parent.name', 'role.parent.description', 400, now(), now());
insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'STUDENT', 'role.student.name', 'role.student.description', 500, now(), now());

insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_CREATE', 'Create Approval Requests', 'Ability to create approval requests', 'Allows creating new approval requests for resource changes', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_VIEW_OWN', 'View Own Approval Requests', 'Ability to view own approval requests', 'Allows viewing own approval request details', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_VIEW_ALL', 'View All Approval Requests', 'Ability to view all approval requests', 'Allows viewing all approval request details', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_REVIEW', 'Review Approval Requests', 'Ability to review approval requests', 'Allows reviewing (submit, approve, reject) approval requests', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_APPROVE', 'Approve Approval Requests', 'Ability to approve approval requests', 'Allows approving pending approval requests', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_REJECT', 'Reject Approval Requests', 'Ability to reject approval requests', 'Allows rejecting pending approval requests', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_CANCEL', 'Cancel Approval Requests', 'Ability to cancel approval requests', 'Allows cancelling own approval requests', 'SECURITY', 'SYSTEM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('APPROVAL_REQUEST_EXECUTE', 'Execute Approval Requests', 'Ability to execute approved requests', 'Allows executing approved approval requests', 'SECURITY', 'SYSTEM', true, true, false, now(), now());

insert into role_permissions (role_id, permission_id, created_at) values (1, 1, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 2, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 3, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 4, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 5, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 6, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 7, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 8, now());

-- Curriculum grade subject permissions (mirror production V24/V125 seeding)
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('CURRICULUM_GRADE_SUBJECT_VIEW', 'View Curriculum Grade Subjects', 'View subjects within curriculum grades', 'View subjects within curriculum grades', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('CURRICULUM_GRADE_SUBJECT_CREATE', 'Create Curriculum Grade Subject', 'Add subjects to curriculum grades', 'Add subjects to curriculum grades', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('CURRICULUM_GRADE_SUBJECT_EDIT', 'Edit Curriculum Grade Subject', 'Edit subjects within curriculum grades', 'Edit subjects within curriculum grades', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('CURRICULUM_GRADE_SUBJECT_DELETE', 'Delete Curriculum Grade Subject', 'Remove subjects from curriculum grades', 'Remove subjects from curriculum grades', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('CURRICULUM_GRADE_SUBJECT_ACTIVATE', 'Activate Curriculum Grade Subject', 'Activate subjects within curriculum grades', 'Activate subjects within curriculum grades', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('CURRICULUM_GRADE_SUBJECT_DEACTIVATE', 'Deactivate Curriculum Grade Subject', 'Deactivate subjects within curriculum grades', 'Deactivate subjects within curriculum grades', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());

-- Grant CURRICULUM_GRADE_SUBJECT_* (ids 9-14, deterministic insert order above)
-- to SYSTEM_ADMIN (role 1) and ADMINISTRATOR (role 2); mirrors production V24/V125.
insert into role_permissions (role_id, permission_id, created_at) values (1, 9, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 10, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 11, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 12, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 13, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 14, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 9, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 10, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 11, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 12, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 13, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 14, now());

-- Program lifecycle permissions (ADR-014): ids 15-21, deterministic insert order above.
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_VIEW', 'View Programs', 'View programs', 'View programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_CREATE', 'Create Programs', 'Create programs', 'Create programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_EDIT', 'Edit Programs', 'Edit programs', 'Edit programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_DELETE', 'Delete Programs', 'Delete programs', 'Delete programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_ACTIVATE', 'Activate Programs', 'Activate programs', 'Activate programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_DEACTIVATE', 'Deactivate Programs', 'Deactivate programs', 'Deactivate programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('PROGRAM_RESTORE', 'Restore Programs', 'Restore programs', 'Restore programs', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());

-- Grant PROGRAM_* (ids 15-21) to SYSTEM_ADMIN (role 1) and ADMINISTRATOR (role 2).
-- TEACHER (role 4) keeps only CURRICULUM_GRADE_SUBJECT_*.
insert into role_permissions (role_id, permission_id, created_at) values (1, 15, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 16, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 17, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 18, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 19, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 20, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 21, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 15, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 16, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 17, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 18, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 19, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 20, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 21, now());

-- Topic permissions (ids 22-28)
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_VIEW', 'View Topics', 'View topics', 'View topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_CREATE', 'Create Topics', 'Create topics', 'Create topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_EDIT', 'Edit Topics', 'Edit topics', 'Edit topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_DELETE', 'Delete Topics', 'Delete topics', 'Delete topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PUBLISH', 'Publish Topics', 'Publish topics', 'Publish topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_ARCHIVE', 'Archive Topics', 'Archive topics', 'Archive topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_RESTORE', 'Restore Topics', 'Restore topics', 'Restore topics', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());

-- Lesson permissions (ids 29-35)
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_VIEW', 'View Lessons', 'View lessons', 'View lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_CREATE', 'Create Lessons', 'Create lessons', 'Create lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_EDIT', 'Edit Lessons', 'Edit lessons', 'Edit lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_DELETE', 'Delete Lessons', 'Delete lessons', 'Delete lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_PUBLISH', 'Publish Lessons', 'Publish lessons', 'Publish lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_ARCHIVE', 'Archive Lessons', 'Archive lessons', 'Archive lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('LESSON_RESTORE', 'Restore Lessons', 'Restore lessons', 'Restore lessons', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());

-- Activity permissions (ids 36-42)
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_VIEW', 'View Activities', 'View activities', 'View activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_CREATE', 'Create Activities', 'Create activities', 'Create activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_EDIT', 'Edit Activities', 'Edit activities', 'Edit activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_DELETE', 'Delete Activities', 'Delete activities', 'Delete activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_PUBLISH', 'Publish Activities', 'Publish activities', 'Publish activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_ARCHIVE', 'Archive Activities', 'Archive activities', 'Archive activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('ACTIVITY_RESTORE', 'Restore Activities', 'Restore activities', 'Restore activities', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());

-- Grant TOPIC/LESSON/ACTIVITY to SYSTEM_ADMIN (role 1) and CONTENT_MANAGER (role 3)
insert into role_permissions (role_id, permission_id, created_at) values (1, 22, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 23, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 24, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 25, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 26, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 27, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 28, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 29, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 30, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 31, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 32, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 33, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 34, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 35, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 36, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 37, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 38, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 39, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 40, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 41, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 42, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 22, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 23, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 24, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 25, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 26, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 27, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 28, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 29, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 30, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 31, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 32, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 33, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 34, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 35, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 36, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 37, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 38, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 39, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 40, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 41, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 42, now());

-- Assessment permissions (quiz + question) — ids 43-51
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_VIEW', 'View Quizzes', 'View quizzes', 'View quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_CREATE', 'Create Quizzes', 'Create quizzes', 'Create quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_EDIT', 'Edit Quizzes', 'Edit quizzes', 'Edit quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_DELETE', 'Delete Quizzes', 'Delete quizzes', 'Delete quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_PUBLISH', 'Publish Quizzes', 'Publish quizzes', 'Publish quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_ARCHIVE', 'Archive Quizzes', 'Archive quizzes', 'Archive quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_REVIEW', 'Review Quizzes', 'Review quizzes', 'Review quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_ASSIGN', 'Assign Quizzes', 'Assign quizzes', 'Assign quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_ATTEMPT', 'Attempt Quizzes', 'Attempt quizzes', 'Attempt quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUIZ_RESTORE', 'Restore Quizzes', 'Restore quizzes', 'Restore quizzes', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_VIEW', 'View Questions', 'View questions', 'View questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_CREATE', 'Create Questions', 'Create questions', 'Create questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_EDIT', 'Edit Questions', 'Edit questions', 'Edit questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_DELETE', 'Delete Questions', 'Delete questions', 'Delete questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_PUBLISH', 'Publish Questions', 'Publish questions', 'Publish questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_ARCHIVE', 'Archive Questions', 'Archive questions', 'Archive questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_REVIEW', 'Review Questions', 'Review questions', 'Review questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_ANSWER', 'Answer Questions', 'Answer questions', 'Answer questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('QUESTION_RESTORE', 'Restore Questions', 'Restore questions', 'Restore questions', 'ASSESSMENT', 'ASSESSMENT', true, true, false, now(), now());

-- Grant QUIZ_*/QUESTION_* (ids 43-61) to SYSTEM_ADMIN (role 1)
insert into role_permissions (role_id, permission_id, created_at) values (1, 43, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 44, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 45, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 46, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 47, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 48, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 49, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 50, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 51, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 52, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 53, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 54, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 55, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 56, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 57, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 58, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 59, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 60, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 61, now());

-- Grant QUIZ_VIEW and QUESTION_VIEW to CONTENT_MANAGER (role 3)
insert into role_permissions (role_id, permission_id, created_at) values (3, 43, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 53, now());

-- Topic Proposal permissions (ids 62-69)
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_VIEW', 'View Topic Proposals', 'View topic proposals', 'View topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_CREATE', 'Create Topic Proposals', 'Create topic proposals', 'Create topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_MODERATE', 'Moderate Topic Proposals', 'Moderate topic proposals', 'Moderate topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_CANCEL', 'Cancel Topic Proposal', 'Cancel own pending topic proposal', 'Cancel own pending topic proposal', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_VIEW_OWN', 'View Own Topic Proposals', 'View own topic proposals', 'View own topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_VIEW_ALL', 'View All Topic Proposals', 'View all topic proposals', 'View all topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_APPROVE', 'Approve Topic Proposal', 'Approve topic proposal and create topic', 'Approve topic proposal and create topic', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());
insert into permissions (code, name, short_description, long_description, category, domain, active, assignable, deprecated, created_at, updated_at) values ('TOPIC_PROPOSAL_REJECT', 'Reject Topic Proposal', 'Reject topic proposal', 'Reject topic proposal', 'CURRICULUM', 'CURRICULUM', true, true, false, now(), now());

-- Grant TOPIC_PROPOSAL to SYSTEM_ADMIN (role 1)
insert into role_permissions (role_id, permission_id, created_at) values (1, 62, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 63, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 64, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 65, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 66, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 67, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 68, now());
insert into role_permissions (role_id, permission_id, created_at) values (1, 69, now());

-- Grant TOPIC_PROPOSAL to CONTENT_MANAGER (role 3): VIEW, CREATE, CANCEL, VIEW_OWN
insert into role_permissions (role_id, permission_id, created_at) values (3, 62, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 63, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 65, now());
insert into role_permissions (role_id, permission_id, created_at) values (3, 66, now());

-- Grant TOPIC_PROPOSAL to ADMINISTRATOR (role 2): VIEW_ALL, APPROVE, REJECT
insert into role_permissions (role_id, permission_id, created_at) values (2, 67, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 68, now());
insert into role_permissions (role_id, permission_id, created_at) values (2, 69, now());

-- Sequences owned by Flyway in production; bootstrap for H2 (Flyway is disabled in tests)
CREATE SEQUENCE IF NOT EXISTS topic_code_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS lesson_code_seq START WITH 1 INCREMENT BY 1;
