-- SchoolPoint — V197: Register MEDIA_MANAGEMENT screen, permissions, and navigation
-- Idempotent: does not fail on re-application

-- 1. Screen registration (if missing)
INSERT INTO screens (code, title_key, is_system, created_at, updated_at)
VALUES ('MEDIA_MANAGEMENT', 'navigation.mediaAssets', true, now(), now())
ON CONFLICT (code) DO NOTHING;

-- 2. Screen permission link (if missing)
INSERT INTO screen_permissions (screen_id, permission_id, created_at)
SELECT s.id, p.id, now()
FROM screens s, permissions p
WHERE s.code = 'MEDIA_MANAGEMENT' AND p.code = 'MEDIA_ASSET_VIEW'
ON CONFLICT DO NOTHING;

-- 3. System navigation item for media management (idempotent via NOT EXISTS)
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, workspace, screen_id, enabled, visible, default_state, sort_order, created_at, updated_at)
SELECT
    'MEDIA_MANAGEMENT',
    parent.id,
    'navigation.mediaAssets',
    'folder',
    'MENU',
    'SYSTEM',
    media_screen.id,
    true,
    true,
    'VISIBLE',
    10,
    now(),
    now()
FROM navigation_items parent
CROSS JOIN screens media_screen
WHERE parent.code = 'SYS_ADMINISTRATION'
  AND media_screen.code = 'MEDIA_MANAGEMENT'
  AND NOT EXISTS (
      SELECT 1 FROM navigation_items ni WHERE ni.code = 'MEDIA_MANAGEMENT'
  );
