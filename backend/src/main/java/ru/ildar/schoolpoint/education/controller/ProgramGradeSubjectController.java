package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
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
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramGradeSubjectService;

@RestController
@RequestMapping("/api/v1/program-grade-subjects")
@RequiredArgsConstructor
@Tag(name = "Program Grade Subjects", description = "Program grade subject management API")
public class ProgramGradeSubjectController {

    private static final int DEFAULT_PAGE_SIZE = 20;

    private final ProgramGradeSubjectService programGradeSubjectService;

    @GetMapping
    @Operation(summary = "Search program grade subjects", description = "Returns a paged list of subject assignments filtered by program, program grade, grade level, subject or active status")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_VIEW)")
    public Page<ProgramGradeSubjectResponse> search(
            @RequestParam(required = false) Long programId,
            @RequestParam(required = false) Long programGradeId,
            @RequestParam(required = false) Long gradeLevelId,
            @RequestParam(required = false) Long subjectId,
            @RequestParam(required = false) Boolean isActive,
            @ParameterObject @PageableDefault(size = DEFAULT_PAGE_SIZE) Pageable pageable,
            CurrentUser currentUser
    ) {
        return programGradeSubjectService.search(
                programId, programGradeId, gradeLevelId, subjectId, isActive,
                pageable, currentUser.userId());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get program grade subject by ID",
            description = "Returns a specific subject assignment in a program with lessonsActualTotal "
                    + "(non-deleted DRAFT and PUBLISHED lessons of non-deleted topics; ARCHIVED excluded) "
                    + "and lessonsPlannedTotal aggregates calculated for the current user")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_VIEW)")
    public ProgramGradeSubjectResponse getById(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programGradeSubjectService.getById(id, currentUser.userId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create program grade subject", description = "Assigns a subject to a program grade and auto-creates the related curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_CREATE)")
    public ProgramGradeSubjectResponse create(
            @Valid @RequestBody ProgramGradeSubjectCreateRequest request,
            CurrentUser currentUser
    ) {
        return programGradeSubjectService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update program grade subject", description = "Updates sort order and active status of a subject assignment")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_EDIT)")
    public ProgramGradeSubjectResponse update(
            @PathVariable Long id,
            @Valid @RequestBody ProgramGradeSubjectUpdateRequest request,
            CurrentUser currentUser
    ) {
        return programGradeSubjectService.update(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete program grade subject", description = "Deletes a subject assignment together with its empty curriculum. Fails if the curriculum has content")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_DELETE)")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        programGradeSubjectService.delete(id, currentUser.userId());
    }
}
