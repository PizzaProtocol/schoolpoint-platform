package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class CurriculumCreateRequest {

    @NotNull(message = "ProgramGradeSubject ID must not be null")
    private Long programGradeSubjectId;

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private Integer hours;

    @NotNull(message = "Sort order must not be null")
    @Positive(message = "Sort order must be positive")
    private Integer sortOrder;
}
