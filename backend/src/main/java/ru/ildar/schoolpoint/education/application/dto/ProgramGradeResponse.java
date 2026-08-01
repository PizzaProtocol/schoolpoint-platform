package ru.ildar.schoolpoint.education.application.dto;

import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;

public record ProgramGradeResponse(
    Long id,
    ProgramSummaryResponse program,
    GradeLevelResponse gradeLevel
) {}
