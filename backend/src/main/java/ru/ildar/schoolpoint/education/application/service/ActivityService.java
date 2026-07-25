package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ActivityMapper;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ActivityService {

    private final EducationActivityRepository activityRepository;
    private final EducationLessonRepository lessonRepository;
    private final ActivityMapper activityMapper;

    public Page<ActivityResponse> findByLesson(Long lessonId, Pageable pageable) {
        return activityRepository.findByLessonIdAndIsDeletedFalse(lessonId, pageable)
                .map(activityMapper::toResponse);
    }

    public ActivityResponse findById(Long id) {
        return activityMapper.toResponse(getActivity(id));
    }

    @Transactional
    public ActivityResponse create(ActivityCreateRequest request, Long userId) {
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(request.getLessonId())
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + request.getLessonId()));

        validateCodeUniqueness(request.getLessonId(), request.getCode(), null);

        Activity activity = new Activity(
            lesson,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            request.getActivityType(),
            request.getSortOrder(),
            userId
        );

        if (request.getQuizId() != null) {
            activity.setQuizId(request.getQuizId());
        }
        if (request.getMediaId() != null) {
            activity.setMediaId(request.getMediaId());
        }

        Activity saved = activityRepository.save(activity);
        log.info("ACTIVITY_CREATED id={} code={}", saved.getId(), saved.getCode());

        return activityMapper.toResponse(saved);
    }

    @Transactional
    public ActivityResponse update(Long id, ActivityUpdateRequest request, Long userId) {
        Activity activity = getActivity(id);

        Long lessonId = activity.getLesson().getId();
        validateCodeUniqueness(lessonId, activity.getCode(), id);

        activity.update(
            request.getTitle(),
            request.getDescription(),
            request.getActivityType(),
            request.getSortOrder(),
            userId
        );

        if (request.getQuizId() != null) {
            activity.setQuizId(request.getQuizId());
        }
        if (request.getMediaId() != null) {
            activity.setMediaId(request.getMediaId());
        }

        Activity saved = activityRepository.save(activity);
        log.info("ACTIVITY_UPDATED id={}", saved.getId());

        return activityMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Activity activity = getActivity(id);

        activity.markDeleted(userId);
        activityRepository.save(activity);
        log.info("ACTIVITY_DELETED id={}", id);
    }

    private Activity getActivity(Long id) {
        return activityRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + id));
    }

    private void validateCodeUniqueness(Long lessonId, String code, Long excludeId) {
        boolean exists = (excludeId == null)
            ? activityRepository.existsByLessonIdAndCodeAndIsDeletedFalse(lessonId, code)
            : activityRepository.existsByLessonIdAndCodeAndIdNotAndIsDeletedFalse(lessonId, code, excludeId);

        if (exists) {
            throw new BusinessException("Activity with code already exists in lesson: " + code);
        }
    }
}
