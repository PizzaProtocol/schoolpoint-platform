package ru.ildar.schoolpoint.audit.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dto.AuditEventMapper;
import ru.ildar.schoolpoint.audit.dto.AuditEventResponse;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;
import ru.ildar.schoolpoint.audit.specification.AuditEventSpecification;

/**
 * Сервис для построения Timeline сущности —
 * хронологической ленты всех событий по конкретному ресурсу.
 *
 * <p>Координирует поиск: валидирует параметры, дополняет Pageable
 * сортировкой по умолчанию (occurredAt ASC) и делегирует построение
 * запроса в {@link AuditEventSpecification}.
 *
 * <p>Не содержит Criteria API.
 */
@Service
public class AuditTimelineService {

    private static final String DEFAULT_SORT_FIELD = "occurredAt";

    private final AuditEventRepository repository;
    private final AuditEventMapper mapper;

    public AuditTimelineService(AuditEventRepository repository,
                                 AuditEventMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public Page<AuditEventResponse> getTimeline(String resourceType, String resourceId, Pageable pageable) {
        validateParam("resourceType", resourceType);
        validateParam("resourceId", resourceId);

        Pageable sorted = ensureDefaultSort(pageable);
        return repository.findAll(AuditEventSpecification.byResource(resourceType, resourceId), sorted)
            .map(mapper::toResponse);
    }

    @Transactional(readOnly = true)
    public Page<AuditEventResponse> getTimelineByTarget(String targetType, String targetId, Pageable pageable) {
        validateParam("targetType", targetType);
        validateParam("targetId", targetId);

        Pageable sorted = ensureDefaultSort(pageable);
        return repository.findAll(AuditEventSpecification.byTarget(targetType, targetId), sorted)
            .map(mapper::toResponse);
    }

    private static void validateParam(String name, String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(name + " must not be null or blank");
        }
    }

    private static Pageable ensureDefaultSort(Pageable pageable) {
        if (pageable.getSort().isUnsorted()) {
            Sort defaultSort = Sort.by(Sort.Direction.ASC, DEFAULT_SORT_FIELD);
            if (pageable.isPaged()) {
                return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), defaultSort);
            }
            return PageRequest.of(0, 20, defaultSort);
        }
        return pageable;
    }
}
