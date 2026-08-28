package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.mapper.ActivityMapper;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

import java.util.List;
import java.util.Locale;

/**
 * Единственное место построения {@link ActivityResponse} (CQRS: read side).
 * <p>
 * Отвечает только за чтение активностей. Командные сервисы не знают деталей
 * построения DTO и не работают с репозиторием напрямую.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ActivityQueryService {

    private final EducationActivityRepository activityRepository;
    private final ActivityMapper activityMapper;
    private final AssessmentQuestionRepository questionRepository;

    public Page<ActivityResponse> findByLesson(Long lessonId, String search, Pageable pageable) {
        Page<Activity> activities;

        if (search == null || search.isBlank()) {
            activities = activityRepository.findByLessonIdAndIsDeletedFalse(
                    lessonId,
                    pageable
            );
        } else {
            String searchPattern =
                    "%" + search.trim().toLowerCase(Locale.ROOT) + "%";

            activities = activityRepository.searchByLessonId(
                    lessonId,
                    searchPattern,
                    pageable
            );
        }

        return activities.map(this::enrichWithQuestionData);
    }

    public ActivityResponse findById(Long lessonId, Long id) {
        return enrichWithQuestionData(requireActivity(lessonId, id));
    }

    public ActivityResponse toResponse(Activity activity) {
        return enrichWithQuestionData(activity);
    }

    private ActivityResponse enrichWithQuestionData(Activity activity) {
        ActivityResponse response = activityMapper.toResponse(activity);

        List<QuestionEntity> questions = questionRepository
                .findByActivityIdAndIsDeletedFalse(activity.getId());

        response.setQuestionCount(questions.size());
        response.setQuestionTypes(questions.stream()
                .flatMap(q -> q.getVersions().stream())
                .map(v -> v.getQuestionType().name())
                .distinct()
                .toList());

        return response;
    }

    private Activity requireActivity(Long lessonId, Long id) {
        return activityRepository.findByIdAndLessonIdAndIsDeletedFalse(id, lessonId)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + id + " in lesson " + lessonId));
    }
}