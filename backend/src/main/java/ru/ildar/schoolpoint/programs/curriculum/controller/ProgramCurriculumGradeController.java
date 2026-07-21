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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import lombok.extern.slf4j.Slf4j;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradePatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeResponse;
import ru.ildar.schoolpoint.programs.curriculum.service.CurriculumGradeService;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Validated
@Slf4j
public class ProgramCurriculumGradeController {

    private final CurriculumGradeService gradeService;

    @GetMapping("/api/v1/curriculum-grades/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public CurriculumGradeResponse getById(@PathVariable @Positive Long id) {
        return gradeService.findById(id);
    }

    @PostMapping("/api/v1/curriculum-grades")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_CREATE)")
    public CurriculumGradeResponse create(
            @RequestBody @Valid CurriculumGradeRequest request,
            CurrentUser currentUser
    ) {
        return gradeService.create(request, currentUser);
    }

    @PutMapping("/api/v1/curriculum-grades/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumGradeResponse update(
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumGradeRequest request,
            CurrentUser currentUser
    ) {
        return gradeService.update(id, request, currentUser);
    }

    @PatchMapping("/api/v1/curriculum-grades/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumGradeResponse patch(
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumGradePatchRequest request,
            CurrentUser currentUser
    ) {
        return gradeService.patch(id, request, currentUser);
    }

    @DeleteMapping("/api/v1/curriculum-grades/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_DELETE)")
    public void delete(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        gradeService.delete(id, currentUser);
    }

    @GetMapping("/api/v1/curricula/{curriculumId}/grades")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public List<CurriculumGradeResponse> getGradesByCurriculum(
            @PathVariable @Positive Long curriculumId
    ) {
        log.debug("Loading grades for curriculumId={}", curriculumId);
        List<CurriculumGradeResponse> response = gradeService.findByCurriculumId(curriculumId);
        log.debug("Loaded {} grades for curriculumId={}", response.size(), curriculumId);
        return response;
    }
}
