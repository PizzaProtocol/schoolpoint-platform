package ru.ildar.schoolpoint.dictionary.educationsystem.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import ru.ildar.schoolpoint.dictionary.educationsystem.model.EducationSystemReadiness;

@Schema(description = "Education system reference data")
public record EducationSystemResponse(
    @Schema(description = "Unique identifier", example = "1")
    Long id,

    @Schema(description = "Unique immutable education system code", example = "RUSSIA")
    String code,

    @Schema(description = "Display name", example = "Россия")
    String name,

    @Schema(description = "Education system description", example = "Российская образовательная система")
    String description,

    @Schema(description = "Whether the education system is active", example = "true")
    boolean active,

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Schema(description = "Aggregated statistics for this education system")
    EducationSystemStats stats,

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Schema(description = "Readiness status", example = "PARTIALLY_CONFIGURED")
    EducationSystemReadiness readiness
) {}
