package ru.ildar.schoolpoint.education.application.dto;

import java.util.List;

/**
 * Класс (уровень обучения) внутри структуры программы
 * вместе с назначенными ему предметами.
 */
public record ProgramGradeStructureResponse(
    Long programGradeId,
    Long gradeLevelId,
    String gradeLevelName,
    Integer gradeLevel,
    List<ProgramGradeSubjectResponse> subjects
) {}
