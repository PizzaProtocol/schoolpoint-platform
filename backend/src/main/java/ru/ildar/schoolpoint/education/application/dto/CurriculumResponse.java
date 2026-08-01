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
public class CurriculumResponse {

    private Long id;
    private Long programGradeSubjectId;
    private Long programId;
    private String programTitle;
    private Long subjectId;
    private String subjectName;
    private Long gradeLevelId;
    private String gradeLevelName;
    private Integer gradeLevel;
    private String title;
    private Integer hours;
    private Integer sortOrder;
    private String status;
    private Integer currentVersion;
    private Integer publishedVersion;
    private UUID snapshotId;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
