package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class TopicProposalRejectRequest {

    @NotBlank(message = "reviewComment is required")
    @Size(min = 5, max = 5000, message = "reviewComment must be between 5 and 5000 characters")
    private String reviewComment;
}
