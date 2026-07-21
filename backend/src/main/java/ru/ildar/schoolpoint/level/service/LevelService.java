package ru.ildar.schoolpoint.level.service;

import org.springframework.stereotype.Service;

@Service
public class LevelService {

    private static final int XP_PER_LEVEL_UNIT = 100;

    public int calculateLevel(int totalXp) {
        if (totalXp < 0) {
            return 1;
        }

        int level = 1;
        while (getXpRequiredForLevel(level + 1) <= totalXp) {
            level++;
        }
        return level;
    }

    public int getXpRequiredForLevel(int level) {
        if (level <= 1) {
            return 0;
        }

        return XP_PER_LEVEL_UNIT * (level - 1) * level / 2;
    }
}
