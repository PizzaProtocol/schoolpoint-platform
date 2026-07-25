-- Migration V94: Analyze legacy chapter table
-- Purpose: Document the state of legacy chapter table before potential removal
-- Status: ANALYSIS ONLY - no destructive changes
-- Created: 2026-07-24

-- Note: Chapter table was created in V6 for legacy curriculum entity hierarchy
-- Current Education Core uses: Topic → Lesson → Activity instead of Chapter
-- 
-- Chapter table is NOT used by any current Entity class:
-- - No Chapter.java domain model class exists
-- - No ChapterRepository exists
-- - No ChapterController exists
-- - Lesson has optional chapter_id FK but uses topic_id (required) as primary parent
--
-- Recommendation for Stage 3 (after full migration to Activity):
-- Check data count in chapter table:
-- If count = 0: Safe to drop in V95__drop_legacy_chapter_table.sql
-- If count > 0: Need data migration strategy before dropping

-- Analysis query (for documentation):
-- SELECT COUNT(*) as chapter_count FROM chapter WHERE is_deleted = false;
-- SELECT COUNT(*) as lesson_count FROM lesson WHERE chapter_id IS NOT NULL AND is_deleted = false;

-- To verify no current usage:
-- SELECT COUNT(DISTINCT chapter_id) as unique_chapters FROM lesson WHERE chapter_id IS NOT NULL;

-- Legacy structure (for reference):
-- Table: chapter
-- Columns:
--   - id BIGSERIAL PRIMARY KEY
--   - topic_id BIGINT NOT NULL (FK to topic)
--   - code VARCHAR(30) NOT NULL
--   - title VARCHAR(255) NOT NULL
--   - description TEXT
--   - status VARCHAR(20) DEFAULT 'DRAFT'
--   - sort_order INT NOT NULL
--   - estimated_duration INT
--   - created_at, updated_at TIMESTAMPS
--   - is_deleted BOOLEAN DEFAULT false
--
-- New hierarchy (current):
--   Topic → Lesson → Activity
--   (Chapter is skipped - deprecated)
--
-- Migration path:
-- Stage 1: Chapter exists, legacy system uses it
-- Stage 2: Both systems exist, but Activity is primary (current)
-- Stage 3: Chapter deprecated, can be removed after data migration

-- No actual schema changes in this migration - documentation only
-- Future migrations will handle chapter removal once data is migrated to Activity

COMMENT ON TABLE chapter IS 'Legacy table - deprecated. Use Topic → Lesson → Activity instead. Scheduled for removal in Stage 3.';
