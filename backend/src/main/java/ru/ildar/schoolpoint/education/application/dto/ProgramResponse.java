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
public class ProgramResponse {

    private Long id;
    private Long educationSystemId;
    private String educationSystemName;
    private String title;
    private String code;
    private String description;
    private String goals;
    private String status;
    private Integer currentVersion;
    private Integer publishedVersion;
    private UUID snapshotId;
    private Long copiedFromProgramId;
    private int gradeCount;
    private int subjectCount;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
