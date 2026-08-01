package ru.ildar.schoolpoint.content.context.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.content.context.dto.GradeContextResponse;
import ru.ildar.schoolpoint.content.context.dto.ProgramContextResponse;
import ru.ildar.schoolpoint.content.context.dto.SubjectContextResponse;
import ru.ildar.schoolpoint.content.context.service.AcademicContextQueryService;

import java.util.List;

@RestController
@RequestMapping("/api/content/context")
@RequiredArgsConstructor
@Tag(name = "Academic Context", description = "API for accessing academic context data used by Content Studio")
public class AcademicContextController {

    private final AcademicContextQueryService contextQueryService;

    @GetMapping("/programs")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).PROGRAM_VIEW)")
    @Operation(summary = "Get all programs", description = "Returns list of all available education programs")
    public List<ProgramContextResponse> getPrograms() {
        return contextQueryService.findPrograms();
    }

    @GetMapping("/programs/{programId}/subjects")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_VIEW)")
    @Operation(summary = "Get subjects of a program",
            description = "Returns subjects that belong to the specified program")
    public List<SubjectContextResponse> getSubjects(@PathVariable Long programId) {
        return contextQueryService.findSubjects(programId);
    }

    @GetMapping("/programs/{programId}/subjects/{subjectId}/grades")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_VIEW)")
    @Operation(summary = "Get grades for a subject in a program",
            description = "Returns grade levels for which the subject exists within the specified program")
    public List<GradeContextResponse> getGrades(@PathVariable Long programId, @PathVariable Long subjectId) {
        return contextQueryService.findGrades(programId, subjectId);
    }

    @GetMapping("/programs/{programId}/grades")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_VIEW)")
    @Operation(summary = "Get grades for a program",
            description = "Returns all grade levels that have subjects assigned in the specified program")
    public List<GradeContextResponse> getGradesByProgram(@PathVariable Long programId) {
        return contextQueryService.findGradesByProgram(programId);
    }

    @GetMapping("/programs/{programId}/grades/{gradeId}/subjects")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_GRADE_SUBJECT_VIEW)")
    @Operation(summary = "Get subjects for a grade in a program",
            description = "Returns subjects assigned to the specified grade level within the program")
    public List<SubjectContextResponse> getSubjectsByGrade(
            @PathVariable Long programId,
            @PathVariable Long gradeId) {
        return contextQueryService.findSubjectsByProgramAndGrade(programId, gradeId);
    }
}
