package ru.ildar.schoolpoint.achievement.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.achievement.entity.AchievementEntity;
import ru.ildar.schoolpoint.achievement.entity.StudentAchievementEntity;
import ru.ildar.schoolpoint.achievement.repository.AchievementRepository;
import ru.ildar.schoolpoint.achievement.repository.StudentAchievementRepository;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.progression.domain.UnlockedAchievement;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.Optional;

@Slf4j
@Service
public class AchievementUnlockService {

    private final AchievementRepository achievementRepository;
    private final StudentAchievementRepository studentAchievementRepository;
    private final TranslationService translationService;
    private final Audit audit;

    public AchievementUnlockService(AchievementRepository achievementRepository,
                                     StudentAchievementRepository studentAchievementRepository,
                                     TranslationService translationService,
                                     Audit audit) {
        this.achievementRepository = achievementRepository;
        this.studentAchievementRepository = studentAchievementRepository;
        this.translationService = translationService;
        this.audit = audit;
    }

    public Optional<UnlockedAchievement> unlock(StudentProfileEntity studentProfile, String achievementCode, Instant timestamp) {
        Optional<AchievementEntity> achievement = achievementRepository.findByCode(achievementCode);
        if (achievement.isEmpty()) {
            log.warn("Achievement with code '{}' not found, skipping unlock", achievementCode);
            return Optional.empty();
        }

        if (studentAchievementRepository.existsByStudentProfileIdAndAchievementId(
                studentProfile.getId(), achievement.get().getId())) {
            return Optional.empty();
        }

        StudentAchievementEntity studentAchievement = new StudentAchievementEntity();
        studentAchievement.setStudentProfile(studentProfile);
        studentAchievement.setAchievement(achievement.get());
        studentAchievement.setEarnedAt(timestamp);
        studentAchievementRepository.save(studentAchievement);

        AchievementEntity ach = achievement.get();
        audit.record()
            .created(studentAchievement)
            .commit();
        UnlockedAchievement unlocked = UnlockedAchievement.of(
                ach.getCode(),
                translationService.translate(ach.getTitleKey()),
                ach.getDescriptionKey() != null ? translationService.translate(ach.getDescriptionKey()) : null,
                timestamp
        );

        log.info("Unlocked achievement '{}' for student {}", achievementCode, studentProfile.getId());
        return Optional.of(unlocked);
    }
}
