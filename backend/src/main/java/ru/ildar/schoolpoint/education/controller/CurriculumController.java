package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.education.application.dto.CurriculumCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumRestoreRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.application.dto.CurriculumUpdateRequest;
import ru.ildar.schoolpoint.education.application.service.CurriculumService;

@RestController
@RequestMapping("/api/v1/curriculums")
@RequiredArgsConstructor
@Tag(name = "Curriculums", description = "Curriculum management API")
public class CurriculumController {

    private final CurriculumService curriculumService;

    @GetMapping
    @Operation(summary = "Search curriculums", description = "Search and paginate curriculums")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_VIEW)")
    public Page<CurriculumResponse> search(
            @Parameter(description = "Search query") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable
    ) {
        return curriculumService.search(search, pageable);
    }

    @GetMapping("/by-grade-subject/{gradeSubjectId}")
    @Operation(summary = "Get curriculums by grade subject", description = "Get curriculums filtered by grade subject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_VIEW)")
    public Page<CurriculumResponse> findByGradeSubject(
            @PathVariable Long gradeSubjectId,
            @ParameterObject Pageable pageable
    ) {
        return curriculumService.findByGradeSubject(gradeSubjectId, pageable);
    }

    @GetMapping("/by-program/{programId}")
    @Operation(summary = "Get curriculums by program", description = "Get curriculums filtered by program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_VIEW)")
    public Page<CurriculumResponse> findByProgram(
            @PathVariable Long programId,
            @ParameterObject Pageable pageable
    ) {
        return curriculumService.findByProgram(programId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get curriculum by ID", description = "Get curriculum details")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_VIEW)")
    public CurriculumResponse findById(@PathVariable Long id) {
        return curriculumService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create curriculum", description = "Create a new curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_CREATE)")
    public CurriculumResponse create(
            @Valid @RequestBody CurriculumCreateRequest request,
            CurrentUser currentUser
    ) {
        return curriculumService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update curriculum", description = "Update an existing curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_EDIT)")
    public CurriculumResponse update(
            @PathVariable Long id,
            @Valid @RequestBody CurriculumUpdateRequest request,
            CurrentUser currentUser
    ) {
        return curriculumService.update(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete curriculum", description = "Soft delete a curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_EDIT)")
    public void delete(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        curriculumService.delete(id, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish curriculum", description = "Publish a curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_PUBLISH)")
    public CurriculumResponse publish(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return curriculumService.publish(id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive curriculum", description = "Archive a curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_ARCHIVE)")
    public CurriculumResponse archive(
            @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return curriculumService.archive(id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @ResponseStatus(HttpStatus.OK)
    @Operation(summary = "Restore curriculum", description = "Restore a soft-deleted curriculum")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_RESTORE)")
    public CurriculumResponse restore(
            @PathVariable Long id,
            @RequestBody(required = false) CurriculumRestoreRequest request,
            CurrentUser currentUser
    ) {
        return curriculumService.restore(id, request, currentUser.userId());
    }
}
