package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Назначение предмета классу в рамках программы.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class AddGradeSubjectRequest {
    @NotNull
    private Long subjectId;
}
