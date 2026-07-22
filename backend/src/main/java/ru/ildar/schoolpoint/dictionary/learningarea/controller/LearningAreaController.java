package ru.ildar.schoolpoint.dictionary.learningarea.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.*;
import ru.ildar.schoolpoint.dictionary.learningarea.service.LearningAreaService;

import java.util.List;

@Tag(name = "Learning Areas", description = """
        API for managing learning areas.
        Provides CRUD operations, statistics, and detailed views with related subjects.
        """)
@RestController
@RequestMapping("/api/v1/learning-areas")
@RequiredArgsConstructor
@Validated
public class LearningAreaController {

    private final LearningAreaService learningAreaService;

    @Operation(summary = "Get all learning areas",
               description = "Returns all active learning areas sorted by sort order. " +
                             "Each response includes the number of subjects assigned to the learning area. " +
                             "Optionally filter by educationSystemId or educationSystemCode, but not both.")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = LearningAreaResponse.class)))
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_VIEW)")
    public List<LearningAreaResponse> getAll(
            @RequestParam(required = false)
            @Parameter(description = "Filter by education system ID")
            Long educationSystemId,
            @RequestParam(required = false)
            @Parameter(description = "Filter by education system code (e.g. RUSSIA)")
            String educationSystemCode) {
        if (educationSystemId != null && educationSystemCode != null) {
            throw new BusinessException("Specify either educationSystemId or educationSystemCode, but not both.");
        }
        if (educationSystemId != null) {
            return learningAreaService.getAllActive(educationSystemId);
        }
        if (educationSystemCode != null) {
            return learningAreaService.getAllActive(educationSystemCode);
        }
        return learningAreaService.getAllActive();
    }

    @Operation(summary = "Get active learning areas",
               description = "Returns a list of all active learning areas sorted by sort order")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = LearningAreaResponse.class)))
    @GetMapping("/active")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_VIEW)")
    public List<LearningAreaResponse> getActive() {
        return learningAreaService.getAllActive();
    }

    @Operation(summary = "Get learning area by ID",
               description = "Returns a detailed view of a learning area including its subjects count " +
                             "and the list of subjects assigned to it.")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = LearningAreaDetailResponse.class)))
    @ApiResponse(responseCode = "404", description = "Learning area not found")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_VIEW)")
    public LearningAreaDetailResponse getById(
            @PathVariable
            @Parameter(description = "ID of the learning area to retrieve", required = true, example = "1")
            @Positive
            Long id) {
        return learningAreaService.getById(id);
    }

    @Operation(summary = "Get learning area statistics",
               description = "Returns aggregate statistics about learning areas: total, active/inactive counts, " +
                             "total subjects across all learning areas, and number of unused learning areas " +
                             "(areas with no subjects attached).")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = LearningAreaStatisticsResponse.class)))
    @GetMapping("/statistics")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_VIEW)")
    public LearningAreaStatisticsResponse getStatistics() {
        return learningAreaService.getStatistics();
    }

    @Operation(summary = "Create a new learning area",
               description = "Creates a new learning area with the provided data")
    @ApiResponse(responseCode = "201", description = "Learning area created successfully",
                 content = @Content(schema = @Schema(implementation = LearningAreaResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error or duplicate learning area")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_MANAGE)")
    public LearningAreaResponse create(
            @RequestBody @Valid LearningAreaCreateRequest request) {
        return learningAreaService.create(request);
    }

    @Operation(summary = "Update an existing learning area",
               description = "Updates an existing learning area with the provided data (full update)")
    @ApiResponse(responseCode = "200", description = "Learning area updated successfully",
                 content = @Content(schema = @Schema(implementation = LearningAreaResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error or duplicate learning area")
    @ApiResponse(responseCode = "404", description = "Learning area not found")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_MANAGE)")
    public LearningAreaResponse update(
            @PathVariable
            @Parameter(description = "ID of the learning area to update", required = true, example = "1")
            @Positive
            Long id,
            @RequestBody(required = true) @Valid LearningAreaUpdateRequest request) {
        return learningAreaService.update(id, request);
    }

    @Operation(summary = "Partially update a learning area",
               description = "Updates an existing learning area with the provided data")
    @ApiResponse(responseCode = "200", description = "Learning area updated successfully",
                 content = @Content(schema = @Schema(implementation = LearningAreaResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error")
    @ApiResponse(responseCode = "404", description = "Learning area not found")
    @PatchMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_MANAGE)")
    public LearningAreaResponse partialUpdate(
            @PathVariable
            @Parameter(description = "ID of the learning area to update", required = true, example = "1")
            @Positive
            Long id,
            @RequestBody @Valid PatchLearningAreaRequest request) {
        return learningAreaService.partialUpdate(id, request);
    }

    @Operation(summary = "Delete a learning area",
               description = "Deletes a learning area by its ID")
    @ApiResponse(responseCode = "204", description = "Learning area deleted successfully")
    @ApiResponse(responseCode = "404", description = "Learning area not found")
    @ApiResponse(responseCode = "400", description = "Learning area is used in subjects and cannot be deleted")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).LEARNING_AREA_MANAGE)")
    public void delete(
            @PathVariable
            @Parameter(description = "ID of the learning area to delete", required = true, example = "1")
            @Positive
            Long id) {
        learningAreaService.delete(id);
    }
}
