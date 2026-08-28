# Architecture Decisions

## ADR-001 — PBAC (Permission-Based Access Control)

**Status:** Accepted

**Context:** SchoolPoint needs fine-grained authorization beyond simple roles. A permission does not automatically grant access to every object.

**Decision:** Implement Permission-Based Access Control with 160+ granular permissions, role-based assignment, direct user assignments, time-bound grants, and object-level authorization.

**Consequences:**
- Every endpoint must specify required permission(s)
- Object-level authorization is mandatory for user-owned content
- SYSTEM_ADMIN gets all permissions dynamically (bypasses role_permissions table)

**Source:** Current implementation (PermissionCode.java, PermissionService.java, permission-catalog.yaml)

## ADR-002 — Copy-on-Write for Published Programs

**Status:** Accepted

**Context:** Editing a published program should not mutate the published version.

**Decision:** When editing a published program, create a working draft via `copied_from_program_id`. Only one active draft per program is allowed (enforced by unique partial index).

**Consequences:**
- Published content is immutable until explicitly updated
- Drafts are isolated from published versions
- education_program.copied_from_program_id FK enables traceability

**Source:** V135 migration, content-editor.service.ts

## ADR-003 — Server-Driven Navigation

**Status:** Accepted

**Context:** Navigation menu structure needs to be configurable per workspace and filtered by user permissions.

**Decision:** Navigation tree is served by backend via GET /api/navigation, filtered by user's effective permissions and workspace membership. Client augments with education/developer sections.

**Consequences:**
- Navigation changes don't require frontend deployment
- Permission-based filtering ensures users only see accessible items
- ETag support enables efficient caching

**Source:** NavigationService.java, navigationApi.ts

## ADR-004 — Versioned Lesson Documents with JSONB AST

**Status:** Accepted

**Context:** Lesson content needs structured storage with versioning and optimistic locking.

**Decision:** Store lesson content as JSONB AST in lesson_document table. Each block has UUID, type, version, position, and type-specific data. Optimistic locking via documentVersion.

**Consequences:**
- Flexible block-based editor architecture
- Supports multiple content types (text, math, drawing, image, etc.)
- Optimistic locking prevents concurrent edit conflicts

**Source:** lesson_document table (V139), editorStore.ts, adapters.ts

## ADR-005 — Hash-Chain Audit Trail

**Status:** Accepted

**Context:** Audit records must be tamper-evident.

**Decision:** Chain audit events with SHA-256 hashes. Each event includes hash of previous event + its own data. Singleton chain state row with pessimistic locking.

**Consequences:**
- Tamper detection is possible by verifying chain integrity
- Sequential write bottleneck (pessimistic lock on chain state)
- Audit failures are silent (business operations succeed even if audit fails)

**Source:** AuditHashChainService.java, audit_events table

## ADR-006 — Workspace-Based Routing

**Status:** Accepted

**Context:** Different user roles need different UI experiences.

**Decision:** 6 workspaces (system, admin, content, teacher, student, parent), each with its own route tree, lazy-loaded. Workspace derived from primary role.

**Consequences:**
- Clean separation of role-specific UIs
- Role-to-workspace mapping is 1:1 (single primary role)
- No mechanism for cross-workspace access without role change

**Source:** WorkspacePolicy.java, WorkspaceDefinition.ts

## ADR-007 — Plugin-Based Block Registry

**Status:** Accepted

**Context:** Lesson editor needs to support multiple block types with extensibility.

**Decision:** Register block types via defineBlock<TType>() with type inference. BlockDefinition includes createDefault, render, and optional editor component.

**Consequences:**
- Adding new block types requires only defining a BlockDefinition
- Type-safe dispatch without switch statements
- MAX_REGISTRY_ENTRIES = 64 (defense-in-depth)

**Source:** blockRegistry.ts, registry/index.ts
