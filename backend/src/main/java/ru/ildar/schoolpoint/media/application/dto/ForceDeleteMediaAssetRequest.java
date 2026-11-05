package ru.ildar.schoolpoint.media.application.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;

public record ForceDeleteMediaAssetRequest(
        @NotBlank(message = "Reason is mandatory")
        String reason,
        String comment
) {
    @AssertTrue(message = "Comment is mandatory when reason is 'OTHER'")
    public boolean isCommentValidForOther() {
        if ("OTHER".equalsIgnoreCase(reason) || "ДРУГОЕ".equalsIgnoreCase(reason)) {
            return comment != null && !comment.trim().isEmpty();
        }
        return true;
    }
}
