package ru.ildar.schoolpoint.question.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;
import ru.ildar.schoolpoint.question.entity.StudentQuestionAttemptEntity;
import ru.ildar.schoolpoint.question.enums.QuestionAttemptType;
import ru.ildar.schoolpoint.question.repository.StudentQuestionAttemptRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class QuestionAttemptRecorder {

    private final StudentQuestionAttemptRepository attemptRepository;

    public StudentQuestionAttemptEntity recordAttempt(
            StudentProfileEntity studentProfile,
            QuestionEntity question,
            String userAnswer,
            boolean isCorrect,
            int earnedPoints,
            QuestionAttemptType attemptType,
            Instant timestamp,
            UUID interactionId
    ) {
        log.trace("[Trace: {}] Recording attempt - studentId: {}, questionId: {}, correct: {}, earnedPoints: {}",
                interactionId, studentProfile.getId(), question.getId(), isCorrect, earnedPoints);

        StudentQuestionAttemptEntity attempt = new StudentQuestionAttemptEntity();
        attempt.setStudentProfile(studentProfile);
        attempt.setQuestion(question);
        attempt.setAnswer(userAnswer);
        attempt.setCorrect(isCorrect);
        attempt.setEarnedPoints(earnedPoints);
        attempt.setAnsweredAt(timestamp);
        attempt.setAttemptType(attemptType);
        attempt.setInteractionId(interactionId);

        return attemptRepository.save(attempt);
    }

    public boolean isAlreadySolved(Long studentProfileId, Long questionId) {
        return attemptRepository.existsByStudentProfileIdAndQuestionIdAndCorrectTrue(
                studentProfileId, questionId);
    }
}
