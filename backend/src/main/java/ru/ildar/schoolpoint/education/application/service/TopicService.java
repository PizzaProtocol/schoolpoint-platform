package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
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
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class TopicService {

    private static final String RESOURCE_TYPE = "TOPIC";

    private final EducationTopicRepository topicRepository;
    private final EducationCurriculumRepository curriculumRepository;
    private final EducationLessonRepository lessonRepository;
    private final TopicMapper topicMapper;
    private final Audit audit;
    private final TopicSnapshotService topicSnapshotService;

    public Page<TopicResponse> findByCurriculum(Long curriculumId, Pageable pageable) {
        return topicRepository.findByCurriculumIdAndIsDeletedFalse(curriculumId, pageable)
                .map(topicMapper::toResponse);
    }

    public TopicResponse findById(Long curriculumId, Long id) {
        return topicRepository.findByIdAndCurriculumIdAndIsDeletedFalse(id, curriculumId)
                .map(topicMapper::toResponse)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));
    }

    @Transactional
    public TopicResponse create(Long curriculumId, TopicCreateRequest request, Long userId) {
        Curriculum curriculum = getActiveCurriculum(curriculumId);

        if (curriculum.getStatus() == CurriculumStatus.ARCHIVED) {
            throw new BusinessException("Cannot create topic in archived curriculum");
        }

        validateCodeUniqueness(curriculumId, request.getCode(), null);
        validateSortOrderUniqueness(curriculumId, request.getSortOrder(), null);

        Topic topic = new Topic(
            curriculum,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            request.getEstimatedHours(),
            request.getVisibilityScope(),
            userId
        );

        Topic saved = topicRepository.save(topic);
        log.info("Created Topic: id={}, code={}, curriculumId={}", saved.getId(), saved.getCode(), curriculumId);

        recordAudit(AuditEventType.TOPIC_CREATED, saved, userId,
                ContentDetails.created(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse update(Long curriculumId, Long id, TopicUpdateRequest request, Long userId) {
        Topic topic = findTopicInCurriculum(curriculumId, id);

        validateSortOrderUniqueness(curriculumId, request.getSortOrder(), id);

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

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse publish(Long curriculumId, Long id, Long userId) {
        Topic topic = findTopicInCurriculum(curriculumId, id);

        topic.publish(topicSnapshotService.createSnapshot(topic), userId);
        Topic saved = topicRepository.save(topic);
        log.info("Published Topic: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_PUBLISHED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse archive(Long curriculumId, Long id, Long userId) {
        Topic topic = findTopicInCurriculum(curriculumId, id);
        topic.archive(userId);
        Topic saved = topicRepository.save(topic);
        log.info("Archived Topic: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_ARCHIVED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse restore(Long curriculumId, Long id, Long userId) {
        Topic topic = findTopicInCurriculum(curriculumId, id);
        topic.restore(userId);
        Topic saved = topicRepository.save(topic);
        log.info("Restored Topic to DRAFT: id={}", saved.getId());

        recordAudit(AuditEventType.TOPIC_RESTORED, saved, userId,
                ContentDetails.restored(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse changeVisibility(Long curriculumId, Long id, TopicVisibilityChangeRequest request, Long userId) {
        Topic topic = findTopicInCurriculum(curriculumId, id);
        topic.changeVisibility(request.getVisibilityScope(), userId);

        Topic saved = topicRepository.save(topic);
        log.info("Changed Topic visibility: id={}, scope={}", saved.getId(), request.getVisibilityScope());

        recordAudit(AuditEventType.TOPIC_VISIBILITY_CHANGED, saved, userId,
                ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()));

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long curriculumId, Long id, Long userId) {
        Topic topic = findTopicInCurriculum(curriculumId, id);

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

    private void recordAudit(AuditEventType eventType, Topic topic, Long userId, AuditDetails details) {
        audit.record()
            .custom(eventType, RESOURCE_TYPE, String.valueOf(topic.getId()), topic.getTitle(), details)
            .by(userId, null, null, null)
            .commit();
    }

    private Topic findTopicInCurriculum(Long curriculumId, Long topicId) {
        return topicRepository.findByIdAndCurriculumIdAndIsDeletedFalse(topicId, curriculumId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
    }

    private Curriculum getActiveCurriculum(Long id) {
        Curriculum curriculum = curriculumRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));
        ProgramGradeSubject pgs = curriculum.getProgramGradeSubject();
        if (pgs.isDeleted() || pgs.getProgramGrade().isDeleted()
                || pgs.getProgramGrade().getProgram().isDeleted()) {
            throw new NotFoundException("Curriculum not found: " + id);
        }
        return curriculum;
    }

    /**
     * Validates uniqueness of {@code code} within the curriculum.
     * <p>
     * When {@code excludeId} is non-null (update scenario), the check excludes
     * the topic being updated to avoid false conflict with its own code.
     * Currently only create (excludeId=null) is used because code is immutable,
     * but the parameter is kept for future scenarios (e.g. admin override).
     */
    private void validateCodeUniqueness(Long curriculumId, String code, Long excludeId) {
        if (excludeId == null) {
            if (topicRepository.existsByCurriculumIdAndCodeAndIsDeletedFalse(curriculumId, code)) {
                throw new BusinessException("Topic with code already exists in this curriculum: " + code);
            }
        } else {
            if (topicRepository.existsByCurriculumIdAndCodeAndIdNotAndIsDeletedFalse(curriculumId, code, excludeId)) {
                throw new BusinessException("Topic with code already exists in this curriculum: " + code);
            }
        }
    }

    /**
     * Validates uniqueness of {@code sortOrder} within the curriculum.
     * <p>
     * When {@code excludeId} is non-null (update scenario), the check excludes
     * the topic being updated to avoid false conflict with its own sort order.
     */
    private void validateSortOrderUniqueness(Long curriculumId, Integer sortOrder, Long excludeId) {
        if (excludeId == null) {
            if (topicRepository.existsByCurriculumIdAndSortOrderAndIsDeletedFalse(curriculumId, sortOrder)) {
                throw new BusinessException("Topic with sort order already exists in this curriculum: " + sortOrder);
            }
        } else {
            if (topicRepository.existsByCurriculumIdAndSortOrderAndIdNotAndIsDeletedFalse(curriculumId, sortOrder, excludeId)) {
                throw new BusinessException("Topic with sort order already exists in this curriculum: " + sortOrder);
            }
        }
    }
}
