package ru.ildar.schoolpoint.question.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "question_packs",
    indexes = {
        @Index(name = "idx_question_packs_grade_level", columnList = "grade_level"),
        @Index(name = "idx_question_packs_active", columnList = "is_active")
    }
)
public class QuestionPackEntity extends BaseEntity {

    @Column(nullable = false, length = 255)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "grade_level", nullable = false)
    private Integer gradeLevel;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
