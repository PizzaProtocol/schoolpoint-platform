-- =============================================================================
-- V40: Drop legacy screen_code column from navigation_items
-- =============================================================================
-- NavigationItem now references ScreenEntity via screen_id (FK).
-- The deprecated screen_code column is no longer needed.
-- =============================================================================

ALTER TABLE navigation_items
    DROP COLUMN IF EXISTS screen_code;
