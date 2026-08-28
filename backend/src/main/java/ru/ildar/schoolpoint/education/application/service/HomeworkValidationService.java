package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItemType;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.assessment.domain.QuizEntity;
import ru.ildar.schoolpoint.assessment.domain.QuizRepository;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class HomeworkValidationService {

    private final EducationActivityRepository activityRepository;
    private final HomeworkPersistenceService homeworkPersistenceService;
    private final QuizRepository quizRepository;
    private final PermissionResolver permissionResolver;

    public void validateCreate(Lesson lesson) {
        if (homeworkPersistenceService.existsActiveByLessonId(lesson.getId())) {
            throw new BusinessException("Active homework already exists for lesson: " + lesson.getId());
        }
    }

    public void validateAddItem(Homework homework, HomeworkItemCreateRequest request) {
        HomeworkItemType type = parseItemType(request.getType());

        if (type == HomeworkItemType.EXERCISE) {
            validateAddExercise(homework, request);
        } else if (type == HomeworkItemType.TEST) {
            validateAddTest(homework, request);
        } else {
            throw new BusinessException("Unknown item type: " + request.getType());
        }
    }

    private void validateAddExercise(Homework homework, HomeworkItemCreateRequest request) {
        if (request.getExerciseId() == null) {
            throw new BusinessException("exerciseId must not be null for EXERCISE type");
        }
        if (request.getTestId() != null) {
            throw new BusinessException("testId must be null for EXERCISE type");
        }

        Activity exercise = activityRepository.findByIdAndIsDeletedFalse(request.getExerciseId())
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + request.getExerciseId()));

        if (homeworkPersistenceService.existsActiveExerciseInHomework(homework.getId(), request.getExerciseId())) {
            throw new BusinessException("Exercise already added to this homework: " + request.getExerciseId());
        }

        // Structural access check: Exercise.Lesson.Topic.PGS must match Homework.Lesson.Topic.PGS
        ProgramGradeSubject exercisePgs = resolvePgs(exercise.getLesson());
        ProgramGradeSubject homeworkPgs = resolvePgs(homework.getLesson());

        if (!exercisePgs.getId().equals(homeworkPgs.getId())) {
            throw new BusinessException(
                    "Exercise belongs to a different curriculum structure than the homework. "
                    + "Exercise PGS: " + exercisePgs.getId() + ", Homework PGS: " + homeworkPgs.getId());
        }
    }

    private void validateAddTest(Homework homework, HomeworkItemCreateRequest request) {
        if (request.getTestId() == null) {
            throw new BusinessException("testId must not be null for TEST type");
        }
        if (request.getExerciseId() != null) {
            throw new BusinessException("exerciseId must be null for TEST type");
        }

        Optional<QuizEntity> quiz = quizRepository.findById(request.getTestId());
        if (quiz.isEmpty() || quiz.get().getIsDeleted()) {
            throw new NotFoundException("Test not found: " + request.getTestId());
        }

        if (homeworkPersistenceService.existsActiveTestInHomework(homework.getId(), request.getTestId())) {
            throw new BusinessException("Test already added to this homework: " + request.getTestId());
        }

        if (!permissionResolver.hasPermission(PermissionCode.QUIZ_VIEW)) {
            throw new BusinessException("User does not have QUIZ_VIEW permission");
        }
    }

    public void validateDelete(Homework homework) {
        if (!homework.isDraft()) {
            throw new BusinessException("Only draft homework can be deleted, current status: " + homework.getStatus());
        }
    }

    public void validateArchive(Homework homework) {
        if (!homework.isDraft()) {
            throw new BusinessException("Only draft homework can be archived, current status: " + homework.getStatus());
        }
    }

    public HomeworkItemType parseItemType(String type) {
        try {
            return HomeworkItemType.valueOf(type);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new BusinessException("Unknown item type: " + type);
        }
    }

    private ProgramGradeSubject resolvePgs(Lesson lesson) {
        Topic topic = lesson.getTopic();
        return topic.getProgramGradeSubject();
    }
}
