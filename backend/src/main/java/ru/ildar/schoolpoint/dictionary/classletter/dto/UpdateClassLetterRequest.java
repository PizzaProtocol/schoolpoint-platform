package ru.ildar.schoolpoint.dictionary.classletter.dto;

import jakarta.validation.constraints.Size;

public record UpdateClassLetterRequest(
        @Size(min = 1, max = 50) String name,
        Integer sortOrder
) {
}
