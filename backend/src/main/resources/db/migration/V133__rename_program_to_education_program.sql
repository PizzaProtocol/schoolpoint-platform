-- =============================================================================
-- V133: Rename program → education_program
-- =============================================================================
-- OPTIONAL: This migration renames the program table to education_program
-- to match the new domain model naming (EducationProgram).
--
-- PRECONDITION: Java code must be updated BEFORE running this migration.
--   - Program.java: @Table(name = "education_program")
--   - All JPQL queries referencing "program" must be updated
--   - All native SQL queries referencing "program" must be updated
--
-- WARNING: This may break queries that reference the old table name.
-- =============================================================================

-- -------------------------------------------------------------
-- 1. Rename table
-- -------------------------------------------------------------
ALTER TABLE program RENAME TO education_program;

-- -------------------------------------------------------------
-- 2. Rename sequence (if exists)
-- -------------------------------------------------------------
ALTER SEQUENCE IF EXISTS program_id_seq RENAME TO education_program_id_seq;

-- -------------------------------------------------------------
-- 3. Rename constraints and indexes
-- -------------------------------------------------------------
-- PostgreSQL automatically renames constraints/indexes when table is renamed
-- but we rename explicitly for clarity

-- 3a. Rename FK constraints that reference program
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT constraint_name
        FROM information_schema.table_constraints
        WHERE table_name = 'education_program'
          AND constraint_type = 'FOREIGN KEY'
    LOOP
        -- FKs on program table reference OTHER tables, no rename needed
        -- (they are named fk_program_... and reference program(id))
        NULL;
    END LOOP;
END $$;

-- 3b. Rename FK constraints that reference program from other tables
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT tc.constraint_name, tc.table_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage ccu
          ON tc.constraint_name = ccu.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY'
          AND ccu.table_name = 'education_program'
          AND ccu.column_name = 'id'
    LOOP
        -- These FKs are on child tables (program_grade, etc.)
        -- They reference education_program(id) — PostgreSQL updates the
        -- referenced table name automatically, so the FK still works.
        NULL;
    END LOOP;
END $$;

-- -------------------------------------------------------------
-- 4. Comments
-- -------------------------------------------------------------
COMMENT ON TABLE education_program IS 'Educational program — Aggregate Root for content hierarchy (V133 renamed from program).';
COMMENT ON COLUMN education_program.id IS 'Primary key — education program identifier.';
