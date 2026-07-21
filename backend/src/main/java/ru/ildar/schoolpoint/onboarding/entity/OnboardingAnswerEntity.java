package ru.ildar.schoolpoint.onboarding.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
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
    name = "onboarding_answers",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_onboarding_answers_student_question",
            columnNames = {"student_profile_id", "question_id"}
        )
    },
    indexes = {
        @Index(name = "idx_onboarding_answers_student", columnList = "student_profile_id"),
        @Index(name = "idx_onboarding_answers_question", columnList = "question_id"),
        @Index(name = "idx_onboarding_answers_option", columnList = "selected_option_id")
    }
)
public class OnboardingAnswerEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity studentProfile;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private OnboardingQuestionEntity question;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "selected_option_id", nullable = false)
    private OnboardingQuestionOptionEntity selectedOption;

    @Column(name = "selected_option_value", nullable = false, length = 100)
    private String selectedOptionValue;

    @Column(name = "selected_option_label", nullable = false, length = 255)
    private String selectedOptionLabel;

    @Column(name = "xp_reward_applied", nullable = false)
    private int xpRewardApplied;
}
