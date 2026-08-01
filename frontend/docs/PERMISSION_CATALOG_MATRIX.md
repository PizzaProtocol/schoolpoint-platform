# Permission Catalog Matrix — Unified Standard

## Legend

| Column | Meaning |
|---|---|
| **Catalog** | Codes defined in `src/auth/permissions/domains/*.ts` |
| **Frontend** | Codes actually used in router, nav policy, hasPermission() |
| **Backend** | Codes used in `@PreAuthorize("hasAuthority('...')")` |
| **✅** | Code exists and is used consistently |
| **⚠️** | Code exists but name differs or unused |
| **❌** | Code missing on one side |
| **🟢** | Should be added |

---

## 1. Dashboard

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `DASHBOARD_VIEW` | ✅ | ✅ nav, router | ✅ | ✅ |
| `DASHBOARD_CREATE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `DASHBOARD_DELETE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `DASHBOARD_EDIT` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `DASHBOARD_SHARE` | ✅ | ❌ never used | ❌ | ❌ redundant |

**Recommended**: Keep only `DASHBOARD_VIEW`. Remove CREATE, DELETE, EDIT, SHARE.

---

## 2. Users

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `USER_VIEW` | ✅ | ❌ never used | ❌ | ❌ redundant (use USER_MANAGE) |
| `USER_VIEW_DETAILS` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_CREATE` | ✅ | ✅ hasPermission | ✅ | ✅ |
| `USER_UPDATE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_DELETE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_EDIT` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_MANAGE` | ✅ | ✅ router, nav policy | ✅ `USER_MANAGE` | ✅ |
| `USER_MANAGE_ROLES` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_PERMISSION_GRANT` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_PERMISSION_REVOKE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_READ` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_ACTIVATE` | ✅ | ❌ never used | ❌ | ❌ redundant (covered by USER_STATUS_MANAGE) |
| `USER_DEACTIVATE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `USER_VERIFY_EMAIL` | ✅ | ✅ hasPermission | ❌ | ⚠️ Frontend-only |
| `USER_STATUS_MANAGE` | ❌ | ❌ | ✅ `USER_STATUS_MANAGE` | ❌ **Missing in Catalog** |

**Recommended**: `USER_VIEW`, `USER_CREATE`, `USER_EDIT`, `USER_DELETE`, `USER_MANAGE`, `USER_VERIFY_EMAIL`, `USER_STATUS_MANAGE`. Remove 9 unused codes.

---

## 3. Roles & Permissions

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `ROLE_VIEW` | ✅ | ✅ nav, router | ✅ | ✅ |
| `ROLE_VIEW_DETAILS` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `ROLE_ASSIGN` | ✅ | ✅ router | ✅ | ✅ |
| `ROLE_PERMISSION_ASSIGN` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `ROLE_PERMISSION_MANAGE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `ROLE_MANAGEMENT_RULE_MANAGE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `PERMISSION_VIEW` | ✅ | ✅ nav | ✅ `PERMISSION_VIEW` | ✅ |
| `PERMISSION_ASSIGN` | ✅ | ✅ hasPermission | ❌ | ⚠️ Frontend-only |
| `PERMISSION_GRANT` | ✅ | ❌ never used | ✅ `PERMISSION_GRANT` | ⚠️ Catalog unused frontend |
| `PERMISSION_REVOKE` | ✅ | ❌ never used | ✅ `PERMISSION_REVOKE` | ⚠️ |
| `PERMISSION_READ` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `PERMISSION_GRANTOR_MANAGE` | ✅ | ❌ never used | ❌ | ❌ redundant |

**Recommended**: `ROLE_VIEW`, `ROLE_ASSIGN`, `PERMISSION_VIEW`, `PERMISSION_GRANT`, `PERMISSION_REVOKE`, `PERMISSION_ASSIGN`. Remove 5 unused codes.

---

