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
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class TopicService {

    private final EducationTopicRepository topicRepository;
    private final EducationGradeSubjectRepository gradeSubjectRepository;
    private final TopicMapper topicMapper;
    private final Audit audit;

    public Page<TopicResponse> search(String search, Pageable pageable) {
        return topicRepository.search(search, pageable)
                .map(topicMapper::toResponse);
    }

    public Page<TopicResponse> findByGradeSubject(Long gradeSubjectId, Pageable pageable) {
        return topicRepository.findByGradeSubjectIdAndIsDeletedFalse(gradeSubjectId, pageable)
                .map(topicMapper::toResponse);
    }

    public TopicResponse findById(Long id) {
        return topicRepository.findByIdAndIsDeletedFalse(id)
                .map(topicMapper::toResponse)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));
    }

    @Transactional
    public TopicResponse create(TopicCreateRequest request, Long userId) {
        GradeSubject gradeSubject = gradeSubjectRepository.findByIdAndIsDeletedFalse(request.getGradeSubjectId())
                .orElseThrow(() -> new NotFoundException("GradeSubject not found: " + request.getGradeSubjectId()));

        validateCodeUniqueness(request.getGradeSubjectId(), request.getCode(), null);

        Topic topic = new Topic(
            gradeSubject,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            userId
        );

        Topic saved = topicRepository.save(topic);
        log.info("Created Topic: id={}, code={}", saved.getId(), saved.getCode());

        audit.record()
            .custom(AuditEventType.TOPIC_CREATED, "TOPIC", String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.created("TOPIC", String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse update(Long id, TopicUpdateRequest request, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));

        Long gradeSubjectId = topic.getGradeSubject().getId();
        validateCodeUniqueness(gradeSubjectId, request.getCode(), id);

        topic.update(
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            userId
        );

        Topic saved = topicRepository.save(topic);
        log.info("Updated Topic: id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, "TOPIC", String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated("TOPIC", String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));

        topic.markDeleted(userId);
        topicRepository.save(topic);
        log.info("Deleted Topic: id={}", id);

        audit.record()
            .custom(AuditEventType.TOPIC_DELETED, "TOPIC", String.valueOf(id), topic.getTitle(),
                    ContentDetails.deleted("TOPIC", String.valueOf(id), topic.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public TopicResponse publish(Long id, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));

        topic.publish(null, userId);
        Topic saved = topicRepository.save(topic);
        log.info("Published Topic: id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.TOPIC_PUBLISHED, "TOPIC", String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated("TOPIC", String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return topicMapper.toResponse(saved);
    }

    @Transactional
    public TopicResponse unpublish(Long id, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));

        topic.unpublish(userId);
        Topic saved = topicRepository.save(topic);
        log.info("Unpublished Topic: id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.TOPIC_UNPUBLISHED, "TOPIC", String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated("TOPIC", String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return topicMapper.toResponse(saved);
    }

    private void validateCodeUniqueness(Long gradeSubjectId, String code, Long excludeId) {
        if (excludeId == null) {
            if (topicRepository.existsByGradeSubjectIdAndCodeAndIsDeletedFalse(gradeSubjectId, code)) {
                throw new BusinessException("Topic with code already exists in grade subject: " + code);
            }
        } else {
            if (topicRepository.existsByGradeSubjectIdAndCodeAndIdNotAndIsDeletedFalse(gradeSubjectId, code, excludeId)) {
                throw new BusinessException("Topic with code already exists in grade subject: " + code);
            }
        }
    }
}
