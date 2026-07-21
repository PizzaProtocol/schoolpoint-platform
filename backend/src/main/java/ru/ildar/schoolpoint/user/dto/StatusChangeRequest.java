package ru.ildar.schoolpoint.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record StatusChangeRequest(
    @NotBlank @Size(max = 500) String reason
) {}
