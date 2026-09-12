package ru.ildar.schoolpoint.common.exception;

/**
 * Thrown when a draft already exists for a published program.
 * Carries the existing draft ID so the client can redirect to it.
 */
public class DraftAlreadyExistsException extends BaseException {

    private final Long existingDraftId;

    public DraftAlreadyExistsException(Long existingDraftId, String message) {
        super(message, "PROGRAM_DRAFT_ALREADY_EXISTS");
        this.existingDraftId = existingDraftId;
    }

    public Long getExistingDraftId() {
        return existingDraftId;
    }
}
