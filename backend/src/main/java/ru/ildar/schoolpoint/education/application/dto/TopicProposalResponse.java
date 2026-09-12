package ru.ildar.schoolpoint.education.application.dto;

import lombok.Builder;
import lombok.Data;

import java.time.Instant;

@Data
@Builder
public class TopicProposalResponse {
    private Long id;
    private Long programId;
    private String programTitle;
    private Long programGradeSubjectId;
    private String subjectName;
    private Integer gradeLevel;
    private String title;
    private String description;
    private String reason;
    private String status;
    private Long createdBy;
    private String createdByName;
    private Long reviewedBy;
    private String reviewedByName;
    private Instant reviewedAt;
    private String reviewComment;
    private Instant cancelledAt;
    private Long createdTopicId;
    private Instant createdAt;
    private Instant updatedAt;
}
