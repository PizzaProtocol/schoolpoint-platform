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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.gamification.rule.RuleType;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "gamification_rules",
    indexes = {
        @Index(name = "idx_gamification_rules_code", columnList = "code"),
        @Index(name = "idx_gamification_rules_rule_type", columnList = "rule_type"),
        @Index(name = "idx_gamification_rules_reward_id", columnList = "reward_id"),
        @Index(name = "idx_gamification_rules_active", columnList = "is_active"),
        @Index(name = "idx_gamification_rules_priority", columnList = "priority")
    },
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_gamification_rules_code", columnNames = {"code"})
    }
)
public class GamificationRuleEntity extends BaseEntity {

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private RuleType ruleType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reward_id", nullable = false)
    private GamificationRewardEntity reward;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(nullable = false)
    private Integer priority = 0;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "JSONB")
    private String ruleConfig;
}
