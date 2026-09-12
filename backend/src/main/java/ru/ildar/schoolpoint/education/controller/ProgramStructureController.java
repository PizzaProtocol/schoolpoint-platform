package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.education.application.dto.GenerateStructureRequest;
import ru.ildar.schoolpoint.education.application.dto.GenerateStructureResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramStructureResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramStructureService;

@RestController
@RequestMapping("/api/v1/programs")
@RequiredArgsConstructor
@Tag(name = "Program Structures", description = "Program structure management API")
public class ProgramStructureController {

    private final ProgramStructureService programStructureService;

    @GetMapping("/{id}/structure")
    @Operation(summary = "Get program structure", description = "Returns the full program structure: grades with their subjects")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramStructureResponse getStructure(
            @Parameter(description = "Program identifier") @PathVariable Long id,
            CurrentUser currentUser
    ) {
        return programStructureService.getStructure(id, currentUser.userId());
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

}