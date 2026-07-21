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
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "questions",
    indexes = {
        @Index(name = "idx_questions_subject", columnList = "subject_id"),
        @Index(name = "idx_questions_pack", columnList = "pack_id"),
        @Index(name = "idx_questions_active", columnList = "is_active"),
        @Index(name = "idx_questions_flow_type", columnList = "flow_type")
    }
)
public class QuestionEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private SubjectEntity subject;

    @Column(name = "topic_id")
    private Long topicId;

    @Column(name = "chapter_id")
    private Long chapterId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pack_id")
    private QuestionPackEntity pack;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String question;

    @Column(name = "question_type", length = 30)
    private String questionType;

    @Column(name = "correct_answer", nullable = false, length = 255)
    private String correctAnswer;

    @Column(nullable = false)
    private Integer points;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Enumerated(EnumType.STRING)
    @Column(name = "flow_type", nullable = false, length = 20)
    private QuestionFlowType flowType = QuestionFlowType.LEARNING;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private QuestionDifficulty difficulty = QuestionDifficulty.EASY;
}
