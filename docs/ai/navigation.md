# Navigation

## Current Implementation

### Backend

**Entities:**
- `NavigationModuleEntity` — code (unique), workspace, parentModule (self-ref), titleKey, icon, sortOrder, visible, active
- `NavigationItemEntity` — code (unique), parent (self-ref), titleKey, icon, screen (FK), type (MENU/GROUP/LINK/EXTERNAL/HEADER/DIVIDER), module (FK), workspace
- `NavigationVersionEntity` — singleton row (id=Boolean), version counter
- `ScreenEntity` — code (unique), titleKey, system
- `ScreenPermissionEntity` — screen ↔ permission junction

**GET /api/navigation** — user-facing, returns tree filtered by user's permissions and workspaces. ETag support for caching.

**Admin API** (`/api/v1/admin/navigation`) — protected by SETTINGS_EDIT. CRUD for modules and items.

### Tree Building Flow

1. Load user, resolve workspaces via WorkspacePolicy (role → workspace)
2. Find root modules matching user's workspaces
3. Load active items by module IDs
4. Load screen→permission mappings
5. Resolve user's effective permissions
6. Filter via NavigationFilterChain:
   - VisibilityFilter (Order 10): checks item.isVisible()
   - ScreenPermissionFilter (Order 20): checks required permissions
7. Prune via NavigationTreePruner (force-include parents, remove empty containers)
8. Build module-based tree + legacy (module-less) tree

### Workspace System

| Workspace | Slug | Path | Theme |
|-----------|------|------|-------|
| SYSTEM | system | /system | dark |
| ADMIN | admin | /admin | adaptive |
| CONTENT | content | /content | adaptive |
| TEACHER | teacher | /teacher | adaptive |
| STUDENT | student | /student | adaptive |
| PARENT | parent | /parent | adaptive |

Workspace permissions are derived from primary role, never stored in role_permissions.

### Frontend

**Sidebar** (`features/sidebar/`):
- NavigationStore (Zustand) — tree, expandedGroups, workspaceId
- fetchNavigation() → GET /api/navigation
- ETag-based version polling
- Augmentation: augmentEducationSection (reorganizes targets), augmentDeveloperSection (system-only)

**NavigationRouteResolver** — resolves navigation target → route string
**NavigationIndexService** — search index for navigation nodes

### Screen/Permission System

Each navigation item can reference a ScreenEntity. Screen has required permissions via ScreenPermissionFilter. User must have ALL required permissions for the screen to see the item.

### Legacy Aliases

- REFERENCE_GRADE_SUBJECTS — retired target, filtered out in augmentEducationSection
- SubjectGradeRule — legacy alias

## Known Issues

- NavigationVersionEntity uses Boolean as @Id type (unusual).
- Dual tree-building paths (module-based + legacy module-less).
- ScreenPermissionFilter throws IllegalStateException if screen has no permission mapping.
- No navigation tree caching (only expandedGroups persisted).
- augmentEducationSection mutates cloned tree in-place.
