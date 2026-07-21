package ru.ildar.schoolpoint.programs.curriculum.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectCreateRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectPatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectResponse;
import ru.ildar.schoolpoint.programs.curriculum.service.CurriculumGradeSubjectService;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Validated
public class ProgramCurriculumGradeSubjectController {

    private final CurriculumGradeSubjectService subjectService;

    // =============== Nested REST API (preferred) ===============

    @GetMapping("/api/v1/curriculum-grades/{curriculumGradeId}/subjects")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public List<CurriculumGradeSubjectResponse> getSubjectsByGrade(
            @PathVariable @Positive Long curriculumGradeId
    ) {
        return subjectService.findByCurriculumGradeId(curriculumGradeId);
    }

    @PostMapping("/api/v1/curriculum-grades/{curriculumGradeId}/subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_CREATE)")
    public CurriculumGradeSubjectResponse createSubject(
            @PathVariable @Positive Long curriculumGradeId,
            @RequestBody @Valid CurriculumGradeSubjectCreateRequest request,
            CurrentUser currentUser
    ) {
        return subjectService.createByGradeId(curriculumGradeId, request, currentUser);
    }

    @PatchMapping("/api/v1/curriculum-grades/{curriculumGradeId}/subjects/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumGradeSubjectResponse updateSubjectSortOrder(
            @PathVariable @Positive Long curriculumGradeId,
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumGradeSubjectPatchRequest request,
            CurrentUser currentUser
    ) {
        return subjectService.updateSortOrder(id, request, currentUser);
    }

    @DeleteMapping("/api/v1/curriculum-grades/{curriculumGradeId}/subjects/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_DELETE)")
    public void deleteSubject(
            @PathVariable @Positive Long curriculumGradeId,
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        subjectService.delete(id, currentUser);
    }

    @PostMapping("/api/v1/curriculum-grades/{curriculumGradeId}/subjects/{id}/archive")
    @ResponseStatus(HttpStatus.OK)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_ARCHIVE)")
    public CurriculumGradeSubjectResponse archiveSubject(
            @PathVariable @Positive Long curriculumGradeId,
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return subjectService.archive(id, currentUser);
    }

    @PostMapping("/api/v1/curriculum-grades/{curriculumGradeId}/subjects/{id}/restore")
    @ResponseStatus(HttpStatus.OK)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_RESTORE)")
    public CurriculumGradeSubjectResponse restoreSubject(
            @PathVariable @Positive Long curriculumGradeId,
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        return subjectService.restore(id, currentUser);
    }

    // =============== Legacy endpoints (deprecated) ===============

    @GetMapping("/api/v1/curriculum-grade-subjects/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public CurriculumGradeSubjectResponse getById(@PathVariable @Positive Long id) {
        return subjectService.findById(id);
    }

    @PostMapping("/api/v1/curriculum-grade-subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_CREATE)")
    public CurriculumGradeSubjectResponse create(
            @RequestBody @Valid CurriculumGradeSubjectRequest request,
            CurrentUser currentUser
    ) {
        return subjectService.create(request, currentUser);
    }

    @PatchMapping("/api/v1/curriculum-grade-subjects/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumGradeSubjectResponse updateSortOrder(
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumGradeSubjectPatchRequest request,
            CurrentUser currentUser
    ) {
        return subjectService.updateSortOrder(id, request, currentUser);
    }

    @DeleteMapping("/api/v1/curriculum-grade-subjects/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_DELETE)")
    public void delete(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        subjectService.delete(id, currentUser);
    }
}
