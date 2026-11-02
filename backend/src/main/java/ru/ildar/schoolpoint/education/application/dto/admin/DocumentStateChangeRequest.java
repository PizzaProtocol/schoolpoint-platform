package ru.ildar.schoolpoint.education.application.dto.admin;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record DocumentStateChangeRequest(
        @NotNull(message = "Reason is required")
        DocumentChangeReason reason,

        @Size(max = 1000, message = "Explanation must not exceed 1000 characters")
        String explanation
) {
    public enum DocumentChangeReason {
        INCORRECT_UPLOAD,
        DUPLICATE,
        IRRELEVANT,
        OTHER
    }

    @AssertTrue(message = "Explanation is required and must not be blank when reason is OTHER")
    public boolean isExplanationValidForOther() {
        if (reason == DocumentChangeReason.OTHER) {
            return explanation != null && !explanation.isBlank();
        }
        return true;
    }
}
