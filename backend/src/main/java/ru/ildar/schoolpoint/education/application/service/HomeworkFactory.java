package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItemType;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.assessment.domain.QuizEntity;
import ru.ildar.schoolpoint.assessment.domain.QuizRepository;

@Service
@RequiredArgsConstructor
public class HomeworkFactory {

    private final EducationActivityRepository activityRepository;
    private final QuizRepository quizRepository;

    public Homework create(Lesson lesson, Long userId) {
        return new Homework(lesson, userId);
    }

    public HomeworkItem createItem(Homework homework, HomeworkItemCreateRequest request, int sortOrder, Long userId) {
        HomeworkItemType type = HomeworkItemType.valueOf(request.getType());

        if (type == HomeworkItemType.EXERCISE) {
            var exercise = activityRepository.findByIdAndIsDeletedFalse(request.getExerciseId())
                    .orElseThrow(() -> new ru.ildar.schoolpoint.common.exception.NotFoundException(
                            "Exercise not found: " + request.getExerciseId()));
            return new HomeworkItem(homework, exercise, sortOrder, userId);
        } else {
            var quiz = quizRepository.findById(request.getTestId())
                    .orElseThrow(() -> new ru.ildar.schoolpoint.common.exception.NotFoundException(
                            "Test not found: " + request.getTestId()));
            return new HomeworkItem(homework, quiz, sortOrder, userId);
        }
    }
}
