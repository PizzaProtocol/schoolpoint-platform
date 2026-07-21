package ru.ildar.schoolpoint.gamification.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "student_rewards",
    indexes = {
        @Index(name = "idx_student_rewards_student_profile", columnList = "student_profile_id"),
        @Index(name = "idx_student_rewards_reward", columnList = "reward_id"),
        @Index(name = "idx_student_rewards_earned_at", columnList = "earned_at")
    }
)
public class StudentRewardEntity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_profile_id", nullable = false, referencedColumnName = "user_id")
    private StudentProfileEntity studentProfile;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reward_id", nullable = false)
    private GamificationRewardEntity reward;

    @Column(nullable = false)
    private LocalDateTime earnedAt;
}
