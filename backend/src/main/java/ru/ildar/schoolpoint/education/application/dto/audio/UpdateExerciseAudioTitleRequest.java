package ru.ildar.schoolpoint.education.application.dto.audio;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request to update only the display title of an Exercise audio document.
 * Does not affect MediaAsset, sort order or exercise linkage.
 */
public record UpdateExerciseAudioTitleRequest(
        @NotBlank(message = "title must not be blank")
        @Size(max = 255, message = "title must be at most 255 characters")
        String title
) {
}