## 4. Administrator / Staff

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `ADMINISTRATOR_VIEW` | ✅ | ✅ nav policy | ❌ | ⚠️ Frontend nav only |
| `ADMINISTRATOR_ASSIGN` | ✅ | ✅ hasPermission | ❌ | ⚠️ |
| `ADMINISTRATOR_CREATE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `ADMINISTRATOR_MANAGE` | ✅ | ✅ hasPermission | ❌ | ⚠️ |
| `STAFF_PASSWORD_RESET` | ✅ | ✅ hasPermission | ✅ | ✅ |
| `STAFF_FORCE_LOGOUT` | ✅ | ❌ never used | ✅ (501) | ⚠️ Backend 501 |

**Recommended**: `ADMINISTRATOR_VIEW`, `ADMINISTRATOR_ASSIGN`, `ADMINISTRATOR_MANAGE`, `STAFF_PASSWORD_RESET`, `STAFF_FORCE_LOGOUT`. Remove `ADMINISTRATOR_CREATE` (covered by ASSIGN).

---

## 5. Invitations

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `INVITATION_VIEW` | ✅ | ✅ nav policy | ❌ | ⚠️ |
| `INVITATION_MANAGE` | ✅ | ❌ never used | ✅ `INVITATION_MANAGE` | ⚠️ |

**Recommended**: `INVITATION_VIEW`, `INVITATION_MANAGE`.

---

## 6. Audit

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `AUDIT_VIEW` | ✅ | ✅ nav policy | ❌ | ⚠️ Policy uses VIEW, backend READ |
| `AUDIT_READ` | ✅ | ✅ router | ✅ `AUDIT_READ` | ✅ |
| `AUDIT_EXPORT` | ✅ | ❌ never used | ❌ | ❌ redundant (can be added when export needed) |

**Recommended**: `AUDIT_READ`. Merge VIEW → READ in nav policy. Remove EXPORT until needed.

---

## 7. Settings

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `SETTINGS_VIEW` | ✅ | ✅ router, nav | ❌ | ⚠️ Frontend-only |
| `SETTINGS_MANAGE` | ✅ | ❌ never used | ✅ `SETTINGS_MANAGE` | ⚠️ |
| `SETTINGS_READ` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `SETTINGS_UPDATE` | ✅ | ❌ never used | ❌ | ❌ redundant |

**Recommended**: `SETTINGS_VIEW`, `SETTINGS_MANAGE`. Remove READ, UPDATE.

---

## 8. Subjects & Subject Types

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `SUBJECTS_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ Backend uses MANAGE |
| `SUBJECT_VIEW` | ✅ | ❌ never used | ❌ | ❌ duplicate of SUBJECTS_VIEW |
| `SUBJECT_CREATE` | ✅ | ❌ never used | ❌ | ❌ duplicate (use SUBJECT_MANAGE) |
| `SUBJECT_EDIT` | ✅ | ❌ never used | ❌ | ❌ duplicate |
| `SUBJECT_DELETE` | ✅ | ❌ never used | ❌ | ❌ duplicate |
| `SUBJECT_MANAGE` | ✅ | ❌ never used | ✅ `SUBJECT_MANAGE` | ⚠️ |
| `SUBJECT_TYPE_MANAGE` | ✅ | ❌ never used | ✅ `SUBJECT_TYPE_MANAGE` | ⚠️ |
| `SUBJECT_TYPES_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |

**Recommended**: `SUBJECTS_VIEW`, `SUBJECTS_CREATE`, `SUBJECTS_EDIT`, `SUBJECTS_DELETE`, `SUBJECT_TYPES_VIEW`, `SUBJECT_TYPE_MANAGE`. Consistent naming with plural. Remove `SUBJECT_VIEW` (duplicate of `SUBJECTS_VIEW`).

---

## 9. Programs

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `PROGRAM_VIEW` | ✅ | ✅ nav, router | ✅ | ✅ |
| `PROGRAM_CREATE` | ✅ | ❌ never used | ✅ | ⚠️ Frontend missing |
| `PROGRAM_EDIT` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_DELETE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_VIEW` | ✅ | ❌ never used | ✅ | ⚠️ TopicsPage deleted (dead code removed in hierarchy migration) |
| `PROGRAM_CURRICULUM_CREATE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_EDIT` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_DELETE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_ARCHIVE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_RESTORE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_REQUEST_CREATE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `PROGRAM_CURRICULUM_REQUEST_MODERATE` | ✅ | ✅ nav, router | ✅ | ✅ |

**Recommended**: Keep all 12 codes. The `PROGRAM_CURRICULUM_*` prefix distinguishes program-curriculum operations from base program CRUD. This is correct.

---

