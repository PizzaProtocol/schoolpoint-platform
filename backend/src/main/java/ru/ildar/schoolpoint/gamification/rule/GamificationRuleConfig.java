package ru.ildar.schoolpoint.gamification.rule;

import java.util.Map;

public record GamificationRuleConfig(
        RuleType ruleType,
        long threshold,
        String operator,
        Map<String, Object> metadata
) {
    public GamificationRuleConfig {
        if (operator == null || operator.isBlank()) {
            operator = ">=";
        }
    }
}
