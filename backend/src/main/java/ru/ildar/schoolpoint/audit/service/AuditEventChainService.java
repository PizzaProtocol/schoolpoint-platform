package ru.ildar.schoolpoint.audit.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dto.AuditEventMapper;
import ru.ildar.schoolpoint.audit.dto.AuditEventResponse;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;

import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Сервис для построения цепочки связанных событий по CorrelationId.
 *
 * <p>Позволяет увидеть полную картину: создание пользователя →
 * назначение роли → отправка письма → первый вход.
 */
@Service
@RequiredArgsConstructor
public class AuditEventChainService {

    private final AuditEventRepository repository;
    private final AuditEventMapper mapper;

    @Transactional(readOnly = true)
    public List<AuditEventResponse> getEventChain(UUID eventId) {
        AuditEventEntity source = repository.findByEventId(eventId)
            .orElseThrow(() -> new RuntimeException("Audit event not found: " + eventId));

        String correlationId = source.getCorrelationId();
        if (correlationId == null || correlationId.isBlank()) {
            return List.of(mapper.toResponse(source));
        }

        Specification<AuditEventEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("correlationId"), correlationId));
            query.orderBy(cb.asc(root.get("occurredAt")));
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable all = Pageable.unpaged(Sort.by(Sort.Direction.ASC, "occurredAt"));
        return repository.findAll(spec, all).map(mapper::toResponse).getContent();
    }
}
