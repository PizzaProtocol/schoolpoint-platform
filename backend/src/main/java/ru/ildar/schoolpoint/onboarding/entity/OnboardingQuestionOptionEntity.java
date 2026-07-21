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

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "onboarding_question_options",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_onboarding_options_question_value", columnNames = {"question_id", "value"})
    },
    indexes = {
        @Index(name = "idx_onboarding_options_question_active_sort", columnList = "question_id, is_active, sort_order")
    }
)
public class OnboardingQuestionOptionEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private OnboardingQuestionEntity question;

    @Column(nullable = false, length = 100)
    private String value;

    @Column(nullable = false, length = 255)
    private String label;

    @Column(name = "xp_reward", nullable = false)
    private int xpReward;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
