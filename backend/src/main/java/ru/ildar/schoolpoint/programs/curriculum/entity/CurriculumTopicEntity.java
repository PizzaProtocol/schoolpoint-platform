package ru.ildar.schoolpoint.programs.curriculum.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;

@Getter
@NoArgsConstructor
@Entity(name = "ProgramCurriculumTopicEntity")
@Table(
    name = "program_curriculum_topic",
    indexes = {
        @Index(name = "idx_program_curriculum_topic_parent", columnList = "curriculum_grade_subject_id"),
        @Index(name = "idx_program_curriculum_topic_sort", columnList = "curriculum_grade_subject_id, sort_order")
    }
)
public class CurriculumTopicEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "curriculum_grade_subject_id", nullable = false, updatable = false)
    private CurriculumGradeSubjectEntity curriculumGradeSubject;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    public CurriculumTopicEntity(CurriculumGradeSubjectEntity curriculumGradeSubject,
                                  String name, String code, String description, int sortOrder) {
        setCurriculumGradeSubject(curriculumGradeSubject);
        setName(name);
        setCode(code);
        setDescription(description);
        setSortOrder(sortOrder);
    }

    public void rename(String newName) {
        setName(newName);
    }

    public void updateCode(String newCode) {
        setCode(newCode);
    }

    public void updateDescription(String newDescription) {
        this.description = newDescription;
    }

    public void reorder(int newSortOrder) {
        setSortOrder(newSortOrder);
    }

    public void activate() {
        if (this.active) {
            throw new BusinessException("Topic is already active");
        }
        this.active = true;
    }

    public void deactivate() {
        if (!this.active) {
            throw new BusinessException("Topic is already inactive");
        }
        this.active = false;
    }

    private void setCurriculumGradeSubject(CurriculumGradeSubjectEntity curriculumGradeSubject) {
        if (curriculumGradeSubject == null) {
            throw new IllegalArgumentException("Curriculum grade subject must not be null");
        }
        this.curriculumGradeSubject = curriculumGradeSubject;
    }

    private void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Topic name must not be null or blank");
        }
        this.name = name.trim();
    }

    private void setCode(String code) {
        this.code = (code == null || code.isBlank()) ? null : code.trim();
    }

    private void setDescription(String description) {
        this.description = description;
    }

    private void setSortOrder(int sortOrder) {
        if (sortOrder < 0) {
            throw new IllegalArgumentException("Sort order must not be negative");
        }
        this.sortOrder = sortOrder;
    }
}
