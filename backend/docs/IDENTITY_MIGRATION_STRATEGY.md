# Migration Strategy: Long IDs to UUID

## Executive Summary

This document outlines the comprehensive migration strategy from Long auto-increment IDs to UUID-based identifiers for SchoolPoint's enterprise architecture.

## Migration Goals

1. **Eliminate database lifecycle leakage** - Domain generates UUIDs, not database
2. **Enable distributed systems** - No central ID generation required
3. **Improve security** - Non-enumerable IDs prevent guessing attacks
4. **Enable horizontal scaling** - Shard-friendly identifiers
5. **Future-proof architecture** - Support for multi-region deployment

## Migration Phases

### Phase 1: Infrastructure Preparation (Week 1-2)

**Status:** ✅ COMPLETED

**Actions:**
- Created `TypedId<T>` base abstraction
- Implemented UUID-based identifiers (MembershipId, UserId, OrganizationId)
- Created JPA AttributeConverters for UUID mapping
- Created Jackson serializers/deserializers
- Updated aggregates to use UUID identifiers
- Updated repositories to use UUID identifiers
- Created infrastructure adapters

**Deliverables:**
- `common/identity/TypedId.java`
- `organization/domain/identifier/MembershipId.java`
- `organization/domain/identifier/UserId.java`
- `organization/domain/identifier/OrganizationId.java`
- `organization/infrastructure/persistence/converter/*`
- `organization/infrastructure/serialization/*`

### Phase 2: Database Schema Migration (Week 3-4)

**Status:** ⏳ PENDING

**Actions:**

#### Step 1: Add UUID Columns to Existing Tables

```sql
-- Add UUID columns to memberships table
ALTER TABLE memberships 
ADD COLUMN id_uuid UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN user_id_uuid UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN organization_id_uuid UUID NOT NULL DEFAULT gen_random_uuid();

-- Add UUID columns to organizations table
ALTER TABLE organizations 
ADD COLUMN id_uuid UUID NOT NULL DEFAULT gen_random_uuid();

-- Add UUID columns to users table (identity context)
ALTER TABLE users 
ADD COLUMN id_uuid UUID NOT NULL DEFAULT gen_random_uuid();

-- Create indexes for UUID columns
CREATE INDEX idx_memberships_id_uuid ON memberships(id_uuid);
CREATE INDEX idx_memberships_user_id_uuid ON memberships(user_id_uuid);
CREATE INDEX idx_memberships_organization_id_uuid ON memberships(organization_id_uuid);
CREATE INDEX idx_organizations_id_uuid ON organizations(id_uuid);
CREATE INDEX idx_users_id_uuid ON users(id_uuid);
```

#### Step 2: Populate UUID Columns from Long IDs

```sql
-- Map existing Long IDs to UUIDs using deterministic mapping
-- This ensures referential integrity during migration

-- For memberships
UPDATE memberships m
SET id_uuid = (
    SELECT encode(digest(m.id::text, 'sha256'), 'hex')::uuid
);

UPDATE memberships m
SET user_id_uuid = (
    SELECT u.id_uuid FROM users u WHERE u.id = m.user_id
);

UPDATE memberships m
SET organization_id_uuid = (
    SELECT o.id_uuid FROM organizations o WHERE o.id = m.organization_id
);

-- For organizations
UPDATE organizations o
SET id_uuid = (
    SELECT encode(digest(o.id::text, 'sha256'), 'hex')::uuid
);

-- For users
UPDATE users u
SET id_uuid = (
    SELECT encode(digest(u.id::text, 'sha256'), 'hex')::uuid
);
```

**Note:** The deterministic SHA256 mapping ensures that the same Long ID always maps to the same UUID, maintaining referential integrity.

#### Step 3: Update Foreign Key Constraints

```sql
-- Drop old foreign key constraints
ALTER TABLE memberships DROP CONSTRAINT fk_memberships_user;
ALTER TABLE memberships DROP CONSTRAINT fk_memberships_organization;

-- Add new foreign key constraints on UUID columns
ALTER TABLE memberships 
ADD CONSTRAINT fk_memberships_user_uuid 
FOREIGN KEY (user_id_uuid) REFERENCES users(id_uuid);

ALTER TABLE memberships 
ADD CONSTRAINT fk_memberships_organization_uuid 
FOREIGN KEY (organization_id_uuid) REFERENCES organizations(id_uuid);
```

#### Step 4: Update Unique Constraints

```sql
-- Drop old unique constraint
ALTER TABLE memberships DROP CONSTRAINT uk_memberships_user_organization;

-- Add new unique constraint on UUID columns
ALTER TABLE memberships 
ADD CONSTRAINT uk_memberships_user_organization_uuid 
UNIQUE (user_id_uuid, organization_id_uuid);
```

### Phase 3: Application Layer Migration (Week 5-6)

**Status:** ⏳ PENDING

**Actions:**

#### Step 1: Update Controllers to Accept UUID Strings

```java
// Before
@PostMapping("/memberships")
public ResponseEntity<MembershipResponse> createMembership(
    @RequestBody CreateMembershipRequest request
) {
    // request.organizationId() returns Long
    // request.userId() returns Long
}

// After
@PostMapping("/memberships")
public ResponseEntity<MembershipResponse> createMembership(
    @RequestBody CreateMembershipRequest request
) {
    // request.organizationId() returns UUID string
    // request.userId() returns UUID string
    UUID orgId = UUID.fromString(request.organizationId());
    UUID userId = UUID.fromString(request.userId());
}
```

