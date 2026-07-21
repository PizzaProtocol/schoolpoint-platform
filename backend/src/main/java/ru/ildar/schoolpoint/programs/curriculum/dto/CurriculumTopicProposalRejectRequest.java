package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CurriculumTopicProposalRejectRequest(
        @NotBlank @Size(max = 2000) String rejectionReason
) {}
