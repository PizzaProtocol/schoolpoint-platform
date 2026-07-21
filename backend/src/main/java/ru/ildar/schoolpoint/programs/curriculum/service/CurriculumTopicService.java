package ru.ildar.schoolpoint.programs.curriculum.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicOrderItem;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicPatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicResponse;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeSubjectEntity;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumTopicEntity;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeSubjectRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumTopicRepository;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class CurriculumTopicService {

    private final CurriculumTopicRepository topicRepository;
    private final CurriculumGradeSubjectRepository gradeSubjectRepository;
    private final Audit audit;

    @Transactional(readOnly = true)
    public CurriculumTopicResponse findById(Long id) {
        CurriculumTopicEntity entity = topicRepository.findDetailedById(id)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + id));
        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public List<CurriculumTopicResponse> findByCurriculumGradeSubjectId(Long parentId) {
        return topicRepository.findByCurriculumGradeSubjectIdOrderBySortOrderAscIdAsc(parentId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public CurriculumTopicResponse create(Long parentId, CurriculumTopicRequest request,
                                           CurrentUser currentUser) {
        CurriculumGradeSubjectEntity parent = gradeSubjectRepository.findById(parentId)
                .orElseThrow(() -> new NotFoundException(
                        "Curriculum grade subject not found: " + parentId));

        validateNoDuplicateName(parentId, request.name());

        int sortOrder = request.sortOrder() != null
                ? request.sortOrder()
                : determineNextSortOrder(parentId);

        CurriculumTopicEntity entity = new CurriculumTopicEntity(
                parent, request.name(), request.code(), request.description(), sortOrder);

        CurriculumTopicEntity saved = topicRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_CREATED, "TOPIC", saved.getId().toString(), saved.getName(),
                    ContentDetails.created("TOPIC", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Topic created: id={}, name={}, parentId={}",
                saved.getId(), saved.getName(), parentId);

        return toResponse(saved);
    }

    @Transactional
    public CurriculumTopicResponse patch(Long parentId, Long id, CurriculumTopicPatchRequest request,
                                          CurrentUser currentUser) {
        CurriculumTopicEntity entity = getTopic(parentId, id);

        if (request.isVersionSet()) {
            if (!request.getVersion().equals(entity.getVersion())) {
                throw new BusinessException("Topic was modified by another user. "
                        + "Expected version " + request.getVersion()
                        + " but was " + entity.getVersion());
            }
        }

        if (request.isNameSet()) {
            if (!entity.getName().equals(request.getName())) {
                validateNoDuplicateNameExcludingSelf(
                        entity.getCurriculumGradeSubject().getId(), request.getName(), id);
            }
            entity.rename(request.getName());
        }

        if (request.isCodeSet()) {
            entity.updateCode(request.getCode());
        }

        if (request.isDescriptionSet()) {
            entity.updateDescription(request.getDescription());
        }

        if (request.isSortOrderSet()) {
            entity.reorder(request.getSortOrder());
        }

        CurriculumTopicEntity saved = topicRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, "TOPIC", saved.getId().toString(), saved.getName(),
                    ContentDetails.updated("TOPIC", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Topic updated: id={}, name={}", saved.getId(), saved.getName());

        return toResponse(saved);
    }

    @Transactional
    public CurriculumTopicResponse activate(Long parentId, Long id, CurrentUser currentUser) {
        CurriculumTopicEntity entity = getTopic(parentId, id);
        entity.activate();
        CurriculumTopicEntity saved = topicRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, "TOPIC", saved.getId().toString(), saved.getName(),
                    ContentDetails.activated("TOPIC", saved.getId().toString(), saved.getName()))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public CurriculumTopicResponse deactivate(Long parentId, Long id, CurrentUser currentUser) {
        CurriculumTopicEntity entity = getTopic(parentId, id);
        entity.deactivate();
        CurriculumTopicEntity saved = topicRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, "TOPIC", saved.getId().toString(), saved.getName(),
                    ContentDetails.deactivated("TOPIC", saved.getId().toString(), saved.getName()))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public List<CurriculumTopicResponse> reorder(Long parentId, List<CurriculumTopicOrderItem> items,
                                                  CurrentUser currentUser) {
        if (items == null || items.isEmpty()) {
            throw new BusinessException("Reorder items list must not be empty");
        }

        List<CurriculumTopicEntity> topics = topicRepository
                .findByCurriculumGradeSubjectIdOrderBySortOrderAscIdAsc(parentId);

        if (topics.size() != items.size()) {
            throw new BusinessException("Reorder must include all " + topics.size()
                    + " topics, but got " + items.size());
        }

        Set<Long> topicIds = new HashSet<>();
        Set<Integer> orders = new HashSet<>();
        for (CurriculumTopicOrderItem item : items) {
            if (!topicIds.add(item.topicId())) {
                throw new BusinessException("Duplicate topicId: " + item.topicId());
            }
            if (!orders.add(item.sortOrder())) {
                throw new BusinessException("Duplicate sort order: " + item.sortOrder());
            }
        }

        int n = items.size();
        for (int i = 0; i < n; i++) {
            if (!orders.contains(i)) {
                throw new BusinessException(
                        "Sort orders must form a contiguous sequence starting from 0. Missing: " + i);
            }
        }

        Map<Long, CurriculumTopicEntity> topicMap = topics.stream()
                .collect(Collectors.toMap(CurriculumTopicEntity::getId, Function.identity()));

        for (CurriculumTopicOrderItem item : items) {
            CurriculumTopicEntity topic = topicMap.get(item.topicId());
            if (topic == null) {
                throw new NotFoundException("Topic not found: " + item.topicId());
            }
            if (!topic.getCurriculumGradeSubject().getId().equals(parentId)) {
                throw new BusinessException("Topic " + item.topicId()
                        + " does not belong to subject " + parentId);
            }
            topic.reorder(item.sortOrder());
        }

        topicRepository.saveAll(topics);

        audit.record()
            .custom(AuditEventType.TOPIC_UPDATED, "TOPIC", String.valueOf(parentId), "Topics reordered for subject " + parentId,
                    ContentDetails.reordered("TOPIC", items.size()))
            .commit();

        log.info("Topics reordered: parentId={}, items={}", parentId, items.size());

        return topics.stream()
                .sorted(Comparator.comparingInt(CurriculumTopicEntity::getSortOrder)
                        .thenComparingLong(CurriculumTopicEntity::getId))
                .map(this::toResponse)
                .toList();
    }

    private CurriculumTopicEntity getTopic(Long parentId, Long topicId) {
        CurriculumTopicEntity entity = topicRepository.findDetailedById(topicId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
        if (!entity.getCurriculumGradeSubject().getId().equals(parentId)) {
            throw new NotFoundException("Topic " + topicId
                    + " not found in subject " + parentId);
        }
        return entity;
    }

    private void validateNoDuplicateName(Long parentId, String name) {
        if (topicRepository.existsByCurriculumGradeSubjectIdAndNameIgnoreCase(parentId, name)) {
            throw new BusinessException("A topic with name '" + name
                    + "' already exists in this subject");
        }
    }

    private void validateNoDuplicateNameExcludingSelf(Long parentId, String name, Long excludeId) {
        if (topicRepository.existsByCurriculumGradeSubjectIdAndNameIgnoreCaseAndIdNot(
                parentId, name, excludeId)) {
            throw new BusinessException("A topic with name '" + name
                    + "' already exists in this subject");
        }
    }

    private int determineNextSortOrder(Long parentId) {
        return topicRepository.findMaxSortOrderByCurriculumGradeSubjectId(parentId)
                .map(max -> max + 1)
                .orElse(0);
    }

    private CurriculumTopicResponse toResponse(CurriculumTopicEntity entity) {
        return new CurriculumTopicResponse(
                entity.getId(),
                entity.getCurriculumGradeSubject().getId(),
                entity.getName(),
                entity.getCode(),
                entity.getDescription(),
                entity.getSortOrder(),
                entity.isActive(),
                entity.getVersion(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