## 10. Topics

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `TOPIC_VIEW` | ✅ | ✅ nav, router | ✅ `TOPIC_VIEW` | ✅ |
| `TOPIC_CREATE` | ❌ | ❌ | ✅ `TOPIC_CREATE` | ❌ **Missing in Catalog** |
| `TOPIC_EDIT` | ❌ | ❌ | ✅ `TOPIC_EDIT` | ❌ **Missing in Catalog** |
| `TOPIC_DELETE` | ❌ | ❌ | ✅ `TOPIC_DELETE` | ❌ **Missing in Catalog** |

**Recommended**: Add `TOPIC_CREATE`, `TOPIC_EDIT`, `TOPIC_DELETE` to Catalog.

---

## 11. Lessons

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `LESSON_VIEW` | ✅ | ✅ nav, router | ✅ | ✅ |
| `LESSON_CREATE` | ❌ | ❌ | ✅ `LESSON_CREATE` | ❌ **Missing in Catalog** |
| `LESSON_EDIT` | ❌ | ❌ | ✅ `LESSON_EDIT` | ❌ **Missing in Catalog** |
| `LESSON_DELETE` | ❌ | ❌ | ✅ `LESSON_DELETE` | ❌ **Missing in Catalog** |

**Recommended**: Add `LESSON_CREATE`, `LESSON_EDIT`, `LESSON_DELETE` to Catalog.

---

## 12. Questions

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `QUESTION_VIEW` | ✅ | ✅ nav, router | ✅ | ✅ |
| `QUESTION_CREATE` | ✅ | ✅ nav, router | ✅ | ✅ |
| `QUESTION_EDIT` | ✅ | ✅ router | ✅ | ✅ |
| `QUESTION_DELETE` | ✅ | ❌ never used | ✅ | ⚠️ |
| `QUESTION_PUBLISH` | ✅ | ❌ never used | ✅ | ⚠️ |
| `QUESTION_MANAGE` | ❌ | ❌ | ✅ `QUESTION_MANAGE` | ❌ **Missing in Catalog** |
| `QUESTION_ANSWER` | ❌ | ❌ | ✅ `QUESTION_ANSWER` | ❌ **Missing in Catalog** |

**Recommended**: Add `QUESTION_MANAGE`, `QUESTION_ANSWER`. Consider using `QUESTION_PUBLISH` and `QUESTION_DELETE` in frontend.

---

## 13. Quiz

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `QUIZ_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ Frontend-only |
| `QUIZ_CREATE` | ✅ | ✅ router | ❌ | ⚠️ |
| `QUIZ_EDIT` | ✅ | ❌ never used | ❌ | ⚠️ |
| `QUIZ_DELETE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `QUIZ_ARCHIVE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `QUIZ_ASSIGN` | ✅ | ❌ never used | ❌ | ⚠️ |
| `QUIZ_PUBLISH` | ✅ | ❌ never used | ❌ | ⚠️ |
| `QUIZ_REVIEW` | ✅ | ❌ never used | ❌ | ⚠️ |
| `QUIZ_ATTEMPT` | ✅ | ❌ never used | ✅ `QUIZ_ATTEMPT` | ⚠️ |

**Recommended**: All 9 codes are defined but only `QUIZ_VIEW` and `QUIZ_CREATE` are used on frontend. Backend only uses `QUIZ_ATTEMPT`. Need to add backend controllers with `@PreAuthorize` for other quiz operations.

---

## 14. Drafts

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `DRAFT_VIEW` | ✅ | ✅ nav, router | ✅ | ✅ |

**Recommended**: Add remaining backend codes to Catalog: `DRAFT_CREATE`, `DRAFT_EDIT`, `DRAFT_DELETE`, `DRAFT_SUBMIT`, `DRAFT_APPROVE`, `DRAFT_REVIEW`, `DRAFT_PUBLISH`, `DRAFT_ARCHIVE`, `DRAFT_RESTORE`.

---

## 15. Moderation

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| — (none) | ❌ | ❌ | `MODERATION_VIEW`, `MODERATION_CREATE`, `MODERATION_ASSIGN`, `MODERATION_REVIEW`, `MODERATION_DECIDE`, `MODERATION_COMMENT`, `MODERATION_CANCEL` | ❌ **Full module missing in Catalog** |

**Recommended**: Create `src/auth/permissions/domains/moderation.ts` with all 7 backend codes.

---

## 16. Exercise, Scenario, Library, Characters, Images, Videos, Audio

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `EXERCISE_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ Frontend-only |
| `SCENARIO_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |
| `LIBRARY_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |
| `CHARACTER_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |
| `IMAGE_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |
| `VIDEO_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |
| `AUDIO_VIEW` | ✅ | ✅ nav, router | ❌ | ⚠️ |

**Recommended**: Add VIEW-only is fine for now. CREATE/EDIT/DELETE can be added when CRUD pages exist.

---

## 17. Content (generic)

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `CONTENT_CREATE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_EDIT` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_UPDATE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_APPROVE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_ARCHIVE` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_AUTHOR` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_PUBLISH` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_PUBLISHER` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_REVIEW` | ✅ | ❌ never used | ❌ | ❌ redundant |
| `CONTENT_REVIEWER` | ✅ | ❌ never used | ❌ | ❌ redundant |

