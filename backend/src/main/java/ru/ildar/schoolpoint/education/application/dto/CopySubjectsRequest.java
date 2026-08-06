package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Запрос на копирование предметов из одного класса в другие.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class CopySubjectsRequest {
    @NotNull
    private Long sourceGradeLevelId;

    @NotEmpty
    private List<Long> targetGradeLevelIds;
}
