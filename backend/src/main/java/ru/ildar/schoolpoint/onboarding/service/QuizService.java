    package ru.ildar.schoolpoint.onboarding.service;

    import lombok.RequiredArgsConstructor;
    import lombok.extern.slf4j.Slf4j;
    import org.springframework.security.access.prepost.PreAuthorize;
    import org.springframework.stereotype.Service;
    import org.springframework.transaction.annotation.Transactional;
    import ru.ildar.schoolpoint.assessment.domain.*;
    import ru.ildar.schoolpoint.auth.model.CurrentUser;
    import ru.ildar.schoolpoint.common.exception.BusinessException;
    import ru.ildar.schoolpoint.onboarding.dto.*;
    import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
    import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;

    import java.time.Instant;
    import java.util.*;
    import java.util.stream.Collectors;

    import ru.ildar.schoolpoint.audit.annotation.AuditExempt;

    @AuditExempt(reason = "Learning activity — covered by domain events")
    @Slf4j
    @Service
    @RequiredArgsConstructor
    public class QuizService {

        private final QuizRepository quizRepository;
        private final QuestionVersionRepository questionVersionRepository;
        private final AttemptRepository attemptRepository;
        private final StudentProfileRepository studentProfileRepository;

        @Transactional(readOnly = true)
        @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUIZ_ATTEMPT)")
        public List<OnboardingQuestion> getQuestionsForUser(CurrentUser currentUser) {
            studentProfileRepository.findByUser_Id(currentUser.userId())
                    .orElseThrow(() -> new BusinessException("Student profile not found"));

            QuizVersionEntity version = findOnboardingVersion();

            Map<UUID, QuestionVersionEntity> versionMap = loadQuestionVersions(version);

            return version.getQuestions().stream()
                    .map(q -> mapToOnboardingQuestion(q, versionMap))
                    .collect(Collectors.toList());
        }

        @Transactional
        @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUIZ_ATTEMPT)")
        public StudentProgressResponse submitAnswers(CurrentUser currentUser, OnboardingAnswerRequest request) {
            StudentProfileEntity profile = studentProfileRepository.findByUser_Id(currentUser.userId())
                    .orElseThrow(() -> new BusinessException("Student profile not found"));

            QuizVersionEntity version = findOnboardingVersion();

            boolean alreadyPassed = attemptRepository
                    .existsByStudentIdAndQuizVersionIdAndStatus(
                            currentUser.userId(), version.getId(), AttemptStatus.COMPLETED);
            if (alreadyPassed) {
                throw new BusinessException("Onboarding quiz has already been completed");
            }

            Map<UUID, QuestionVersionEntity> versionMap = loadQuestionVersions(version);

            QuizAttemptEntity attempt = new QuizAttemptEntity(currentUser.userId(), version.getId(), null, AttemptMode.NORMAL);

            int earnedXp = 0;
            for (OnboardingAnswer answer : request.answers()) {
                UUID questionVersionId = UUID.fromString(answer.questionCode());

                QuizQuestionEntity quizQuestion = findQuizQuestion(version, questionVersionId);

                QuestionVersionEntity questionVersion = versionMap.get(questionVersionId);
                if (questionVersion == null) {
                    throw new BusinessException("Question not found: " + questionVersionId);
                }

                boolean correct = isCorrectAnswer(questionVersion, answer.selectedOption());
                int points = quizQuestion.getXpReward() != null ? quizQuestion.getXpReward()
                             : quizQuestion.getCustomPoints() != null ? quizQuestion.getCustomPoints()
                             : questionVersion.getPoints();
                int earnedPoints = correct ? points : 0;

                attempt.addAnswer(questionVersionId, answer.selectedOption(), correct, earnedPoints);

                if (correct) {
                    earnedXp += earnedPoints;
                }
            }

            int maxScore = version.getQuestions().stream()
                    .mapToInt(q -> q.getXpReward() != null ? q.getXpReward()
                                   : q.getCustomPoints() != null ? q.getCustomPoints()
                                   : 10)
                    .sum();

            attempt.complete(maxScore, 100.0);
            attemptRepository.save(attempt);

            profile.awardXp(profile.getTotalXp() + earnedXp, profile.getLevel());
            profile.completeOnboarding(earnedXp, Instant.now());
            studentProfileRepository.save(profile);

            return new StudentProgressResponse(
                    profile.getTotalXp(),
                    profile.getLevel(),
                    profile.getCurrentStreak(),
                    profile.isOnboardingCompleted()
            );
        }

        private QuizVersionEntity findOnboardingVersion() {
            QuizEntity quiz = quizRepository.findByQuizTypeAndPublishedVersion(QuizType.ONBOARDING)
                    .orElseThrow(() -> new BusinessException("No onboarding quiz found"));

            return quiz.getVersions().stream()
                    .filter(v -> v.getStatus() == QuizStatus.PUBLISHED)
                    .max(Comparator.comparingInt(QuizVersionEntity::getVersionNumber))
                    .orElseThrow(() -> new BusinessException("No published version found for onboarding quiz"));
        }

        private Map<UUID, QuestionVersionEntity> loadQuestionVersions(QuizVersionEntity version) {
            List<UUID> versionIds = version.getQuestions().stream()
                    .map(QuizQuestionEntity::getQuestionVersionId)
                    .collect(Collectors.toList());

            List<QuestionVersionEntity> versions = questionVersionRepository.findAllByIdWithOptions(versionIds);

            Map<UUID, QuestionVersionEntity> map = new HashMap<>();
            for (QuestionVersionEntity v : versions) {
                map.put(v.getId(), v);
            }
            return map;
        }

        private QuizQuestionEntity findQuizQuestion(QuizVersionEntity version, UUID questionVersionId) {
            return version.getQuestions().stream()
                    .filter(q -> q.getQuestionVersionId().equals(questionVersionId))
                    .findFirst()
                    .orElseThrow(() -> new BusinessException("Question not found in onboarding quiz"));
        }

        private static boolean isCorrectAnswer(QuestionVersionEntity questionVersion, String selectedOption) {
            return questionVersion.getOptions().stream()
                    .anyMatch(o -> o.isCorrect() && o.getText().equals(selectedOption));
        }

        private OnboardingQuestion mapToOnboardingQuestion(
                QuizQuestionEntity quizQuestion,
                Map<UUID, QuestionVersionEntity> versionMap
        ) {
            UUID questionVersionId = quizQuestion.getQuestionVersionId();
            QuestionVersionEntity questionVersion = versionMap.get(questionVersionId);
            if (questionVersion == null) {
                throw new BusinessException("Question version not found: " + questionVersionId);
            }

            List<OnboardingOptionResponse> options = questionVersion.getOptions().stream()
                    .map(o -> new OnboardingOptionResponse(o.getText(), o.getText()))
                    .collect(Collectors.toList());

            return new OnboardingQuestion(
                    questionVersionId.toString(),
                    questionVersion.getQuestionText(),
                    options
            );
        }
    }
