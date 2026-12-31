package ru.ildar.schoolpoint.media.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request to import an existing AUDIO asset into a lesson.
 * <p>
 * The asset is addressed by its server-generated storage key (UUID). Title is
 * optional; when omitted the original filename is used as the display title.
 */
public record ImportLessonAudioRequest(
        @NotBlank(message = "assetStorageKey must not be blank")
        String assetStorageKey,

        @Size(max = 255, message = "title must be at most 255 characters")
        String title
) {
}
