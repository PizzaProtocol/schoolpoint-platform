package ru.ildar.schoolpoint.programs.curriculum.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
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
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumPatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumResponse;
import ru.ildar.schoolpoint.programs.curriculum.service.ProgramCurriculumService;

import java.util.List;

@RestController
@RequiredArgsConstructor
@Validated
public class ProgramCurriculumController {

    private final ProgramCurriculumService programCurriculumService;

    @GetMapping("/api/v1/curricula")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public Page<CurriculumResponse> getAll(
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return programCurriculumService.findAll(pageable);
    }

    @GetMapping("/api/v1/curricula/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public CurriculumResponse getById(@PathVariable @Positive Long id) {
        return programCurriculumService.findById(id);
    }

    @PostMapping("/api/v1/curricula")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_CREATE)")
    public CurriculumResponse create(
            @RequestBody @Valid CurriculumRequest request,
            CurrentUser currentUser
    ) {
        return programCurriculumService.create(request.programId(), request, currentUser);
    }

    @PostMapping("/api/v1/programs/{programId}/curricula")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_CREATE)")
    public CurriculumResponse createByProgram(
            @PathVariable @Positive Long programId,
            @RequestBody @Valid CurriculumRequest request,
            CurrentUser currentUser
    ) {
        return programCurriculumService.create(programId, request, currentUser);
    }

    @PutMapping("/api/v1/curricula/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumResponse update(
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumRequest request,
            CurrentUser currentUser
    ) {
        return programCurriculumService.update(id, request, currentUser);
    }

    @PatchMapping("/api/v1/curricula/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_EDIT)")
    public CurriculumResponse patch(
            @PathVariable @Positive Long id,
            @RequestBody @Valid CurriculumPatchRequest request,
            CurrentUser currentUser
    ) {
        return programCurriculumService.patch(id, request, currentUser);
    }

    @DeleteMapping("/api/v1/curricula/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_DELETE)")
    public void delete(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        programCurriculumService.delete(id, currentUser);
    }

    @GetMapping("/api/v1/programs/{programId}/curricula")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CURRICULUM_VIEW)")
    public List<CurriculumResponse> getCurriculaByProgram(
            @PathVariable @Positive Long programId
    ) {
        return programCurriculumService.findByProgramId(programId);
    }
}
