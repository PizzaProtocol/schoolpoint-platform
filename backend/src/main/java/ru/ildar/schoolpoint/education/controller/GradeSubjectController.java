package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.authorization.security.annotation.CanViewGradeSubject;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.service.GradeSubjectService;

/**
 * @deprecated Legacy read-only API for {@code GradeSubject}.
 * GradeSubject is legacy data kept for backward compatibility only.
 * All write operations are forbidden.
 */
@Deprecated(forRemoval = true)
@Tag(name = "GradeSubjects", description = "Legacy read-only grade subject API")
@RestController
@RequestMapping("/api/v1/grade-subjects")
@RequiredArgsConstructor
@Validated
public class GradeSubjectController {

    private final GradeSubjectService gradeSubjectService;

    @CanViewGradeSubject
    @GetMapping
    @Operation(summary = "Search grade subjects",
               description = "Paginated search across grade subjects with optional text query")
    @ApiResponse(responseCode = "200", description = "Paginated list of grade subjects",
        content = @Content(schema = @Schema(implementation = Page.class)))
    public Page<GradeSubjectResponse> search(
            @RequestParam(required = false)
            @Parameter(description = "Optional search query (matches title, code, program, subject, grade)", example = "mathematics")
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
}
