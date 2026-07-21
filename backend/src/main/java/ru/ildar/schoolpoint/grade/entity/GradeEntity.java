package ru.ildar.schoolpoint.grade.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.user.entity.StudentProfile;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.LocalDate;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "grades")
public class GradeEntity extends BaseEntity {
    @ManyToOne(optional = false)
    @JoinColumn(name = "course_id")
    private CourseEntity course;

    @ManyToOne(optional = false)
    @JoinColumn(name = "student_id", referencedColumnName = "user_id")
    private StudentProfile student;

    @ManyToOne(optional = false)
    @JoinColumn(name = "created_by")
    private UserEntity createdBy;

    @Column(name = "comment", length = 1000)
    private String comment;

    @Column(nullable = false)
    @Enumerated(EnumType.STRING)
    private GradeStatus status;

    @ManyToOne(optional = false)
    @JoinColumn(name = "grade_value_id", nullable = false)
    private GradeValueEntity gradeValue;

    @Column(name = "lesson_date", nullable = false)
    private LocalDate lessonDate;

    @Column(name = "description", length = 255)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private GradeCategory category;

    public static GradeEntity createPending(CourseEntity course, StudentProfile student,
                                             UserEntity createdBy, GradeValueEntity gradeValue,
                                             LocalDate lessonDate, GradeCategory category,
                                             String description, String comment) {
        GradeEntity entity = new GradeEntity();
        entity.course = course;
        entity.student = student;
        entity.createdBy = createdBy;
        entity.gradeValue = gradeValue;
        entity.lessonDate = lessonDate;
        entity.category = category;
        entity.description = description;
        entity.comment = comment;
        entity.status = GradeStatus.PENDING;
        return entity;
    }

    public void approve() {
        if (status != GradeStatus.PENDING) {
            throw new BusinessException("Only pending grades can be approved");
        }
        this.status = GradeStatus.APPROVED;
    }

    public void reject() {
        if (status != GradeStatus.PENDING) {
            throw new BusinessException("Only pending grades can be rejected");
        }
        this.status = GradeStatus.REJECTED;
    }

    public void changeGradeValue(GradeValueEntity gradeValue) {
        this.gradeValue = gradeValue;
    }

    public void changeComment(String comment) {
        this.comment = comment;
    }

    public void changeDescription(String description) {
        this.description = description;
    }

    public void changeCategory(GradeCategory category) {
        this.category = category;
    }

    public void changeLessonDate(LocalDate lessonDate) {
        this.lessonDate = lessonDate;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        GradeEntity that = (GradeEntity) o;
        return getId() != null && getId().equals(that.getId());
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
