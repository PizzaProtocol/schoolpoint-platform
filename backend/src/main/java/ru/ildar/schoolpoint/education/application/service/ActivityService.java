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
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.mapper.ActivityMapper;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.ActivityType;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ActivityService {

    private final EducationActivityRepository activityRepository;
    private final EducationLessonRepository lessonRepository;
    private final ActivityMapper activityMapper;
    private final ProgramGradeSubjectGuard programGradeSubjectGuard;
    private final ProgramStructureEditPolicy programStructureEditPolicy;

    public Page<ActivityResponse> findByLesson(Long lessonId, String search, Pageable pageable) {
        getLesson(lessonId);
        return activityRepository.searchByLessonId(lessonId, search, pageable)
                .map(activityMapper::toResponse);
    }

    public ActivityResponse findById(Long lessonId, Long id) {
        return activityMapper.toResponse(getActivity(lessonId, id));
    }

    @Transactional
    public ActivityResponse create(Long lessonId, ActivityCreateRequest request, Long userId) {
        Lesson lesson = getLesson(lessonId);
        programStructureEditPolicy.requireStructureEditable(lesson);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(lesson.getTopic().getProgramGradeSubject());

        validateCodeUniqueness(lessonId, request.getCode(), null);

        Activity activity = new Activity(
            lesson,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            parseActivityType(request.getActivityType()),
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
    public ActivityResponse update(Long lessonId, Long id, ActivityUpdateRequest request, Long userId) {
        Activity activity = getActivity(lessonId, id);
        programStructureEditPolicy.requireStructureEditable(activity);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(activity.getLesson().getTopic().getProgramGradeSubject());

        validateCodeUniqueness(lessonId, activity.getCode(), id);

        activity.update(
            request.getTitle(),
            request.getDescription(),
            parseActivityType(request.getActivityType()),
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
    public void delete(Long lessonId, Long id, Long userId) {
        Activity activity = getActivity(lessonId, id);
        programStructureEditPolicy.requireStructureEditable(activity);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(activity.getLesson().getTopic().getProgramGradeSubject());

        activity.markDeleted(userId);
        activityRepository.save(activity);
        log.info("ACTIVITY_DELETED id={}", id);
    }

    @Transactional
    public void reorder(Long lessonId, ReorderRequest request, Long userId) {
        Lesson lesson = getLesson(lessonId);
        programStructureEditPolicy.requireStructureEditable(lesson);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(lesson.getTopic().getProgramGradeSubject());

        List<Activity> activities = activityRepository.findByLessonIdAndIsDeletedFalseOrderBySortOrderAsc(lessonId);
        ReorderSupport.apply(activities, Activity::getId, Activity::getSortOrder, (a, order) -> a.applySortOrder(order, userId), request);
        activityRepository.saveAll(activities);
        log.info("Reordered Activities: lessonId={}, count={}", lessonId, activities.size());
    }

    private Lesson getLesson(Long lessonId) {
        return lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
    }

    private Activity getActivity(Long lessonId, Long id) {
        return activityRepository.findByIdAndLessonIdAndIsDeletedFalse(id, lessonId)
                .orElseThrow(() -> new NotFoundException("Activity not found: " + id + " in lesson " + lessonId));
    }

    private void validateCodeUniqueness(Long lessonId, String code, Long excludeId) {
        boolean exists = (excludeId == null)
            ? activityRepository.existsByLessonIdAndCodeAndIsDeletedFalse(lessonId, code)
            : activityRepository.existsByLessonIdAndCodeAndIdNotAndIsDeletedFalse(lessonId, code, excludeId);

        if (exists) {
            throw new BusinessException("Activity with code already exists in lesson: " + code);
        }
    }

    private ActivityType parseActivityType(String activityType) {
        try {
            return ActivityType.valueOf(activityType);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new BusinessException("Unknown activity type: " + activityType);
        }
    }
}
