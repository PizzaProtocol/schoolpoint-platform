package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Массовое создание структуры программы:
 * все сочетания {@code класс × предмет}.
 * <p>
 * Существующие сочетания пропускаются (идемпотентность),
 * для новых сочетаний автоматически создаются
 * {@code ProgramGradeSubject} и {@code Curriculum}.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class GenerateStructureRequest {
    @NotEmpty
    private List<Long> gradeLevelIds;

    @NotEmpty
    private List<Long> subjectIds;
}
