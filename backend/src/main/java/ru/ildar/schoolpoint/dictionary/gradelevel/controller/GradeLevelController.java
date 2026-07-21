package ru.ildar.schoolpoint.dictionary.gradelevel.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.service.GradeLevelService;

import java.util.List;

/**
 * Read-only controller for grade level dictionary data.
 *
 * <p>Grade levels are reference entities with a numeric level value (1–11)
 * used across the curriculum domain. All endpoints require the
 * {@code GRADE_LEVEL_VIEW} permission.
 */
@Tag(name = "Grade Levels", description = "API for retrieving grade levels")
@RestController
@RequestMapping("/api/v1/grade-levels")
@RequiredArgsConstructor
@Validated
@PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).GRADE_LEVEL_VIEW)")
public class GradeLevelController {

    private final GradeLevelService gradeLevelService;

    @Operation(summary = "Get all active grade levels",
               description = "Returns a list of all active grade levels sorted by level ascending")
    @ApiResponse(responseCode = "200", description = "List of active grade levels",
        content = @Content(array = @ArraySchema(schema = @Schema(implementation = GradeLevelResponse.class))))
    @GetMapping
    public List<GradeLevelResponse> getAll() {
        return gradeLevelService.getAllActive();
    }

    @Operation(summary = "Get grade level by ID",
               description = "Returns a single grade level by its primary key")
    @ApiResponse(responseCode = "200", description = "Grade level found",
        content = @Content(schema = @Schema(implementation = GradeLevelResponse.class)))
    @ApiResponse(responseCode = "404", description = "Grade level not found",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @GetMapping("/{id}")
    public GradeLevelResponse getById(
            @PathVariable
            @Parameter(description = "ID of the grade level", required = true)
            @Positive
            Long id
    ) {
        return gradeLevelService.getById(id);
    }

    @Operation(summary = "Get grade level by numeric level",
               description = "Returns a single grade level by its numeric value (e.g. 1, 2, 11)")
    @ApiResponse(responseCode = "200", description = "Grade level found",
        content = @Content(schema = @Schema(implementation = GradeLevelResponse.class)))
    @ApiResponse(responseCode = "404", description = "Grade level not found",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @GetMapping("/by-level/{level}")
    public GradeLevelResponse getByLevel(
            @PathVariable
            @Parameter(description = "Numeric grade level", required = true, example = "5")
            @Positive
            Integer level
    ) {
        return gradeLevelService.getByLevel(level);
    }
}
