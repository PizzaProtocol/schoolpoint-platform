package ru.ildar.schoolpoint.subjects.controller;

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
import ru.ildar.schoolpoint.subjects.dto.*;
import ru.ildar.schoolpoint.subjects.service.SubjectTypeService;

import java.util.List;

@Tag(name = "Subject Types", description = "API for managing subject types")
@RestController
@RequestMapping("/api/v1/subject-types")
@RequiredArgsConstructor
@Validated
public class SubjectTypeController {

    private final SubjectTypeService subjectTypeService;

    @Operation(summary = "Get all active subject types", description = "Returns a list of all active subject types sorted by sort order. Optionally filter by educationSystemId or educationSystemCode.")
    @ApiResponse(responseCode = "200", description = "Successful retrieval", content = @Content(schema = @Schema(implementation = SubjectTypeResponse.class)))
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_TYPE_VIEW)")
    public List<SubjectTypeResponse> getAll(
            @RequestParam(required = false)
            @Parameter(description = "Filter by education system ID")
            Long educationSystemId,
            @RequestParam(required = false)
            @Parameter(description = "Filter by education system code (e.g. RUSSIA)")
            String educationSystemCode) {
        if (educationSystemId != null) {
            return subjectTypeService.getAllActive(educationSystemId);
        }
        if (educationSystemCode != null) {
            return subjectTypeService.getAllActive(educationSystemCode);
        }
        return subjectTypeService.getAllActive();
    }

    @Operation(summary = "Get subject type by ID", description = "Returns a subject type by its ID")
    @ApiResponse(responseCode = "200", description = "Successful retrieval", content = @Content(schema = @Schema(implementation = SubjectTypeResponse.class)))
    @ApiResponse(responseCode = "404", description = "Subject type not found")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_TYPE_VIEW)")
    public SubjectTypeResponse getById(@PathVariable @Parameter(description = "ID of the subject type to retrieve", required = true) @Positive Long id) {
        return subjectTypeService.getById(id);
    }

    @Operation(summary = "Create a new subject type", description = "Creates a new subject type with the provided data")
    @ApiResponse(responseCode = "201", description = "Subject type created successfully", content = @Content(schema = @Schema(implementation = SubjectTypeResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error or duplicate subject type")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_TYPE_MANAGE)")
    public SubjectTypeResponse create(
            @RequestBody @Valid CreateSubjectTypeRequest request
    ) {
        return subjectTypeService.create(request);
    }

    @Operation(summary = "Update an existing subject type", description = "Updates an existing subject type with the provided data (full update)")
    @ApiResponse(responseCode = "200", description = "Subject type updated successfully", content = @Content(schema = @Schema(implementation = SubjectTypeResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error or duplicate subject type")
    @ApiResponse(responseCode = "404", description = "Subject type not found")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_TYPE_MANAGE)")
    public SubjectTypeResponse update(
            @PathVariable @Parameter(description = "ID of the subject type to update", required = true) @Positive Long id,
            @RequestBody(required = true) @Valid UpdateSubjectTypeRequest request
    ) {
        return subjectTypeService.update(id, request);
    }

    @Operation(summary = "Delete a subject type", description = "Deletes a subject type by its ID")
    @ApiResponse(responseCode = "204", description = "Subject type deleted successfully")
    @ApiResponse(responseCode = "404", description = "Subject type not found")
    @ApiResponse(responseCode = "409", description = "Subject type is used in subjects and cannot be deleted")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_TYPE_MANAGE)")
    public void delete(@PathVariable @Parameter(description = "ID of the subject type to delete", required = true) @Positive Long id) {
        subjectTypeService.delete(id);
    }

    @Operation(summary = "Partially update an existing subject type", description = "Updates an existing subject type with the provided data")
    @ApiResponse(responseCode = "200", description = "Subject type updated successfully", content = @Content(schema = @Schema(implementation = SubjectTypeResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error")
    @ApiResponse(responseCode = "404", description = "Subject type not found")
    @PatchMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SUBJECT_TYPE_MANAGE)")
    public SubjectTypeResponse partialUpdate(
            @PathVariable @Parameter(description = "ID of the subject type to update", required = true) @Positive Long id,
            @RequestBody @Valid PatchSubjectTypeRequest request
    ) {
        return subjectTypeService.partialUpdate(id, request);
    }
}
