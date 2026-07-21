package ru.ildar.schoolpoint.dictionary.learningarea.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

@Schema(description = "Learning area response with statistics")
@JsonInclude(JsonInclude.Include.NON_NULL)
public record LearningAreaResponse(
    @Schema(description = "Unique identifier", example = "1")
    Long id,

    @Schema(description = "Unique code", example = "stem")
    String code,

    @Schema(description = "Localized name", example = "STEM")
    String name,

    @Schema(description = "Localized description", example = "Science, Technology, Engineering and Mathematics")
    String description,

    @Schema(description = "Icon name", example = "science")
    String icon,

    @Schema(description = "Color hex", example = "#4CAF50")
    String color,

    @Schema(description = "Sort order", example = "10")
    Integer sortOrder,

    @Schema(description = "Whether the learning area is active")
    Boolean active,

    @Schema(description = "Number of subjects in this learning area", example = "5")
    Integer subjectsCount,

    @Schema(description = "Creation timestamp")
    Instant createdAt,

    @Schema(description = "Last update timestamp")
    Instant updatedAt,

    @Schema(description = "ID of the user who created this entity")
    Long createdBy,

    @Schema(description = "Display name of the creator")
    String createdByName,

    @Schema(description = "ID of the user who last updated this entity")
    Long updatedBy,

    @Schema(description = "Display name of the last updater")
    String updatedByName
) {
    public LearningAreaResponse(Long id, String code, String name, String description,
                                String icon, String color, Integer sortOrder, Boolean active) {
        this(id, code, name, description, icon, color, sortOrder, active, null, null, null, null, null, null, null);
    }
}
