package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the GAMIFICATION module.
 *
 * <p>Includes: Achievements, Rewards, Titles, Gamification Rules.
 */
public final class GamificationPermissions {

    private GamificationPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // Achievement
        "ACHIEVEMENT_VIEW",
        "ACHIEVEMENT_MANAGE",

        // Reward
        "REWARD_VIEW",
        "REWARD_MANAGE",

        // Title
        "TITLE_VIEW",
        "TITLE_MANAGE",

        // Gamification Rule
        "GAMIFICATION_RULE_VIEW",
        "GAMIFICATION_RULE_MANAGE"
    );
}
