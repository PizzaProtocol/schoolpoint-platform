package ru.ildar.schoolpoint.audit.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dto.AuditEventMapper;
import ru.ildar.schoolpoint.audit.dto.AuditEventResponse;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;
import ru.ildar.schoolpoint.audit.specification.AuditEventSpecification;
import ru.ildar.schoolpoint.audit.validation.AuditQueryValidator;

@Service
@RequiredArgsConstructor
public class RoleAuditQueryService {

    private final AuditEventRepository auditEventRepository;
    private final AuditEventMapper auditEventMapper;
    private final AuditQueryValidator validator;

    @Transactional(readOnly = true)
    public Page<AuditEventResponse> findEvents(AuditSearchRequest request, Pageable pageable) {
        validator.validate(request, pageable);

        Page<AuditEventEntity> entities = auditEventRepository.findAll(
            AuditEventSpecification.from(request), pageable);

        return entities.map(auditEventMapper::toResponse);
    }
}
