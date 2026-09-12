package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class TopicProposalCreateRequest {

    @NotNull(message = "programGradeSubjectId is required")
    private Long programGradeSubjectId;

    @NotBlank(message = "title is required")
    @Size(max = 255, message = "title must not exceed 255 characters")
    private String title;

    @Size(max = 10000, message = "description must not exceed 10000 characters")
    private String description;

    @NotBlank(message = "reason is required")
    @Size(min = 5, max = 5000, message = "reason must be between 5 and 5000 characters")
    private String reason;

    @Min(value = 0, message = "orderIndex must be non-negative")
    private Integer orderIndex;
}
