package ru.ildar.schoolpoint.dictionary.learningarea.dto;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Subject reference (lightweight)")
public record SubjectRefResponse(
    @Schema(description = "Subject ID", example = "1")
    Long id,

    @Schema(description = "Subject code", example = "MATH-01")
    String code,

    @Schema(description = "Subject name", example = "Algebra")
    String name
) {
    public SubjectRefResponse(Long id, String name) {
        this(id, null, name);
    }
}
