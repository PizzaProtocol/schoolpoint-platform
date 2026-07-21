package ru.ildar.schoolpoint.dictionary.classletter.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateClassLetterRequest(
        @NotBlank @Size(min = 1, max = 10) String code,
        @NotBlank @Size(min = 1, max = 50) String name,
        int sortOrder
) {
}