**Recommended**: Remove all 10 codes. These are superseded by module-specific permissions (DRAFTS, REVIEW, PUBLISHED).

---

## 18. Course, Grade, Report, Support, Achievement, Gamification

| Codes | Status |
|---|---|
| `COURSE_*` (4 codes) | ❌ Redundant — backend has CourseController without @PreAuthorize |
| `GRADE_*` (7 codes) | ❌ Redundant — backend GradeController without @PreAuthorize |
| `REPORT_*` (2 codes) | ❌ Redundant — no backend controller |
| `SUPPORT_*` (4 codes) | ❌ Redundant — no backend controller |
| `ACHIEVEMENT_*` (2 codes) | ⚠️ Future — gamification module planned |
| `GAMIFICATION_*` (2 codes) | ⚠️ Future — gamification module planned |

**Recommended**: Keep for future modules. Mark unused codes as `@deprecated` until modules are implemented.

---

## 19. Workspace Permissions

| Code | Catalog | Frontend | Backend | Status |
|---|---|---|---|---|
| `SYSTEM_WORKSPACE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `ADMIN_WORKSPACE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `CONTENT_WORKSPACE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `TEACHER_WORKSPACE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `STUDENT_WORKSPACE` | ✅ | ❌ never used | ❌ | ⚠️ |
| `PARENT_WORKSPACE` | ✅ | ❌ never used | ❌ | ⚠️ |

**Recommended**: Keep. Computed by backend from `*_WORKSPACE` permissions. Frontend never uses them directly.

---

## Summary: Missing in Catalog (need to add)

| Module | Codes to Add |
|---|---|
| **Topics** | `TOPIC_CREATE`, `TOPIC_EDIT`, `TOPIC_DELETE` |
| **Lessons** | `LESSON_CREATE`, `LESSON_EDIT`, `LESSON_DELETE` |
| **Questions** | `QUESTION_MANAGE`, `QUESTION_ANSWER` |
| **Users** | `USER_STATUS_MANAGE` |
| **Drafts** | `DRAFT_CREATE`, `DRAFT_EDIT`, `DRAFT_DELETE`, `DRAFT_SUBMIT`, `DRAFT_APPROVE`, `DRAFT_REVIEW`, `DRAFT_PUBLISH`, `DRAFT_ARCHIVE`, `DRAFT_RESTORE` |
| **Moderation** | `MODERATION_VIEW`, `MODERATION_CREATE`, `MODERATION_ASSIGN`, `MODERATION_REVIEW`, `MODERATION_DECIDE`, `MODERATION_COMMENT`, `MODERATION_CANCEL` |
| **Content (CMF)** | `SNAPSHOT_VIEW` (used by backend) |

**Total codes to add: 27**

---

## Summary: Redundant/Unused in Catalog (remove)

| Module | Codes to Remove/Deprecate |
|---|---|
| **Dashboard** | `DASHBOARD_CREATE`, `DASHBOARD_DELETE`, `DASHBOARD_EDIT`, `DASHBOARD_SHARE` |
| **Users** | `USER_VIEW`, `USER_VIEW_DETAILS`, `USER_UPDATE`, `USER_DELETE`, `USER_EDIT`, `USER_MANAGE_ROLES`, `USER_PERMISSION_GRANT`, `USER_PERMISSION_REVOKE`, `USER_READ`, `USER_ACTIVATE`, `USER_DEACTIVATE` |
| **Roles** | `PERMISSION_READ`, `PERMISSION_GRANTOR_MANAGE`, `ROLE_VIEW_DETAILS`, `ROLE_MANAGEMENT_RULE_MANAGE`, `ROLE_PERMISSION_ASSIGN`, `ROLE_PERMISSION_MANAGE` |
| **Administrator** | `ADMINISTRATOR_CREATE` |
| **Audit** | `AUDIT_EXPORT` |
| **Settings** | `SETTINGS_READ`, `SETTINGS_UPDATE` |
| **Subjects** | `SUBJECT_VIEW` (duplicate of `SUBJECTS_VIEW`), `SUBJECT_CREATE` (use MANAGE) |
| **Content** | All 10 `CONTENT_*` codes (superseded) |

