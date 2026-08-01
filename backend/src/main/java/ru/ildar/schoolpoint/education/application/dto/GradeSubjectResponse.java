package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class GradeSubjectResponse {

    private Long id;
    private Long programId;
    private String programTitle;
    private Long subjectId;
    private String subjectName;
    private Long gradeId;
    private String gradeName;
    private String code;
    private String title;
    private String description;
    private Integer sortOrder;
    private Integer currentVersion;
    private Integer publishedVersion;
    private UUID snapshotId;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
