package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

import java.util.List;

/**
 * Единственный персистентный фасад агрегата {@link Activity}.
 * <p>
 * Инкапсулирует <b>все</b> операции JPA-сохранения {@link Activity}.
 * Бизнес-сервисы не знают репозиторий и не вызывают {@code save/saveAll}
 * напрямую.
 */
@Service
@RequiredArgsConstructor
public class ActivityPersistenceService {

    private final EducationActivityRepository activityRepository;

    public Activity save(Activity activity) {
        return activityRepository.save(activity);
    }

    public List<Activity> saveAll(List<Activity> activities) {
        return activityRepository.saveAll(activities);
    }

    public List<Activity> findActiveByLessonOrdered(Long lessonId) {
        return activityRepository.findByLessonIdAndIsDeletedFalseOrderBySortOrderAsc(lessonId);
    }

    public Integer findMaxSortOrderByLessonId(Long lessonId) {
        return activityRepository.findMaxSortOrderByLessonId(lessonId);
    }
}