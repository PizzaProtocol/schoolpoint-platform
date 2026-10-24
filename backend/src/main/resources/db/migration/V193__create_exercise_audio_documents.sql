-- V193: Exercise Audio sidecar (Phase 6.1).
--
-- Context: Exercise has no Canvas by product decision; Exercise Audio is an
-- exercise-level sidecar resource (Exercise 1:N ExerciseAudioDocument),
-- mirroring the PdfExerciseDocument pattern (V178) without pages/fields.
-- Audio belongs to the Exercise as a whole: NO question_id in this phase.
--
-- The binary audio is handled entirely by the MediaAsset subsystem; the table
-- below holds only a media_asset_id reference (AUDIO type enforced at the
-- service layer via BlockAssetTypes: AUDIO -> AUDIO) plus the user-visible
-- title and deterministic sort_order. No filename/mime/size metadata is
-- duplicated here. Physical deletion stays owned by the media GC lifecycle.

CREATE TABLE exercise_audio_documents (
    id             UUID         NOT NULL,
    exercise_id    BIGINT       NOT NULL,
    media_asset_id BIGINT       NOT NULL,
    title          VARCHAR(255) NOT NULL,
    sort_order     INTEGER      NOT NULL DEFAULT 0,
    version        BIGINT       NOT NULL DEFAULT 0,
    created_by     BIGINT       NOT NULL,
    updated_by     BIGINT       NOT NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at     TIMESTAMP,
    is_deleted     BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_exercise_audio_documents PRIMARY KEY (id),
    CONSTRAINT fk_exercise_audio_documents_exercise
        FOREIGN KEY (exercise_id) REFERENCES exercise (id),
    CONSTRAINT fk_exercise_audio_documents_media_asset
        FOREIGN KEY (media_asset_id) REFERENCES media_asset (id),
    CONSTRAINT chk_exercise_audio_documents_sort_order
        CHECK (sort_order >= 0)
);

-- Exercise-scoped lookup of active audio in deterministic order
-- (ORDER BY sort_order, created_at lives in the repository query).
CREATE INDEX idx_exercise_audio_documents_exercise
    ON exercise_audio_documents (exercise_id, sort_order)
    WHERE is_deleted = FALSE;
