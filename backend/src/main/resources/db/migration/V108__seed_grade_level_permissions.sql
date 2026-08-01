-- =============================================================================
-- V108: Seed GRADE_LEVEL permissions and assign to SYSTEM_ADMIN role
-- =============================================================================

-- Insert permission records
-- Note: domain column is permission_domain ENUM (created in V58).
-- When using VALUES in a subquery, PostgreSQL infers the type as text.
-- Explicit cast to permission_domain is required for the ENUM column.
INSERT INTO permissions (code, name, short_description, long_description, category, domain, active, assignable, created_at, updated_at)
SELECT v.code, v.name, v.short_desc, v.long_desc, v.category, v.domain::permission_domain, true, true, NOW(), NOW()
FROM (VALUES
    ('GRADE_LEVEL_VIEW',        'View Grade Levels',       'View grade level dictionary',       'View grade level dictionary',       'CURRICULUM', 'EDUCATION_SYSTEM'),
    ('GRADE_LEVEL_CREATE',      'Create Grade Levels',     'Create new grade levels',           'Create new grade levels',           'CURRICULUM', 'EDUCATION_SYSTEM'),
    ('GRADE_LEVEL_EDIT',        'Edit Grade Levels',       'Edit existing grade levels',        'Edit existing grade levels',        'CURRICULUM', 'EDUCATION_SYSTEM'),
    ('GRADE_LEVEL_SOFT_DELETE', 'Soft Delete Grade Levels','Soft delete grade levels',          'Soft delete grade levels',          'CURRICULUM', 'EDUCATION_SYSTEM'),
    ('GRADE_LEVEL_ACTIVATE',    'Activate Grade Levels',   'Activate grade levels',             'Activate grade levels',             'CURRICULUM', 'EDUCATION_SYSTEM'),
    ('GRADE_LEVEL_DEACTIVATE',  'Deactivate Grade Levels', 'Deactivate grade levels',           'Deactivate grade levels',           'CURRICULUM', 'EDUCATION_SYSTEM'),
    ('GRADE_LEVEL_EXPORT',      'Export Grade Levels',     'Export grade level reference data', 'Export grade level reference data', 'CURRICULUM', 'EDUCATION_SYSTEM')
) AS v(code, name, short_desc, long_desc, category, domain)
WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = v.code);

-- Assign all GRADE_LEVEL permissions to SYSTEM_ADMIN role
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT r.id, p.id, NOW()
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'SYSTEM_ADMIN'
  AND p.code LIKE 'GRADE_LEVEL_%'
  AND NOT EXISTS (
      SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
