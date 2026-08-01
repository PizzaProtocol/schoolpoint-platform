package ru.ildar.schoolpoint.education.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.application.service.CurriculumService;

@RestController
@RequestMapping("/api/v1/program-grade-subjects/{subjectId}/curriculums")
@RequiredArgsConstructor
@Tag(name = "Curriculums", description = "Curriculum management API")
public class ProgramGradeSubjectCurriculumController {

    private final CurriculumService curriculumService;

    @GetMapping
    @Operation(summary = "Get curriculums by program grade subject", description = "Get paginated curriculums for a program grade subject")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CURRICULUM_VIEW)")
    public Page<CurriculumResponse> findByProgramGradeSubject(
            @PathVariable Long subjectId,
            @ParameterObject Pageable pageable
    ) {
        return curriculumService.findByProgramGradeSubject(subjectId, pageable);
    }
}
