package ru.ildar.schoolpoint.gamification.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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
import ru.ildar.schoolpoint.gamification.reward.RewardType;
import ru.ildar.schoolpoint.title.entity.TitleRarityEntity;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "gamification_rewards",
    indexes = {
        @Index(name = "idx_gamification_rewards_code", columnList = "code"),
        @Index(name = "idx_gamification_rewards_reward_type", columnList = "reward_type"),
        @Index(name = "idx_gamification_rewards_active", columnList = "is_active"),
        @Index(name = "idx_gamification_rewards_priority", columnList = "priority")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_gamification_rewards_code", columnNames = {"code"})
    }
)
public class GamificationRewardEntity extends BaseEntity {

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Column(nullable = false, length = 255)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @Column(name = "description_key", length = 255)
    private String descriptionKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private RewardType rewardType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "rarity_id")
    private TitleRarityEntity rarity;

    @Column(nullable = false)
    private Integer priority = 0;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
