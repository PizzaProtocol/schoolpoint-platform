package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class TopicService {

    private static final String RESOURCE_TYPE = "TOPIC";

    private final EducationTopicRepository topicRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;
    private final TopicMapper topicMapper;
    private final Audit audit;
    private final TopicSnapshotService topicSnapshotService;
    private final ProgramGradeSubjectGuard programGradeSubjectGuard;
    private final ProgramStructureEditPolicy programStructureEditPolicy;

    public Page<TopicResponse> findByProgramGradeSubject(Long subjectId, String search, TopicStatus status, Pageable pageable) {
        Page<Topic> page = topicRepository.search(subjectId, search, status, pageable);
        return new PageImpl<>(enrichTopics(page.getContent()), pageable, page.getTotalElements());
    }

    public TopicResponse findById(Long subjectId, Long id) {
        return toResponseWithCounts(findTopicInProgramGradeSubject(subjectId, id));
    }

    @Transactional
    public TopicResponse create(Long subjectId, TopicCreateRequest request, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        programStructureEditPolicy.requireStructureEditable(pgs);

        validateCodeUniqueness(subjectId, request.getCode(), null);
        validateSortOrderUniqueness(subjectId, request.getSortOrder(), null);

        Topic topic = new Topic(
            pgs,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            request.getEstimatedHours(),
            request.getVisibilityScope(),
            userId
        );

        Topic saved = topicRepository.save(topic);
        log.info("Created Topic: id={}, code={}, subjectId={}", saved.getId(), saved.getCode(), subjectId);

        recordAudit(AuditEventType.TOPIC_CREATED, saved, userId,
                ContentDetails.created(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return toResponseWithCounts(saved);
    }

    @Transactional
    public TopicResponse update(Long subjectId, Long id, TopicUpdateRequest request, Long userId) {
        Topic topic = findTopicInProgramGradeSubject(subjectId, id);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);

        validateSortOrderUniqueness(subjectId, request.getSortOrder(), id);

        topic.update(
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            request.getEstimatedHours(),
            userId
        );

        Topic saved = topicRepository.save(topic);
        log.info("Updated Topic: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_UPDATED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return toResponseWithCounts(saved);
    }

    @Transactional
    public TopicResponse publish(Long subjectId, Long id, Long userId) {
        Topic topic = findTopicInProgramGradeSubject(subjectId, id);
        programStructureEditPolicy.requireStructureEditable(topic);
        ProgramGradeSubject pgs = resolveProgramGradeSubject(subjectId);

        topic.publish(pgs.getIsActive(), topicSnapshotService.createSnapshot(topic), userId);
        Topic saved = topicRepository.save(topic);
        log.info("Published Topic: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_PUBLISHED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return toResponseWithCounts(saved);
    }

    @Transactional
    public TopicResponse archive(Long subjectId, Long id, Long userId) {
        Topic topic = findTopicInProgramGradeSubject(subjectId, id);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        topic.archive(userId);
        Topic saved = topicRepository.save(topic);
        log.info("Archived Topic: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_ARCHIVED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return toResponseWithCounts(saved);
    }

    @Transactional
    public TopicResponse restore(Long subjectId, Long id, Long userId) {
        Topic topic = findTopicInProgramGradeSubject(subjectId, id);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        topic.restore(userId);
        Topic saved = topicRepository.save(topic);
        log.info("Restored Topic to DRAFT: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_RESTORED, saved, userId,
                ContentDetails.restored(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return toResponseWithCounts(saved);
    }

    @Transactional
    public TopicResponse changeVisibility(Long subjectId, Long id, TopicVisibilityChangeRequest request, Long userId) {
        Topic topic = findTopicInProgramGradeSubject(subjectId, id);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        topic.changeVisibility(request.getVisibilityScope(), userId);

        Topic saved = topicRepository.save(topic);
        log.info("Changed Topic visibility: id={}, scope={}", saved.getId(), request.getVisibilityScope());

        recordAudit(AuditEventType.TOPIC_VISIBILITY_CHANGED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return toResponseWithCounts(saved);
    }

    @Transactional
    public void delete(Long subjectId, Long id, Long userId) {
        Topic topic = findTopicInProgramGradeSubject(subjectId, id);
        programStructureEditPolicy.requireStructureEditable(topic);
        programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);

        if (lessonRepository.existsByTopicIdAndIsDeletedFalse(id)) {
            throw new ResourceHasActiveChildrenException(
                    "Topic", "Lesson",
                    "Cannot delete topic: it has active lessons. Delete them first.");
        }

        topic.markDeleted(userId);
        Topic saved = topicRepository.save(topic);
        log.info("Deleted Topic: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_DELETED, saved, userId,
                ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));
    }

    @Transactional
    public void reorder(Long subjectId, ReorderRequest request, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        programStructureEditPolicy.requireStructureEditable(pgs);

        List<Topic> topics = topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(subjectId);
        ReorderSupport.apply(topics, Topic::getId, Topic::getSortOrder, (t, order) -> t.applySortOrder(order, userId), request);
        topicRepository.saveAll(topics);
        log.info("Reordered Topics: subjectId={}, count={}", subjectId, topics.size());

        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, RESOURCE_TYPE, String.valueOf(subjectId), pgs.getSubject().getName(),
                    ContentDetails.reordered(RESOURCE_TYPE, topics.size()))
            .by(userId, null, null, null)
            .commit();
    }

    private List<TopicResponse> enrichTopics(List<Topic> topics) {
        if (topics.isEmpty()) {
            return List.of();
        }
        List<Long> ids = topics.stream().map(Topic::getId).toList();
        Map<Long, Long> lessonCounts = toCountMap(lessonRepository.countByTopicIdsGrouped(ids));
        Map<Long, Long> activityCounts = toCountMap(activityRepository.countByTopicIdsGrouped(ids));
        return topics.stream()
                .map(t -> {
                    TopicResponse response = topicMapper.toResponse(t);
                    response.setLessonCount(lessonCounts.getOrDefault(t.getId(), 0L).intValue());
                    response.setActivityCount(activityCounts.getOrDefault(t.getId(), 0L).intValue());
                    return response;
                })
                .toList();
    }

    private TopicResponse toResponseWithCounts(Topic topic) {
        TopicResponse response = topicMapper.toResponse(topic);
        response.setLessonCount((int) lessonRepository.countByTopicIdAndIsDeletedFalse(topic.getId()));
        response.setActivityCount((int) activityRepository.countByLessonTopicIdAndIsDeletedFalse(topic.getId()));
        return response;
    }

    private static Map<Long, Long> toCountMap(List<Object[]> rows) {
        return rows.stream().collect(Collectors.toMap(
                row -> (Long) row[0],
                row -> (Long) row[1],
                Long::sum
        ));
    }

    private void recordAudit(AuditEventType eventType, Topic topic, Long userId, AuditDetails details) {
        audit.record()
            .custom(eventType, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(), details)
            .by(userId, null, null, null)
            .commit();
    }

    private Topic findTopicInProgramGradeSubject(Long subjectId, Long topicId) {
        return topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(topicId, subjectId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
    }

    /**
     * Загружает активную цепочку родителя без проверки isActive.
     * Инвариант «родитель активен» выполняет доменная сущность Topic в publish().
     */
    private ProgramGradeSubject resolveProgramGradeSubject(Long id) {
        ProgramGradeSubject pgs = programGradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + id));
        if (pgs.getProgramGrade().isDeleted()
                || pgs.getProgramGrade().getProgram().isDeleted()) {
            throw new NotFoundException("ProgramGradeSubject not found: " + id);
        }
        return pgs;
    }

    /**
     * Validates uniqueness of {@code code} within the program grade subject.
     * <p>
     * When {@code excludeId} is non-null (update scenario), the check excludes
     * the topic being updated to avoid false conflict with its own code.
     * Currently only create (excludeId=null) is used because code is immutable,
     * but the parameter is kept for future scenarios (e.g. admin override).
     */
    private void validateCodeUniqueness(Long subjectId, String code, Long excludeId) {
        if (excludeId == null) {
            if (topicRepository.existsByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(subjectId, code)) {
                throw new BusinessException("Topic with code already exists in this subject: " + code);
            }
        } else {
            if (topicRepository.existsByProgramGradeSubjectIdAndCodeAndIdNotAndIsDeletedFalse(subjectId, code, excludeId)) {
                throw new BusinessException("Topic with code already exists in this subject: " + code);
            }
        }
    }

    /**
     * Validates uniqueness of {@code sortOrder} within the program grade subject.
     * <p>
     * When {@code excludeId} is non-null (update scenario), the check excludes
     * the topic being updated to avoid false conflict with its own sort order.
     */
    private void validateSortOrderUniqueness(Long subjectId, Integer sortOrder, Long excludeId) {
        if (excludeId == null) {
            if (topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIsDeletedFalse(subjectId, sortOrder)) {
                throw new BusinessException("Topic with sort order already exists in this subject: " + sortOrder);
            }
        } else {
            if (topicRepository.existsByProgramGradeSubjectIdAndSortOrderAndIdNotAndIsDeletedFalse(subjectId, sortOrder, excludeId)) {
                throw new BusinessException("Topic with sort order already exists in this subject: " + sortOrder);
            }
        }
    }
}
