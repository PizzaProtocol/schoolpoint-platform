package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.AddGradeSubjectRequest;
import ru.ildar.schoolpoint.education.application.dto.CopySubjectsRequest;
import ru.ildar.schoolpoint.education.application.dto.CopySubjectsResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramStructureResponse;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Tag(name = "Program Structure Grade Subjects", description = "Program grade subject management API")
public class ProgramGradeSubjectsController {

    private final ProgramStructureService programStructureService;

    @PostMapping("/{id}/grades/{gradeLevelId}/subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add subject to grade", description = "Assigns a subject to a grade level of the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramStructureResponse addSubjectToGrade(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Parameter(description = "Grade level identifier") @PathVariable Long gradeLevelId,
            @Valid @RequestBody AddGradeSubjectRequest request,
            CurrentUser currentUser
    ) {
        return programStructureService.addSubjectToGrade(id, gradeLevelId, request.getSubjectId(), currentUser.userId());
    }

    @DeleteMapping("/{id}/grades/{gradeLevelId}/subjects/{subjectId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove subject from grade", description = "Soft deletes a subject assignment within a grade of the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public void removeSubjectFromGrade(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Parameter(description = "Grade level identifier") @PathVariable Long gradeLevelId,
            @Parameter(description = "Subject identifier") @PathVariable Long subjectId,
            CurrentUser currentUser
    ) {
        programStructureService.removeSubjectFromGrade(id, gradeLevelId, subjectId, currentUser.userId());
    }

    @PutMapping("/{id}/grades/{gradeLevelId}/subjects/reorder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Reorder subjects in grade", description = "Applies a new ordering of subjects within a grade")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public void reorderGradeSubjects(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Parameter(description = "Grade level identifier") @PathVariable Long gradeLevelId,
            @RequestBody ReorderRequest request,
            CurrentUser currentUser
    ) {
        programStructureService.reorderSubjects(id, gradeLevelId, request, currentUser.userId());
    }

    @PostMapping("/{id}/grades/copy-subjects")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Copy subjects to grades", description = "Copies all subjects from a source grade to one or more target grades within the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public CopySubjectsResponse copySubjectsToGrades(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody CopySubjectsRequest request,
            CurrentUser currentUser
    ) {
        return programStructureService.copySubjectsToGrades(id, request, currentUser.userId());
    }

}