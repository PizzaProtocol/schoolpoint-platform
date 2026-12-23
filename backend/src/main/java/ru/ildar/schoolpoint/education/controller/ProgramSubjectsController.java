package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.AddSubjectRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Tag(name = "Program Subjects", description = "Program subject management API")
public class ProgramSubjectsController {

    private final ProgramService programService;

    @GetMapping("/{id}/subjects")
    @Operation(summary = "Get program subjects", description = "Returns all subjects grouped by grade for the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public List<ProgramGradeSubjectResponse> getSubjects(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.getSubjects(id, currentUser.userId());
    }

    @PostMapping("/{id}/subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add subject to program", description = "Adds a subject to one or more grade levels in the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public List<ProgramGradeSubjectResponse> addSubject(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody AddSubjectRequest request,
            CurrentUser currentUser
    ) {
        return programService.addSubject(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}/subjects/{subjectId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove subject from program", description = "Soft deletes a subject from the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public void deleteSubject(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Parameter(description = "Subject identifier") @PathVariable Long subjectId,
            CurrentUser currentUser
    ) {
        programService.deleteSubject(id, subjectId, currentUser.userId());
    }

}