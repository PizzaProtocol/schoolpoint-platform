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
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

@Getter
@NoArgsConstructor
@Entity(name = "ProgramCurriculumGradeSubjectEntity")
@Table(
    name = "program_curriculum_grade_subject",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_program_curriculum_grade_subject",
            columnNames = {"curriculum_grade_id", "subject_id"}
        )
    },
    indexes = {
        @Index(name = "idx_program_curriculum_grade_subject_grade_id", columnList = "curriculum_grade_id"),
        @Index(name = "idx_program_curriculum_grade_subject_subject_id", columnList = "subject_id"),
        @Index(name = "idx_program_curriculum_grade_subject_grade_sort", columnList = "curriculum_grade_id, sort_order")
    }
)
public class CurriculumGradeSubjectEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "curriculum_grade_id", nullable = false)
    private CurriculumGradeEntity curriculumGrade;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private SubjectEntity subject;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    public CurriculumGradeSubjectEntity(CurriculumGradeEntity curriculumGrade,
                                         SubjectEntity subject, int sortOrder) {
        setCurriculumGrade(curriculumGrade);
        setSubject(subject);
        setSortOrder(sortOrder);
    }

    public void archive() {
        if (!this.active) {
            throw new BusinessException("Curriculum grade subject is already archived");
        }
        this.active = false;
    }

    public void restore() {
        if (this.active) {
            throw new BusinessException("Curriculum grade subject is already active");
        }
        this.active = true;
    }

    public void updateSubject(SubjectEntity newSubject) {
        ensureNotArchived();
        setSubject(newSubject);
    }

    public void updateSortOrder(int newSortOrder) {
        ensureNotArchived();
        setSortOrder(newSortOrder);
    }

    private void ensureNotArchived() {
        if (!this.active) {
            throw new BusinessException("Cannot modify an archived curriculum grade subject");
        }
    }

    private void setCurriculumGrade(CurriculumGradeEntity curriculumGrade) {
        if (curriculumGrade == null) {
            throw new IllegalArgumentException("Curriculum grade must not be null");
        }
        this.curriculumGrade = curriculumGrade;
    }

    private void setSubject(SubjectEntity subject) {
        if (subject == null) {
            throw new IllegalArgumentException("Subject must not be null");
        }
        this.subject = subject;
    }

    private void setSortOrder(int sortOrder) {
        if (sortOrder < 0) {
            throw new IllegalArgumentException("Sort order must not be negative");
        }
        this.sortOrder = sortOrder;
    }
}
