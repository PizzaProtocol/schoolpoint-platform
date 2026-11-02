package ru.ildar.schoolpoint.education.application.dto.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AdminDocumentSoftDeleteRequest(
        @NotBlank(message = "Reason is required")
        @Size(max = 500, message = "Reason must be at most 500 characters")
        String reason,

        @Size(max = 2000, message = "Explanation must be at most 2000 characters")
        String explanation
) {}
