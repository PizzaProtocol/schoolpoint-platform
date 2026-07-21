package ru.ildar.schoolpoint.onboarding.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.onboarding.dto.QuizQuestionResponse;
import ru.ildar.schoolpoint.onboarding.dto.QuizSubmitRequest;
import ru.ildar.schoolpoint.onboarding.dto.QuizSubmitResponse;
import ru.ildar.schoolpoint.onboarding.entity.QuizAttemptEntity;
import ru.ildar.schoolpoint.onboarding.entity.QuizQuestionEntity;
import ru.ildar.schoolpoint.onboarding.repository.QuizAttemptRepository;
import ru.ildar.schoolpoint.onboarding.repository.QuizQuestionRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.service.XpService;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class OnboardingService {

    private final QuizQuestionRepository questionRepository;
    private final QuizAttemptRepository attemptRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final XpService xpService;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public List<QuizQuestionResponse> getQuiz(UserEntity currentUser) {
        StudentProfileEntity student = getStudentProfile(currentUser.getId());

        Integer gradeLevel = parseGradeLevel(student.getGradeLevel());
        List<QuizQuestionEntity> questions = questionRepository.findTop3ByGradeLevel(gradeLevel);

        if (questions.isEmpty()) {
            questions = questionRepository.findAll().stream().limit(3).toList();
        }

        return questions.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public QuizSubmitResponse submitQuiz(UserEntity currentUser, QuizSubmitRequest request) {
        StudentProfileEntity student = getStudentProfile(currentUser.getId());

        int totalXpEarned = 0;
        int correctAnswers = 0;

        for (Map.Entry<Long, String> entry : request.answers().entrySet()) {
            Long questionId = entry.getKey();
            String selectedAnswer = entry.getValue();

            QuizQuestionEntity question = questionRepository.findById(questionId)
                    .orElseThrow(() -> new NotFoundException("Question not found"));

            boolean isCorrect = question.getCorrectAnswer().equalsIgnoreCase(selectedAnswer.trim());

            QuizAttemptEntity attempt = new QuizAttemptEntity();
            attempt.setStudent(student);
            attempt.setQuestion(question);
            attempt.setSelectedAnswer(selectedAnswer);
            attempt.setCorrect(isCorrect);
            attemptRepository.save(attempt);

            if (isCorrect) {
                totalXpEarned += (question.getXpReward() != null ? question.getXpReward() : 50);
                correctAnswers++;
            }
        }

        var xpResult = xpService.addXp(student, totalXpEarned);

        student.setCurrentStreak(1);
        studentProfileRepository.save(student);

        return new QuizSubmitResponse(totalXpEarned, xpResult.currentLevel(), student.getCurrentStreak(), correctAnswers);
    }

    private StudentProfileEntity getStudentProfile(Long userId) {
        return studentProfileRepository.findByUser_Id(userId)
                .orElseThrow(() -> new BusinessException("Only students can take onboarding quiz"));
    }

    public ru.ildar.schoolpoint.onboarding.dto.OnboardingQuestionResponse getNextQuestion(ru.ildar.schoolpoint.auth.model.CurrentUser currentUser) {
        return null;
    }

    public ru.ildar.schoolpoint.onboarding.dto.OnboardingAnswerResponse submitAnswer(ru.ildar.schoolpoint.auth.model.CurrentUser currentUser,
                                                                                       ru.ildar.schoolpoint.onboarding.dto.QuestionOnboardingAnswerRequest request) {
        return null;
    }

    public ru.ildar.schoolpoint.onboarding.dto.OnboardingProgressResponse getProgress(ru.ildar.schoolpoint.auth.model.CurrentUser currentUser) {
        return null;
    }

    public ru.ildar.schoolpoint.onboarding.dto.OnboardingStateResponse getState(ru.ildar.schoolpoint.auth.model.CurrentUser currentUser) {
        return null;
    }

    private static Integer parseGradeLevel(String gradeLevel) {
        if (gradeLevel == null) return null;
        try {
            return Integer.parseInt(gradeLevel.replaceAll("[^0-9]", ""));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private QuizQuestionResponse toResponse(QuizQuestionEntity entity) {
        List<String> options = Collections.emptyList();
        try {
            if (entity.getOptionsJson() != null) {
                options = objectMapper.readValue(entity.getOptionsJson(), new TypeReference<List<String>>() {});
            }
        } catch (JsonProcessingException e) {
        }
        return new QuizQuestionResponse(entity.getId(), entity.getQuestion(), options);
    }
}
