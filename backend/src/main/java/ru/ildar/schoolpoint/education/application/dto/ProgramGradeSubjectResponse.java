package ru.ildar.schoolpoint.education.application.dto;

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
    private int lessonsActualTotal;
    private int lessonsPlannedTotal;
}
