package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.service.ProgramService;

@RestController
@RequestMapping("/api/v1/program-grade-subjects")
@RequiredArgsConstructor
@Tag(name = "Program Grade Subjects", description = "Program grade subject management API")
public class ProgramGradeSubjectController {

    private final ProgramService programService;

    @GetMapping("/{id}")
    @Operation(summary = "Get program grade subject by ID", description = "Returns a specific subject assignment in a program")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    public ProgramGradeSubjectResponse getById(
            @PathVariable Long id
    ) {
        return programService.getSubject(id);
    }
}