**Total codes to remove: ~37**

---

## Final Recommended Module Sets

| Module | Standard Set |
|---|---|
| Dashboard | `VIEW` |
| Users | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `MANAGE`, `VERIFY_EMAIL`, `STATUS_MANAGE` |
| Administrator/Staff | `VIEW`, `ASSIGN`, `MANAGE`, `PASSWORD_RESET`, `FORCE_LOGOUT` |
| Roles | `VIEW`, `ASSIGN` |
| Permissions | `VIEW`, `ASSIGN`, `GRANT`, `REVOKE` |
| Invitations | `VIEW`, `MANAGE` |
| Audit | `READ` |
| Settings | `VIEW`, `MANAGE` |
| Subjects | `VIEW`, `MANAGE` (CREATE/EDIT/DELETE = MANAGE) |
| Subject Types | `VIEW`, `MANAGE` |
| Programs | `VIEW`, `CREATE`, `EDIT`, `DELETE` |
| Programs (Curriculum) | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `ARCHIVE`, `RESTORE`, `REQUEST_CREATE`, `REQUEST_MODERATE` |
| Topics | `VIEW`, `CREATE`, `EDIT`, `DELETE` |
| Topic Requests | `CREATE`, `MODERATE` (via CURRICULUM group) |
| Lessons | `VIEW`, `CREATE`, `EDIT`, `DELETE` |
| Questions | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `PUBLISH`, `MANAGE`, `ANSWER` |
| Quiz | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `PUBLISH`, `ARCHIVE`, `ASSIGN`, `REVIEW`, `ATTEMPT` |
| Exercises | `VIEW` (add CREATE/EDIT/DELETE when needed) |
| Scenarios | `VIEW` |
| Library/Media | `VIEW` (each type) |
| Drafts | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `SUBMIT`, `APPROVE`, `REVIEW`, `PUBLISH`, `ARCHIVE`, `RESTORE` |
| Review | (via Moderation module) |
| Moderation | `VIEW`, `CREATE`, `ASSIGN`, `REVIEW`, `DECIDE`, `COMMENT`, `CANCEL` |
| Published/Archive | `VIEW` |
| Coverage/Usage/Learning | `VIEW` |
| Workspaces | Keep all 6 |

---

## Standard Naming Convention

| Operation | Suffix | Example |
|---|---|---|
| List/Read | `_VIEW` | `TOPIC_VIEW` |
| Create | `_CREATE` | `TOPIC_CREATE` |
| Update | `_EDIT` | `TOPIC_EDIT` |
| Delete | `_DELETE` | `TOPIC_DELETE` |
| Full control | `_MANAGE` | `USER_MANAGE` |
| Assign | `_ASSIGN` | `ROLE_ASSIGN` |
| Grant | `_GRANT` | `PERMISSION_GRANT` |
| Revoke | `_REVOKE` | `PERMISSION_REVOKE` |
| Publish | `_PUBLISH` | `QUESTION_PUBLISH` |
| Archive | `_ARCHIVE` | `DRAFT_ARCHIVE` |
| Restore | `_RESTORE` | `DRAFT_RESTORE` |
| Submit | `_SUBMIT` | `DRAFT_SUBMIT` |
| Approve | `_APPROVE` | `DRAFT_APPROVE` |
| Review | `_REVIEW` | `QUIZ_REVIEW` |
| Attempt | `_ATTEMPT` | `QUIZ_ATTEMPT` |
| Answer | `_ANSWER` | `QUESTION_ANSWER` |
| Moderate | `_MODERATE` | `REQUEST_MODERATE` |
| Force logout | `_FORCE_LOGOUT` | `STAFF_FORCE_LOGOUT` |
| Password reset | `_PASSWORD_RESET` | `STAFF_PASSWORD_RESET` |
