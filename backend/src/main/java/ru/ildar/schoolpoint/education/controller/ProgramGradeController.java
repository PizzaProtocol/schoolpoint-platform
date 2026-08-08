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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.AddGradeRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramStructureResponse;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.dto.UpdateGradesRequest;
import ru.ildar.schoolpoint.education.application.service.ProgramService;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Tag(name = "Program Grades", description = "Program grade management API")
public class ProgramGradeController {

    private final ProgramService programService;
    private final ProgramStructureService programStructureService;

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

}