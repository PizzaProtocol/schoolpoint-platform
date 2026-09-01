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
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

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
    private final ExercisePersistencePort exerciseRepository;
    private final SchoolContext schoolContext;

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

        List<ActivityResponse> responses = activities.getContent().stream()
                .map(this::enrichWithData)
                .toList();

        return new org.springframework.data.domain.PageImpl<>(
                responses, activities.getPageable(), activities.getTotalElements());
    }

    public ActivityResponse findById(Long lessonId, Long id) {
        return enrichWithData(requireActivity(lessonId, id));
    }

    public ActivityResponse toResponse(Activity activity) {
        return enrichWithData(activity);
    }

    private ActivityResponse enrichWithData(Activity activity) {
        ActivityResponse response = activityMapper.toResponse(activity);

        Long exerciseId = activity.getExerciseId();
        if (exerciseId != null) {
            List<QuestionEntity> questions = questionRepository
                    .findByExerciseIdAndIsDeletedFalse(exerciseId);

            response.setQuestionCount(questions.size());
            response.setQuestionTypes(questions.stream()
                    .flatMap(q -> q.getVersions().stream())
                    .map(v -> v.getQuestionType().name())
                    .distinct()
                    .toList());

            exerciseRepository.findByIdAndSchoolId(exerciseId, resolveSchoolId())
                    .ifPresent(exercise -> {
                        response.setExerciseTitle(exercise.getTitle());
                        response.setExerciseCode(exercise.getCode());
                    });
        } else {
            response.setQuestionCount(0);
            response.setQuestionTypes(List.of());
        }

        return response;
    }

    private Activity requireActivity(Long lessonId, Long id) {
        return activityRepository.findByIdAndLessonIdAndIsDeletedFalse(id, lessonId)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + id + " in lesson " + lessonId));
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }
}