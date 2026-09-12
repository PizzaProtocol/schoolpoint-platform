package ru.ildar.schoolpoint.education.domain.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "exercise_topics", uniqueConstraints = {
    @UniqueConstraint(name = "uq_exercise_topic", columnNames = {"exercise_id", "topic_id"})
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ExerciseTopic {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "exercise_id", nullable = false)
    private Long exerciseId;

    @Column(name = "topic_id", nullable = false)
    private Long topicId;

    public ExerciseTopic(Long exerciseId, Long topicId) {
        this.exerciseId = exerciseId;
        this.topicId = topicId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ExerciseTopic that)) return false;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
