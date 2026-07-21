# Security Policy — Permission Delegation & Protection

## Protected Permissions

These permissions **cannot be delegated** (granted temporarily) and **cannot be assigned via delegation rules**:

| Permission | Reason |
|---|---|
| `ROLE_ASSIGN` | Role assignment is a security-critical operation |
| `ROLE_PERMISSION_ASSIGN` | Modifying role-permission mappings affects all users with that role |
| `PERMISSION_GRANT` | Granting permissions must be explicitly controlled |
| `PERMISSION_REVOKE` | Revoking permissions must be explicitly controlled |
| `SYSTEM_HEALTH_VIEW` | System health data is sensitive infrastructure information |

## Non-Delegatable Categories

Permissions belonging to the `SECURITY` category **cannot be delegated**.
This is enforced by `DelegationPolicy.isRoleOnlyCategory()`.

## SYSTEM_ADMIN Bypass

SYSTEM_ADMIN **does not participate** in the delegation-rule model.
- SYSTEM_ADMIN authorization bypasses delegation evaluation entirely
- Creating delegation rules for SYSTEM_ADMIN is an architectural error
- Enforced by `DelegationPolicy.validateDelegableRole()`

## Ownership Rules

| Resource | Rule |
|---|---|
| GRADE | Teachers can edit grades they created. `GRADE_VIEW_ALL` bypasses ownership. |
| USER | Users can view/edit their own profile without `USER_VIEW`/`USER_EDIT`. |

## Ownership Bypass

`OWNERSHIP_BYPASS` is a **technical authority**, not a business permission.
It exists only in `AuthorizationService` for admin override scenarios.
It is NOT in the Permission Catalog and NOT assignable to any role.
