package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.LessonCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.mapper.LessonMapper;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonService {

    private static final String RESOURCE_TYPE = "LESSON";

    private final EducationLessonRepository lessonRepository;
    private final EducationTopicRepository topicRepository;
    private final EducationActivityRepository activityRepository;
    private final LessonMapper lessonMapper;
    private final Audit audit;
    private final ProgramGradeSubjectGuard programGradeSubjectGuard;
    private final ProgramStructureEditPolicy programStructureEditPolicy;

    public Page<LessonResponse> findByTopic(Long topicId, String search, Pageable pageable) {
        getTopic(topicId);
        return lessonRepository.searchByTopicId(topicId, search, pageable)
                .map(lessonMapper::toResponse);
    }

    public LessonResponse findById(Long topicId, Long id) {
        return lessonMapper.toResponse(getLesson(topicId, id));
    }

    @Transactional
    public LessonResponse create(Long topicId, LessonCreateRequest request, Long userId) {
        Topic topic = getTopic(topicId);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(topic.getProgramGradeSubject());

        validateCodeUniqueness(topicId, request.getCode(), null);

        Lesson lesson = new Lesson(
            topic,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            request.getEstimatedMinutes(),
            request.getSortOrder(),
            userId
        );

        Lesson saved = lessonRepository.save(lesson);
        log.info("LESSON_CREATED id={} code={}", saved.getId(), saved.getCode());

        auditLesson(AuditEventType.LESSON_CREATED, saved, userId, ContentDetails.created(
            RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return lessonMapper.toResponse(saved);
    }

    @Transactional
    public LessonResponse update(Long topicId, Long id, LessonUpdateRequest request, Long userId) {
        Lesson lesson = getLesson(topicId, id);
        programStructureEditPolicy.requireStructureEditable(lesson);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(lesson.getTopic().getProgramGradeSubject());

        validateCodeUniqueness(topicId, request.getCode(), id);

        lesson.update(
            request.getTitle(),
            request.getDescription(),
            request.getEstimatedMinutes(),
            request.getSortOrder(),
            userId
        );

        Lesson saved = lessonRepository.save(lesson);
        log.info("LESSON_UPDATED id={}", saved.getId());

        auditLesson(AuditEventType.LESSON_UPDATED, saved, userId, ContentDetails.updated(
            RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return lessonMapper.toResponse(saved);
    }

    @Transactional
    public LessonResponse moveToTopic(Long topicId, Long id, Long newTopicId, Long userId) {
        Lesson lesson = getLesson(topicId, id);
        programStructureEditPolicy.requireStructureEditable(lesson);
        Topic newTopic = getTopic(newTopicId);
        programStructureEditPolicy.requireStructureEditable(newTopic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(lesson.getTopic().getProgramGradeSubject());
        programGradeSubjectGuard.requireActiveProgramGradeSubject(newTopic.getProgramGradeSubject());

        validateCodeUniqueness(newTopicId, lesson.getCode(), id);

        lesson.moveToTopic(newTopic, userId);

        Lesson saved = lessonRepository.save(lesson);
        log.info("LESSON_MOVED id={} toTopic={}", saved.getId(), newTopicId);

        // Перенос между темами считается обновлением урока.
        // Отдельное событие LESSON_MOVED отсутствует в AuditEventType.
        auditLesson(AuditEventType.LESSON_UPDATED, saved, userId, ContentDetails.updated(
            RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return lessonMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long topicId, Long id, Long userId) {
        Lesson lesson = getLesson(topicId, id);
        programStructureEditPolicy.requireStructureEditable(lesson);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(lesson.getTopic().getProgramGradeSubject());

        if (activityRepository.existsByLessonIdAndIsDeletedFalse(id)) {
            throw new ResourceHasActiveChildrenException(
                    "Lesson", "Activity",
                    "Cannot delete lesson: it has active activities. Delete them first.");
        }

        lesson.markDeleted(userId);
        lessonRepository.save(lesson);
        log.info("LESSON_DELETED id={}", id);

        auditLesson(AuditEventType.LESSON_DELETED, lesson, userId, ContentDetails.deleted(
            RESOURCE_TYPE, String.valueOf(id), lesson.getTitle()));
    }

    @Transactional
    public void reorder(Long topicId, ReorderRequest request, Long userId) {
        Topic topic = getTopic(topicId);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(topic.getProgramGradeSubject());

        List<Lesson> lessons = lessonRepository.findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(topicId);
        ReorderSupport.apply(lessons, Lesson::getId, Lesson::getSortOrder, (l, order) -> l.applySortOrder(order, userId), request);
        lessonRepository.saveAll(lessons);
        log.info("Reordered Lessons: topicId={}, count={}", topicId, lessons.size());

        audit.record()
            .custom(AuditEventType.LESSON_UPDATED, RESOURCE_TYPE, String.valueOf(topicId), topic.getTitle(),
                    ContentDetails.reordered(RESOURCE_TYPE, lessons.size()))
            .by(userId, null, null, null)
            .commit();
    }

    private Lesson getLesson(Long topicId, Long id) {
        return lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(id, topicId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + id + " in topic " + topicId));
    }

    private Topic getTopic(Long topicId) {
        return topicRepository.findByIdAndIsDeletedFalse(topicId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
    }

    private void validateCodeUniqueness(Long topicId, String code, Long excludeId) {
        boolean exists = (excludeId == null)
            ? lessonRepository.existsByTopicIdAndCodeAndIsDeletedFalse(topicId, code)
            : lessonRepository.existsByTopicIdAndCodeAndIdNotAndIsDeletedFalse(topicId, code, excludeId);

        if (exists) {
            throw new BusinessException("Lesson with code already exists in topic: " + code);
        }
    }

    private void auditLesson(AuditEventType eventType, Lesson lesson, Long userId, ContentDetails details) {
        audit.record()
            .custom(eventType, RESOURCE_TYPE, String.valueOf(lesson.getId()), lesson.getTitle(), details)
            .by(userId, null, null, null)
            .commit();
    }
}
