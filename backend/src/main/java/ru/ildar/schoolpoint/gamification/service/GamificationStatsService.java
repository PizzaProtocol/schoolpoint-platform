package ru.ildar.schoolpoint.gamification.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.gamification.dto.StudentGamificationContext;
import ru.ildar.schoolpoint.level.service.LevelService;
import ru.ildar.schoolpoint.question.repository.StudentQuestionAttemptRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

@Service
@RequiredArgsConstructor
public class GamificationStatsService {

    private final StudentQuestionAttemptRepository studentQuestionAttemptRepository;
    private final LevelService levelService;

    @Transactional(readOnly = true)
    public StudentGamificationContext buildContext(StudentProfileEntity studentProfile) {
        long correctAnswersCount = studentQuestionAttemptRepository.countByStudentProfileIdAndCorrectTrue(studentProfile.getId());
        long wrongAnswersCount = studentQuestionAttemptRepository.countByStudentProfileIdAndCorrectFalse(studentProfile.getId());
        long solvedQuestionsCount = studentQuestionAttemptRepository.countDistinctQuestionIdByStudentProfileIdAndCorrectTrue(studentProfile.getId());
        int totalXp = studentProfile.getTotalXp();
        int level = levelService.calculateLevel(totalXp);

        return new StudentGamificationContext(
                correctAnswersCount,
                wrongAnswersCount,
                solvedQuestionsCount,
                totalXp,
                level
        );
    }
}
