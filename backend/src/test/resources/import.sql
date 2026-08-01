insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'SYSTEM_ADMIN', 'role.system_admin.name', 'role.system_admin.description', 100, now(), now());
insert into roles (version, code, name_key, description_key, priority, created_at, updated_at) values (0, 'STUDENT', 'role.student.name', 'role.student.description', 200, now(), now());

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
