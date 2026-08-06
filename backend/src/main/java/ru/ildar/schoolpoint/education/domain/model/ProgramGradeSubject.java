package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.Objects;

@Entity
@Table(name = "program_grade_subject", indexes = {
    @Index(name = "idx_pgs_grade_active", columnList = "program_grade_id, is_active, sort_order"),
    @Index(name = "idx_pgs_subject", columnList = "subject_id")
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ProgramGradeSubject extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "program_grade_id", nullable = false)
    private ProgramGrade programGrade;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subject_id", nullable = false)
    private SubjectEntity subject;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    public ProgramGradeSubject(ProgramGrade programGrade, SubjectEntity subject, Integer sortOrder, Long createdBy) {
        this(programGrade, subject, sortOrder, true, createdBy);
    }

    public ProgramGradeSubject(ProgramGrade programGrade, SubjectEntity subject, Integer sortOrder, Boolean isActive, Long createdBy) {
        this.programGrade = Objects.requireNonNull(programGrade, "programGrade must not be null");
        this.subject = Objects.requireNonNull(subject, "subject must not be null");
        this.sortOrder = Objects.requireNonNull(sortOrder, "sortOrder must not be null");
        this.isActive = Objects.requireNonNull(isActive, "isActive must not be null");
        this.createdBy = Objects.requireNonNull(createdBy, "createdBy must not be null");
        this.updatedBy = this.createdBy;
    }

    /**
     * Применяет новый порядок сортировки предмета внутри класса.
     */
    public void applySortOrder(Integer sortOrder, Long updatedBy) {
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }

    /**
     * Обновляет настраиваемые поля предмета класса.
     */
    public void update(Integer sortOrder, Boolean isActive, Long updatedBy) {
        boolean changed = false;
        if (sortOrder != null && !Objects.equals(this.sortOrder, sortOrder)) {
            this.sortOrder = sortOrder;
            changed = true;
        }
        if (isActive != null && !Objects.equals(this.isActive, isActive)) {
            this.isActive = isActive;
            changed = true;
        }
        if (changed) {
            this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy must not be null");
        }
    }

    public void activate(Long userId) {
        if (Boolean.FALSE.equals(this.isActive)) {
            this.isActive = true;
            this.updatedBy = userId;
        }
    }

    public void deactivate(Long userId) {
        if (Boolean.TRUE.equals(this.isActive)) {
            this.isActive = false;
            this.updatedBy = userId;
        }
    }
}
