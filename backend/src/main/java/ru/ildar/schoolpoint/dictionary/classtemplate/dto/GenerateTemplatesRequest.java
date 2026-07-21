package ru.ildar.schoolpoint.dictionary.classtemplate.dto;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record GenerateTemplatesRequest(
        @NotEmpty List<Long> gradeLevelIds,
        @NotEmpty List<Long> classLetterIds
) {
}
