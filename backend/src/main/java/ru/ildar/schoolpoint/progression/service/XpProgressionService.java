package ru.ildar.schoolpoint.progression.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.progression.domain.XpGainResult;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.service.XpService;

import java.time.Instant;

@Slf4j
@Service
@RequiredArgsConstructor
public class XpProgressionService {

    private final XpService xpService;

    public ProgressionResult applyXpGain(StudentProfileEntity studentProfile, int earnedXp, Instant timestamp) {
        if (earnedXp == 0) {
            return ProgressionResult.empty(studentProfile.getTotalXp(), studentProfile.getLevel(), timestamp);
        }

        int previousXp = studentProfile.getTotalXp();
        XpGainResult xpResult = xpService.addXp(studentProfile, earnedXp);
        int newXp = studentProfile.getTotalXp();

        if (xpResult.levelUp()) {
            log.info("Student {} leveled up from {} to {}", 
                    studentProfile.getId(), xpResult.previousLevel(), xpResult.currentLevel());
        }

        return ProgressionResult.xpOnly(
                previousXp,
                newXp,
                xpResult.xpEarned(),
                xpResult.previousLevel(),
                xpResult.currentLevel(),
                xpResult.levelUp(),
                timestamp
        );
    }
}
