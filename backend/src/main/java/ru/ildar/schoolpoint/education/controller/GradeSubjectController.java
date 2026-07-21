package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.annotation.CanCreateGradeSubject;
import ru.ildar.schoolpoint.authorization.security.annotation.CanDeleteGradeSubject;
import ru.ildar.schoolpoint.authorization.security.annotation.CanEditGradeSubject;
import ru.ildar.schoolpoint.authorization.security.annotation.CanViewGradeSubject;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.GradeSubjectService;

/**
 * REST controller for managing grade subjects — the binding between a grade,
 * a subject, and a program.
 *
 * <p>Supports full CRUD with soft delete, paginated search, and filtering
 * by program. All mutations record the acting user via {@code CurrentUser}.
 */
@Tag(name = "GradeSubjects", description = "Grade subject management API")
@RestController
@RequestMapping("/api/v1/grade-subjects")
@RequiredArgsConstructor
@Validated
public class GradeSubjectController {

    private final GradeSubjectService gradeSubjectService;

    @CanViewGradeSubject
    @GetMapping
    @Operation(summary = "Search grade subjects",
               description = "Paginated search across all grade subjects with optional text query")
    @ApiResponse(responseCode = "200", description = "Paginated list of grade subjects",
        content = @Content(schema = @Schema(implementation = Page.class)))
    public Page<GradeSubjectResponse> search(
            @RequestParam(required = false)
            @Parameter(description = "Optional search query (matches title, code)", example = "mathematics")
            String search,
            @ParameterObject
            @Parameter(description = "Pagination and sorting parameters")
            Pageable pageable
    ) {
        return gradeSubjectService.search(search, pageable);
    }

    @CanViewGradeSubject
    @GetMapping("/by-program/{programId}")
    @Operation(summary = "Get grade subjects by program",
               description = "Paginated list of grade subjects filtered by program ID")
    @ApiResponse(responseCode = "200", description = "Paginated list of grade subjects for the program",
        content = @Content(schema = @Schema(implementation = Page.class)))
    public Page<GradeSubjectResponse> findByProgram(
            @PathVariable
            @Parameter(description = "Program ID to filter by", required = true, example = "1")
            @Positive
            Long programId,
            @ParameterObject
            @Parameter(description = "Pagination and sorting parameters")
            Pageable pageable
    ) {
        return gradeSubjectService.findByProgram(programId, pageable);
    }

    @CanViewGradeSubject
    @GetMapping("/{id}")
    @Operation(summary = "Get grade subject by ID", description = "Returns a single grade subject by its primary key")
    @ApiResponse(responseCode = "200", description = "Grade subject found",
        content = @Content(schema = @Schema(implementation = GradeSubjectResponse.class)))
    @ApiResponse(responseCode = "404", description = "Grade subject not found",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    public GradeSubjectResponse findById(
            @PathVariable
            @Parameter(description = "Grade subject ID", required = true, example = "42")
            @Positive
            Long id
    ) {
        return gradeSubjectService.findById(id);
    }

    @CanCreateGradeSubject
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create grade subject", description = "Creates a new grade subject")
    @ApiResponse(responseCode = "201", description = "Grade subject created",
        content = @Content(schema = @Schema(implementation = GradeSubjectResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "409", description = "Conflict — duplicate or constraint violation",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    public GradeSubjectResponse create(
            @Valid @RequestBody GradeSubjectCreateRequest request,
            CurrentUser currentUser
    ) {
        return gradeSubjectService.create(request, currentUser.userId());
    }

    @CanEditGradeSubject
    @PutMapping("/{id}")
    @Operation(summary = "Update grade subject", description = "Updates an existing grade subject")
    @ApiResponse(responseCode = "200", description = "Grade subject updated",
        content = @Content(schema = @Schema(implementation = GradeSubjectResponse.class)))
    @ApiResponse(responseCode = "400", description = "Validation error",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    @ApiResponse(responseCode = "404", description = "Grade subject not found",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    public GradeSubjectResponse update(
            @PathVariable
            @Parameter(description = "Grade subject ID", required = true, example = "42")
            @Positive
            Long id,
            @Valid @RequestBody GradeSubjectUpdateRequest request,
            CurrentUser currentUser
    ) {
        return gradeSubjectService.update(id, request, currentUser.userId());
    }

    @CanDeleteGradeSubject
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete grade subject", description = "Soft-deletes a grade subject")
    @ApiResponse(responseCode = "204", description = "Grade subject deleted (no content)")
    @ApiResponse(responseCode = "404", description = "Grade subject not found",
        content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
    public void delete(
            @PathVariable
            @Parameter(description = "Grade subject ID", required = true, example = "42")
            @Positive
            Long id,
            CurrentUser currentUser
    ) {
        gradeSubjectService.delete(id, currentUser.userId());
    }
}
