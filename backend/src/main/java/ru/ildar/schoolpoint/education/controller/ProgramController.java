package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.service.ProgramService;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Slf4j
@Tag(name = "Programs", description = "Program management API")
public class ProgramController {

    private final ProgramService programService;
    private final ProgramStructureService programStructureService;

    @GetMapping
    @Operation(summary = "Search programs", description = "Searches and paginates non-deleted programs by title")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> search(
            @Parameter(description = "Search query") @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable
    ) {
        return programService.search(search, pageable);
    }

    @GetMapping("/by-education-system/{educationSystemId}")
    @Operation(summary = "Get programs by education system", description = "Returns non-deleted programs filtered by education system")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public Page<ProgramResponse> findByEducationSystem(
            @Parameter(description = "Education system identifier") @PathVariable Long educationSystemId,
            @ParameterObject Pageable pageable
    ) {
        return programService.findByEducationSystem(educationSystemId, pageable);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get program by ID", description = "Returns a non-deleted program by its identifier")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramResponse findById(
            @Parameter(description = "Program identifier") @PathVariable Long id
    ) {
        return programService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create program", description = "Creates a new education program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CREATE)")
    public ProgramResponse create(
            @Valid @RequestBody ProgramCreateRequest request,
            CurrentUser currentUser
    ) {
        return programService.create(request, currentUser.userId());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update program", description = "Updates mutable program properties. Archival status is checked.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramResponse update(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody ProgramUpdateRequest request,
            CurrentUser currentUser
    ) {
        return programService.update(id, request, currentUser.userId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete program", description = "Soft deletes a non-deleted program. Archived programs can be deleted.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DELETE)")
    public void delete(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        programService.delete(id, currentUser.userId());
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish program", description = "Publishes an active program and creates a new published version.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_ACTIVATE)")
    public ProgramResponse publish(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.publish(id, currentUser.userId());
    }

    @PostMapping("/{id}/draft")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create draft from published program",
            description = "Creates a working copy (Draft) of a published program for structural edits (ADR-014 Copy-on-Write).")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_CREATE)")
    public ProgramResponse createDraft(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.createDraft(id, currentUser.userId());
    }

    @PostMapping("/{id}/archive")
    @Operation(summary = "Archive program", description = "Archives an active program after validating business preconditions.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_DEACTIVATE)")
    public ProgramResponse archive(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.archive(id, currentUser.userId());
    }

    @PostMapping("/{id}/restore")
    @Operation(summary = "Restore program", description = "Restores an archived or soft-deleted program to active state.")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_RESTORE)")
    public ProgramResponse restore(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programService.restore(id, currentUser.userId());
    }

    @GetMapping("/{id}/grades")
    @Operation(summary = "Get program grades", description = "Returns grade levels assigned to the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public List<ProgramGradeResponse> getGrades(
            @Parameter(description = "Program identifier") @PathVariable Long id
    ) {
        return programService.getGrades(id);
    }

    @PutMapping("/{id}/grades")
    @Operation(summary = "Update program grades", description = "Replaces grade levels assigned to the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public List<ProgramGradeResponse> updateGrades(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody UpdateGradesRequest request,
            CurrentUser currentUser
    ) {
        return programService.updateGrades(id, request, currentUser.userId());
    }

    @GetMapping("/{id}/subjects")
    @Operation(summary = "Get program subjects", description = "Returns all subjects grouped by grade for the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public List<ProgramGradeSubjectResponse> getSubjects(
            @Parameter(description = "Program identifier") @PathVariable Long id
    ) {
        return programService.getSubjects(id);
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

    @GetMapping("/{id}/structure")
    @Operation(summary = "Get program structure", description = "Returns the full program structure: grades with their subjects")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramStructureResponse getStructure(
            @Parameter(description = "Program identifier") @PathVariable Long id
    ) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        log.info("[DIAG] ENTER getStructure programId={}, authorities={}", id,
            auth != null ? auth.getAuthorities() : "null");
        return programStructureService.getStructure(id);
    }

    @PostMapping("/{id}/grades")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add grade to program", description = "Assigns a grade level to the program structure")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramStructureResponse addGrade(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody AddGradeRequest request,
            CurrentUser currentUser
    ) {
        return programStructureService.addGrade(id, request.getGradeLevelId(), currentUser.userId());
    }

    @DeleteMapping("/{id}/grades/{programGradeId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove grade from program", description = "Soft deletes a grade from the program structure")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public void deleteGrade(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Parameter(description = "Program grade identifier") @PathVariable Long programGradeId,
            CurrentUser currentUser
    ) {
        programStructureService.deleteGrade(id, programGradeId, currentUser.userId());
    }

    @PutMapping("/{id}/grades/reorder")
    @Operation(summary = "Reorder grades within program", description = "Applies a new ordering of grades within the program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public ProgramStructureResponse reorderGrades(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody ReorderRequest request,
            CurrentUser currentUser
    ) {
        return programStructureService.reorderGrades(id, request, currentUser.userId());
    }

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

    @PostMapping("/{id}/structure/generate")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Generate program structure", description = "Mass creates grade-subject assignments for all combinations (grade × subject) and auto-creates curricula")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_EDIT)")
    public GenerateStructureResponse generateStructure(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            @Valid @RequestBody GenerateStructureRequest request,
            CurrentUser currentUser
    ) {
        return programStructureService.generateStructure(id, request, currentUser.userId());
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
