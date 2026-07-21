package ru.ildar.schoolpoint.programs.curriculum.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

@Getter
@NoArgsConstructor
@Entity(name = "ProgramCurriculumGradeEntity")
@Table(
    name = "program_curriculum_grade",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_program_curriculum_grade_level",
            columnNames = {"curriculum_id", "grade_level_id"}
        )
    },
    indexes = {
        @Index(name = "idx_program_curriculum_grade_curriculum_id", columnList = "curriculum_id"),
        @Index(name = "idx_program_curriculum_grade_level_id", columnList = "grade_level_id"),
        @Index(name = "idx_program_curriculum_grade_sort", columnList = "curriculum_id, sort_order")
    }
)
public class CurriculumGradeEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "curriculum_id", nullable = false)
    private CurriculumEntity curriculum;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "grade_level_id", nullable = false)
    private GradeLevelEntity gradeLevel;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    public CurriculumGradeEntity(CurriculumEntity curriculum, GradeLevelEntity gradeLevel, int sortOrder) {
        setCurriculum(curriculum);
        setGradeLevel(gradeLevel);
        setSortOrder(sortOrder);
    }

    public void archive() {
        if (!this.active) {
            throw new BusinessException("Curriculum grade is already archived");
        }
        this.active = false;
    }

    public void restore() {
        if (this.active) {
            throw new BusinessException("Curriculum grade is already active");
        }
        this.active = true;
    }

    public void updateGradeLevel(GradeLevelEntity newGradeLevel) {
        ensureNotArchived();
        setGradeLevel(newGradeLevel);
    }

    public void reorder(int newSortOrder) {
        ensureNotArchived();
        setSortOrder(newSortOrder);
    }

    private void ensureNotArchived() {
        if (!this.active) {
            throw new BusinessException("Cannot modify an archived curriculum grade");
        }
    }

    private void setCurriculum(CurriculumEntity curriculum) {
        if (curriculum == null) {
            throw new IllegalArgumentException("Curriculum must not be null");
        }
        this.curriculum = curriculum;
    }

    private void setGradeLevel(GradeLevelEntity gradeLevel) {
        if (gradeLevel == null) {
            throw new IllegalArgumentException("Grade level must not be null");
        }
        this.gradeLevel = gradeLevel;
    }

    private void setSortOrder(int sortOrder) {
        if (sortOrder < 0) {
            throw new IllegalArgumentException("Sort order must not be negative");
        }
        this.sortOrder = sortOrder;
    }
}