#### Step 2: Update DTOs to Use UUID Strings

```java
// Before
public record CreateMembershipRequest(
    Long organizationId,
    Long userId,
    MembershipRole role
) {}

// After
public record CreateMembershipRequest(
    String organizationId,  // UUID string
    String userId,          // UUID string
    MembershipRole role
) {
    public CreateMembershipRequest {
        try {
            UUID.fromString(organizationId);
            UUID.fromString(userId);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid UUID format", e);
        }
    }
}
```

#### Step 3: Update API Responses to Return UUID Strings

```java
// Before
public record MembershipResponse(
    Long id,
    Long userId,
    Long organizationId,
    MembershipRole role,
    MembershipStatus status
) {}

// After
public record MembershipResponse(
    String id,              // UUID string
    String userId,          // UUID string
    String organizationId,  // UUID string
    MembershipRole role,
    MembershipStatus status
) {}
```

#### Step 4: Implement Dual-Mode Service Methods

```java
@Service
public class MembershipService {
    
    // Legacy method for backward compatibility during migration
    @Transactional
    public void createMembership(Long organizationId, Long userId, MembershipRole role) {
        // Map Long IDs to UUIDs using lookup table
        UUID orgUuid = idMappingService.findUuidByLongId("organizations", organizationId);
        UUID userUuid = idMappingService.findUuidByLongId("users", userId);
        
        createMembership(orgUuid, userUuid, role);
    }
    
    // New method with UUID identifiers
    @Transactional
    public void createMembership(UUID organizationId, UUID userId, MembershipRole role) {
        OrganizationId orgId = OrganizationId.of(organizationId);
        UserId uId = UserId.of(userId);
        
        // ... rest of implementation
    }
}
```

### Phase 4: Data Validation (Week 7)

**Status:** ⏳ PENDING

**Actions:**

#### Step 1: Validate Data Integrity

```sql
-- Check for orphaned records
SELECT COUNT(*) FROM memberships m 
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id_uuid = m.user_id_uuid);

SELECT COUNT(*) FROM memberships m 
WHERE NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id_uuid = m.organization_id_uuid);

-- Check for duplicate UUIDs
SELECT id_uuid, COUNT(*) 
FROM memberships 
GROUP BY id_uuid 
HAVING COUNT(*) > 1;
```

#### Step 2: Performance Testing

- Benchmark query performance with UUID indexes
- Compare with Long ID performance
- Optimize indexes if needed

#### Step 3: Application Testing

- Run full test suite with UUID identifiers
- Test API endpoints with UUID strings
- Validate serialization/deserialization

### Phase 5: Cutover (Week 8)

**Status:** ⏳ PENDING

**Actions:**

#### Step 1: Blue-Green Deployment

1. Deploy new version with UUID support to green environment
2. Run smoke tests
3. Switch traffic to green environment
4. Monitor for errors

#### Step 2: Deprecate Long ID Methods

- Mark Long ID methods as `@Deprecated`
- Add migration warnings
- Set deprecation timeline (6 months)

#### Step 3: Remove Long ID Columns (Post-Cutover)

```sql
-- After 6 months of deprecation period
-- Remove old Long ID columns
ALTER TABLE memberships DROP COLUMN id;
ALTER TABLE memberships DROP COLUMN user_id;
ALTER TABLE memberships DROP COLUMN organization_id;

ALTER TABLE organizations DROP COLUMN id;
ALTER TABLE users DROP COLUMN id;
```

### Phase 6: Cleanup (Week 9)

**Status:** ⏳ PENDING

**Actions:**

- Remove deprecated Long ID methods
- Remove ID mapping service
- Remove Long ID columns from database
- Update documentation
- Archive migration scripts

## Rollback Strategy

### Immediate Rollback

If critical issues are detected during cutover:

1. Switch traffic back to blue environment (Long IDs)
2. Investigate and fix issues
3. Retry cutover after fixes

### Data Rollback

If data corruption occurs:

1. Restore from pre-migration backup
2. Re-run migration with fixes
3. Validate data integrity

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Performance degradation with UUID indexes | High | Benchmark before cutover, optimize indexes |
| API breaking changes | High | Dual-mode methods during migration |
| Data corruption during migration | Critical | Full backup, validation scripts, rollback plan |
| Client compatibility issues | Medium | Graceful degradation, client updates |
| Foreign key constraint violations | High | Deterministic UUID mapping, validation |

## Success Criteria

- [ ] All tables have UUID columns populated
- [ ] All foreign key constraints updated to UUID columns
- [ ] All API endpoints accept UUID strings
- [ ] All API responses return UUID strings
- [ ] No performance degradation (>10%)
- [ ] Zero data loss
- [ ] Zero data corruption
- [ ] All tests passing
- [ ] Client compatibility verified

## Timeline

- **Week 1-2:** Infrastructure preparation ✅
- **Week 3-4:** Database schema migration
- **Week 5-6:** Application layer migration
- **Week 7:** Data validation
- **Week 8:** Cutover
- **Week 9:** Cleanup

## Post-Migration Benefits

1. **Distributed-system friendly** - No central ID generation
2. **Security** - Non-enumerable IDs
3. **Horizontal scaling** - Shard-friendly
4. **Multi-region support** - No ID conflicts across regions
5. **Future-proof** - Supports event-driven architecture
