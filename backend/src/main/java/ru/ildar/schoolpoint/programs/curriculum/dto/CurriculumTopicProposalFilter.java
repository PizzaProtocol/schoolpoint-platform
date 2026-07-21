package ru.ildar.schoolpoint.programs.curriculum.dto;

import ru.ildar.schoolpoint.programs.curriculum.enums.CurriculumTopicProposalStatus;

import java.time.Instant;

public record CurriculumTopicProposalFilter(
        CurriculumTopicProposalStatus status,
        Long createdBy,
        Instant createdAfter,
        Instant createdBefore
) {}
