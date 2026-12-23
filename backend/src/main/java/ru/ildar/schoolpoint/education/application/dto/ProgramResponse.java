package ru.ildar.schoolpoint.education.application.dto;

import io.swagger.v3.oas.annotations.media.Schema;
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
    @Schema(description = "Суммарное фактическое количество уроков по всем не удалённым темам программы: "
            + "учитываются только не удалённые (isDeleted = false) уроки со статусами DRAFT и PUBLISHED; "
            + "архивные (ARCHIVED) и удалённые уроки не включаются",
            example = "12")
    private int lessonsActualTotal;

    @Schema(description = "Суммарное плановое количество уроков: Σ effectiveTarget(topic, user)",
            example = "20")
    private int lessonsPlannedTotal;
}
