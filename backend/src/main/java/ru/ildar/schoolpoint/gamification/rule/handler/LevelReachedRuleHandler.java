package ru.ildar.schoolpoint.gamification.rule.handler;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.gamification.dto.StudentGamificationContext;
import ru.ildar.schoolpoint.gamification.rule.GamificationRuleConfig;
import ru.ildar.schoolpoint.gamification.rule.RuleHandler;
import ru.ildar.schoolpoint.gamification.rule.RuleType;

@Component
public class LevelReachedRuleHandler implements RuleHandler {

    @Override
    public boolean supports(RuleType ruleType) {
        return ruleType == RuleType.LEVEL_REACHED;
    }

    @Override
    public boolean evaluate(StudentGamificationContext context, GamificationRuleConfig config) {
        int value = context.level();
        return evaluateComparison(value, config);
    }

    private boolean evaluateComparison(int value, GamificationRuleConfig config) {
        return switch (config.operator()) {
            case ">=" -> value >= config.threshold();
            case ">" -> value > config.threshold();
            case "<=" -> value <= config.threshold();
            case "<" -> value < config.threshold();
            case "==" -> value == config.threshold();
            case "!=" -> value != config.threshold();
            default -> throw new IllegalArgumentException("Unsupported operator: " + config.operator());
        };
    }
}
