package ru.ildar.schoolpoint.grade.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDate;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "course_student",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_course_student_course_student",
            columnNames = {"course_id", "student_id"}
        )
    },
    indexes = {
        @Index(name = "idx_course_student_course", columnList = "course_id"),
        @Index(name = "idx_course_student_student", columnList = "student_id"),
        @Index(name = "idx_course_student_active", columnList = "is_active")
    }
)
public class CourseStudentEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "course_id", nullable = false)
    private CourseEntity course;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity student;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(nullable = false)
    private LocalDate enrolledAt = LocalDate.now();
}