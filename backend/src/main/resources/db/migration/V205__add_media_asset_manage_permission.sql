-- SchoolPoint — V205: Add MEDIA_ASSET_MANAGE permission (idempotent)
-- Category: MEDIA; Domain: MEDIA_ASSET; linked to ADMINISTRATOR and SYSTEM_ADMIN.

INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
SELECT nextval('permissions_id_seq'), 'MEDIA_ASSET_MANAGE', 'Manage Media Assets',
       'MEDIA', true, true, 'MEDIA_ASSET',
       'Manage media assets (soft delete, restore).',
       'Allows soft-deleting and restoring logical exercise documents via admin endpoint.'
WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'MEDIA_ASSET_MANAGE');

INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT r.id, p.id, NOW()
FROM roles r
JOIN permissions p ON p.code = 'MEDIA_ASSET_MANAGE'
WHERE r.code IN ('ADMINISTRATOR', 'SYSTEM_ADMIN')
  AND NOT EXISTS (
      SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('permission.media_asset_manage.name',        'EN', 'Manage Media Assets', NOW(), NOW()),
    ('permission.media_asset_manage.name',        'RU', 'Управление медиа-активами', NOW(), NOW()),
    ('permission.category.media',                 'EN', 'Media', NOW(), NOW()),
    ('permission.category.media',                 'RU', 'Медиа', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;

SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions));
