package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "exercise_grades", uniqueConstraints = {
    @UniqueConstraint(name = "uq_exercise_grade", columnNames = {"exercise_id", "program_grade_id"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ExerciseGrade {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "exercise_id", nullable = false)
    private Long exerciseId;

    @Column(name = "program_grade_id", nullable = false)
    private Long programGradeId;

    public ExerciseGrade(Long exerciseId, Long programGradeId) {
        this.exerciseId = exerciseId;
        this.programGradeId = programGradeId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ExerciseGrade that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
