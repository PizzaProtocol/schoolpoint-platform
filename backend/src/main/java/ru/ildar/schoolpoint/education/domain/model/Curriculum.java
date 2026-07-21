package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

@Entity
@Table(name = "curriculum", uniqueConstraints = {
    @UniqueConstraint(name = "uk_curriculum_grade_subject_grade_level", columnNames = {"grade_subject_id", "grade_level"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Curriculum extends ContentBaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "grade_subject_id", nullable = false)
    private GradeSubject gradeSubject;

    @Column(name = "grade_level", nullable = false, length = 50)
    private String gradeLevel;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "hours")
    private Integer hours;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    public Curriculum(GradeSubject gradeSubject, String gradeLevel, String title, Integer hours, Integer sortOrder, Long createdBy) {
        this.gradeSubject = gradeSubject;
        this.gradeLevel = gradeLevel;
        this.title = title;
        this.hours = hours;
        this.sortOrder = sortOrder;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    public void update(String gradeLevel, String title, Integer hours, Integer sortOrder, Long updatedBy) {
        this.gradeLevel = gradeLevel;
        this.title = title;
        this.hours = hours;
        this.sortOrder = sortOrder;
        this.updatedBy = updatedBy;
    }
}
