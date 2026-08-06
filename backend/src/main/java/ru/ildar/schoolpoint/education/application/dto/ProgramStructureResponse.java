package ru.ildar.schoolpoint.education.application.dto;

import java.util.List;

/**
 * Полная структура образовательной программы:
 * {@code Program → Grade → Subject}.
 * <p>
 * Используется редактором структуры программы и не требует знания
 * внутренних сущностей {@code ProgramGrade}/{@code ProgramGradeSubject}.
 */
public record ProgramStructureResponse(
    Long programId,
    String programTitle,
    Long educationSystemId,
    String educationSystemName,
    List<ProgramGradeStructureResponse> grades
) {}
