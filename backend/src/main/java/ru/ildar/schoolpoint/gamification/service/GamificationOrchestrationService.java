package ru.ildar.schoolpoint.gamification.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.gamification.engine.GamificationEngineService;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

@Slf4j
@Service
@RequiredArgsConstructor
public class GamificationOrchestrationService {

    private final GamificationEngineService gamificationEngineService;

    public void processGamification(StudentProfileEntity studentProfile) {
        gamificationEngineService.process(studentProfile);
        log.debug("Gamification processing completed for student {}", studentProfile.getId());
    }
}
