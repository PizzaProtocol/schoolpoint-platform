package ru.ildar.schoolpoint.programs.curriculum.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CurriculumTopicProposalRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 50) String code,
        @Size(max = 2000) String description,
        @Size(max = 2000) String comment,
        @NotNull Long curriculumGradeSubjectId
) {}
