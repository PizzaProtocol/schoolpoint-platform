package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.List;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class GradeSubjectBulkCreateRequest {

    @NotNull(message = "Program ID must not be null")
    @Positive(message = "Program ID must be positive")
    private Long programId;

    @NotEmpty(message = "Grade IDs must not be empty")
    private List<@NotNull(message = "Grade ID must not be null") @Positive(message = "Grade ID must be positive") Long> gradeIds;

    @NotEmpty(message = "Subject IDs must not be empty")
    private List<@NotNull(message = "Subject ID must not be null") @Positive(message = "Subject ID must be positive") Long> subjectIds;

    private boolean skipExisting = true;
}
