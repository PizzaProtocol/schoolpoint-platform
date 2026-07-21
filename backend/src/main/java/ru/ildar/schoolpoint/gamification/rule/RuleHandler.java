package ru.ildar.schoolpoint.gamification.rule;

import ru.ildar.schoolpoint.gamification.dto.StudentGamificationContext;

public interface RuleHandler {

    boolean supports(RuleType ruleType);

    boolean evaluate(StudentGamificationContext context, GamificationRuleConfig config);
}
