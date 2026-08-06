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
