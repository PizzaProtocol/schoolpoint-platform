package ru.ildar.schoolpoint.programs.controller;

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
import ru.ildar.schoolpoint.programs.dto.ProgramPatchRequest;
import ru.ildar.schoolpoint.programs.dto.ProgramRequest;
import ru.ildar.schoolpoint.programs.dto.ProgramResponse;
import ru.ildar.schoolpoint.programs.service.ProgramService;

@RestController
@RequiredArgsConstructor
@Validated
public class ProgramController {

    private final ProgramService programService;

    @GetMapping("/api/v1/programs")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> getAll(
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return programService.findAll(pageable);
    }

    @GetMapping("/api/v1/programs/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramResponse getById(@PathVariable @Positive Long id) {
        return programService.findById(id);
    }

    @PostMapping("/api/v1/programs")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CREATE)")
    public ProgramResponse create(
            @RequestBody @Valid ProgramRequest request,
            CurrentUser currentUser
    ) {
        return programService.create(request, currentUser);
    }

    @PutMapping("/api/v1/programs/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramResponse update(
            @PathVariable @Positive Long id,
            @RequestBody @Valid ProgramRequest request,
            CurrentUser currentUser
    ) {
        return programService.update(id, request, currentUser);
    }

    @PatchMapping("/api/v1/programs/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramResponse patch(
            @PathVariable @Positive Long id,
            @RequestBody @Valid ProgramPatchRequest request,
            CurrentUser currentUser
    ) {
        return programService.patch(id, request, currentUser);
    }

    @DeleteMapping("/api/v1/programs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DELETE)")
    public void delete(
            @PathVariable @Positive Long id,
            CurrentUser currentUser
    ) {
        programService.delete(id, currentUser);
    }
}
