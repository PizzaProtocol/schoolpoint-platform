-- V148: Add difficulty and base_points metadata to Activity for homework scoring.
-- Both columns are nullable: existing rows get NULL, no data migration needed.

ALTER TABLE activity
    ADD COLUMN difficulty VARCHAR(20),
    ADD COLUMN base_points INTEGER;

ALTER TABLE activity
    ADD CONSTRAINT chk_activity_base_points_positive
        CHECK (base_points IS NULL OR base_points > 0);

ALTER TABLE activity
    ADD CONSTRAINT chk_activity_difficulty_valid
        CHECK (
            difficulty IS NULL
            OR difficulty IN ('EASY', 'MEDIUM', 'HARD')
        );
