-- Quick-fix: assign exercise id=1 to the first school so CONTENT_MANAGER can edit it.
-- For local development only; production data should be managed via UI/admin.

UPDATE exercise
SET school_id = (SELECT id FROM schools LIMIT 1),
    updated_at = NOW()
WHERE id = 1 AND school_id IS NULL;
