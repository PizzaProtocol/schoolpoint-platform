package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

@Entity
@Table(name = "program_grade")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ProgramGrade extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_id", nullable = false)
    private Program program;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "grade_level_id", nullable = false)
    private GradeLevelEntity gradeLevel;

    public ProgramGrade(Program program, GradeLevelEntity gradeLevel, Long createdBy) {
        this.program = program;
        this.gradeLevel = gradeLevel;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }
}
