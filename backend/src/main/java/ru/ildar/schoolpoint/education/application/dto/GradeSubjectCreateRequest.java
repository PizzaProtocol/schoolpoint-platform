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
public class GradeSubjectCreateRequest {

    private Long programId;

    @NotNull(message = "Subject ID must not be null")
    private Long subjectId;

    @NotNull(message = "Grade ID must not be null")
    private Long gradeId;

    @NotBlank(message = "Code must not be blank")
    @Size(max = 50, message = "Code must not exceed 50 characters")
    private String code;

    @NotBlank(message = "Title must not be blank")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    @NotNull(message = "Sort order must not be null")
    @Positive(message = "Sort order must be positive")
    private Integer sortOrder;
}
