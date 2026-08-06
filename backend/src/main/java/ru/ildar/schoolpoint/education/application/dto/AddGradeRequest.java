package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Добавление класса (grade level) в структуру программы.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class AddGradeRequest {
    @NotNull
    private Long gradeLevelId;
}
