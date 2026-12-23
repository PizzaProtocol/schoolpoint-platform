package ru.ildar.schoolpoint.education.application.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ProgramGradeSubjectResponse {
    private Long id;
    private Long programGradeId;
    private Long programId;
    private Long gradeLevelId;
    private String gradeLevelName;
    private Integer gradeLevel;
    private Long subjectId;
    private String subjectName;
    private Integer sortOrder;
    private Boolean active;

    @Schema(description = "Actual lessons across non-deleted topics of the subject: only non-deleted "
            + "(isDeleted = false) lessons with status DRAFT or PUBLISHED are counted; "
            + "archived lessons (ARCHIVED) and deleted lessons are excluded",
            example = "2")
    private int lessonsActualTotal;

    @Schema(description = "Planned total lessons: sum of effectiveTarget(topic, user) over the subject's non-deleted topics",
            example = "10")
    private int lessonsPlannedTotal;
}
