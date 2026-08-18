package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.mapper.ActivityMapper;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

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

        return activities.map(activityMapper::toResponse);
    }

    public ActivityResponse findById(Long lessonId, Long id) {
        return toResponse(requireActivity(lessonId, id));
    }

    public ActivityResponse toResponse(Activity activity) {
        return activityMapper.toResponse(activity);
    }

    private Activity requireActivity(Long lessonId, Long id) {
        return activityRepository.findByIdAndLessonIdAndIsDeletedFalse(id, lessonId)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + id + " in lesson " + lessonId));
    }
}