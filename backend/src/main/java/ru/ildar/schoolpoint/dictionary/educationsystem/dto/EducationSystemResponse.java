package ru.ildar.schoolpoint.dictionary.educationsystem.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Response DTO representing an education system reference.
 */
@Schema(description = "Education system reference data")
public record EducationSystemResponse(
    @Schema(description = "Unique identifier", example = "1")
    Long id,

    @Schema(
        description = "Unique immutable education system code",
        example = "RUSSIA"
    )
    String code,

    @Schema(
        description = "Display name",
        example = "Россия"
    )
    String name,

    @Schema(
        description = "Education system description",
        example = "Российская образовательная система"
    )
    String description,

    @Schema(
        description = "Whether the education system is active",
        example = "true"
    )
    boolean active
) {}
