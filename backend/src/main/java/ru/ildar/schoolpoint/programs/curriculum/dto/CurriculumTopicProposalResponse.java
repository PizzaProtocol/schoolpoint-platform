package ru.ildar.schoolpoint.programs.curriculum.dto;

import ru.ildar.schoolpoint.programs.curriculum.enums.CurriculumTopicProposalStatus;

import java.time.Instant;

public record CurriculumTopicProposalResponse(
        Long id,
        String name,
        String code,
        String description,
        String comment,
        Long curriculumGradeSubjectId,
        CurriculumTopicProposalStatus status,
        String rejectionReason,
        Long topicId,
        Instant reviewedAt,
        Instant createdAt,
        Instant updatedAt
) {}
