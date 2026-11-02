-- SchoolPoint — V199: Register ADMIN_MEDIA_DOCUMENTS screen, permission, and navigation
-- Adds a dedicated sidebar entry for the logical exercise-document registry
-- (PdfExerciseDocumentEntity / ExerciseAudioDocumentEntity) at
-- /system/media/exercise-documents. The physical MediaAsset registry keeps its
-- MEDIA_MANAGEMENT entry (/system/media) untouched.
-- Idempotent: does not fail on re-application.

-- 1. Screen registration (if missing)
INSERT INTO screens (code, title_key, is_system, created_at, updated_at)
VALUES ('ADMIN_MEDIA_DOCUMENTS', 'navigation.exerciseDocuments', true, now(), now())
ON CONFLICT (code) DO NOTHING;

-- 2. Screen permission link (if missing)
INSERT INTO screen_permissions (screen_id, permission_id, created_at)
SELECT s.id, p.id, now()
FROM screens s, permissions p
WHERE s.code = 'ADMIN_MEDIA_DOCUMENTS' AND p.code = 'MEDIA_ASSET_VIEW'
ON CONFLICT DO NOTHING;

-- 3. System navigation item for the exercise-document registry (idempotent via NOT EXISTS)
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, workspace, screen_id, enabled, visible, default_state, sort_order, created_at, updated_at)
SELECT
    'ADMIN_MEDIA_DOCUMENTS',
    parent.id,
    'navigation.exerciseDocuments',
    'description',
    'MENU',
    'SYSTEM',
    documents_screen.id,
    true,
    true,
    'VISIBLE',
    (SELECT COALESCE(MAX(sibling.sort_order), 0) + 1
     FROM navigation_items sibling
     WHERE sibling.parent_id = parent.id
       AND sibling.workspace = 'SYSTEM'
       AND sibling.is_deleted = false),
    now(),
    now()
FROM navigation_items parent
CROSS JOIN screens documents_screen
WHERE parent.code = 'SYS_ADMINISTRATION'
  AND parent.workspace = 'SYSTEM'
  AND documents_screen.code = 'ADMIN_MEDIA_DOCUMENTS'
  AND NOT EXISTS (
      SELECT 1 FROM navigation_items ni
      WHERE ni.code = 'ADMIN_MEDIA_DOCUMENTS'
        AND ni.workspace = 'SYSTEM'
  );
