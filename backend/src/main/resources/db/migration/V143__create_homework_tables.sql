-- =============================================================================
-- V143: Create homework and homework_item tables
-- =============================================================================

-- =============================================================================
-- 1. homework — one per Lesson, extends ContentBaseEntity pattern
-- =============================================================================
CREATE TABLE homework (
    id              BIGSERIAL PRIMARY KEY,
    lesson_id       BIGINT NOT NULL,
    title           VARCHAR(255),
    description     TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_by      BIGINT NOT NULL,
    updated_by      BIGINT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    version         BIGINT NOT NULL DEFAULT 0,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT fk_hw_lesson FOREIGN KEY (lesson_id) REFERENCES lesson(id)
);

-- One active homework per lesson
CREATE UNIQUE INDEX uq_homework_lesson_active
    ON homework (lesson_id)
    WHERE is_deleted = false;

-- =============================================================================
-- 2. homework_item — composition of Exercise and Test within Homework
-- =============================================================================
CREATE TABLE homework_item (
    id              BIGSERIAL PRIMARY KEY,
    homework_id     BIGINT NOT NULL,
    item_type       VARCHAR(20) NOT NULL,
    exercise_id     BIGINT,
    test_id         UUID,
    sort_order      INT NOT NULL,
    created_by      BIGINT NOT NULL,
    updated_by      BIGINT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    version         BIGINT NOT NULL DEFAULT 0,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT fk_hi_homework FOREIGN KEY (homework_id) REFERENCES homework(id),
    CONSTRAINT fk_hi_exercise FOREIGN KEY (exercise_id) REFERENCES activity(id),
    CONSTRAINT fk_hi_test FOREIGN KEY (test_id) REFERENCES quiz(id),
    -- Type invariant: EXERCISE -> exercise_id NOT NULL, test_id NULL
    CONSTRAINT chk_hi_type_exercise CHECK (
        item_type != 'EXERCISE' OR (exercise_id IS NOT NULL AND test_id IS NULL)
    ),
    -- Type invariant: TEST -> test_id NOT NULL, exercise_id NULL
    CONSTRAINT chk_hi_type_test CHECK (
        item_type != 'TEST' OR (test_id IS NOT NULL AND exercise_id IS NULL)
    )
);

-- No duplicate exercise in one homework (active records only)
CREATE UNIQUE INDEX uq_hi_homework_exercise_active
    ON homework_item (homework_id, exercise_id)
    WHERE is_deleted = false AND exercise_id IS NOT NULL;

-- No duplicate test in one homework (active records only)
CREATE UNIQUE INDEX uq_hi_homework_test_active
    ON homework_item (homework_id, test_id)
    WHERE is_deleted = false AND test_id IS NOT NULL;

-- Unique sort_order within homework (active records only)
CREATE UNIQUE INDEX uq_hi_homework_sort_active
    ON homework_item (homework_id, sort_order)
    WHERE is_deleted = false;
