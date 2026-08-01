package ru.ildar.schoolpoint.education.application.dto;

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

    @NotNull(message = "Program ID must not be null")
    @Positive(message = "Program ID must be positive")
    private Long programId;

    @NotNull(message = "Subject ID must not be null")
    @Positive(message = "Subject ID must be positive")
    private Long subjectId;

    @NotNull(message = "Grade ID must not be null")
    @Positive(message = "Grade ID must be positive")
    private Long gradeId;

    @Size(max = 50, message = "Code must not exceed 50 characters")
    private String code;

    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    private String description;

    private Integer sortOrder;
}
