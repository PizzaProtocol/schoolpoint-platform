package ru.ildar.schoolpoint.question.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.question.enums.QuestionAttemptType;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.UUID;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "student_question_attempts",
    indexes = {
        @Index(name = "idx_student_attempts_student", columnList = "student_profile_id"),
        @Index(name = "idx_student_attempts_question", columnList = "question_id"),
        @Index(name = "idx_student_attempts_answered_at", columnList = "answered_at"),
        @Index(name = "idx_student_attempts_type", columnList = "attempt_type"),
        @Index(name = "idx_student_attempts_interaction", columnList = "interaction_id")
    }
)
public class StudentQuestionAttemptEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity studentProfile;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private QuestionEntity question;

    @Column(nullable = false, length = 255)
    private String answer;

    @Column(nullable = false)
    private boolean correct;

    @Column(name = "earned_points", nullable = false)
    private Integer earnedPoints;

    @Column(name = "answered_at", nullable = false)
    private Instant answeredAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "attempt_type", nullable = false, length = 20)
    private QuestionAttemptType attemptType = QuestionAttemptType.LEARNING;

    @Column(name = "interaction_id", nullable = false)
    private UUID interactionId;
}
