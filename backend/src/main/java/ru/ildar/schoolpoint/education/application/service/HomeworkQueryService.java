package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemResponse;
import ru.ildar.schoolpoint.education.application.dto.HomeworkResponse;
import ru.ildar.schoolpoint.education.application.mapper.HomeworkItemMapper;
import ru.ildar.schoolpoint.education.application.mapper.HomeworkMapper;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItemType;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class HomeworkQueryService {

    private final HomeworkPersistenceService homeworkPersistenceService;
    private final HomeworkMapper homeworkMapper;
    private final HomeworkItemMapper homeworkItemMapper;
    private final AssessmentQuestionRepository questionRepository;

    public HomeworkResponse getByLesson(Long lessonId) {
        Homework homework = homeworkPersistenceService.findByLessonIdAndNotDeleted(lessonId)
                .orElseThrow(() -> new NotFoundException("Homework not found for lesson: " + lessonId));
        return toResponse(homework);
    }

    public HomeworkResponse getById(Long id) {
        Homework homework = homeworkPersistenceService.findByIdAndNotDeleted(id)
                .orElseThrow(() -> new NotFoundException("Homework not found: " + id));
        return toResponse(homework);
    }

    public HomeworkResponse toResponse(Homework homework) {
        HomeworkResponse response = homeworkMapper.toResponse(homework);

        List<HomeworkItem> items = homeworkPersistenceService.findActiveItemsByHomeworkOrdered(homework.getId());
        List<HomeworkItemResponse> itemResponses = items.stream()
                .map(this::toItemResponse)
                .collect(Collectors.toList());
        response.setItems(itemResponses);

        return response;
    }

    private HomeworkItemResponse toItemResponse(HomeworkItem item) {
        HomeworkItemResponse response = homeworkItemMapper.toResponse(item);

        if (item.getItemType() == HomeworkItemType.EXERCISE && item.getExercise() != null) {
            Activity activity = item.getExercise();
            response.setDifficulty(activity.getDifficulty() != null ? activity.getDifficulty().name() : null);
            response.setPoints(activity.getBasePoints());

            if (activity.getExerciseId() != null) {
                enrichWithQuestionData(response, activity.getExerciseId());
            }
        }

        return response;
    }

    private void enrichWithQuestionData(HomeworkItemResponse response, Long exerciseId) {
        List<QuestionEntity> questions = questionRepository.findByExerciseIdAndIsDeletedFalse(exerciseId);
        response.setQuestionCount(questions.size());
        response.setQuestionTypes(questions.stream()
                .flatMap(q -> q.getVersions().stream())
                .map(v -> v.getQuestionType().name())
                .distinct()
                .toList());
    }
}
