package ru.ildar.schoolpoint.audit.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import ru.ildar.schoolpoint.audit.config.AuditProperties;
import ru.ildar.schoolpoint.audit.dto.AuditEventMapper;
import ru.ildar.schoolpoint.audit.dto.AuditEventResponse;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.model.AuthenticationDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;
import ru.ildar.schoolpoint.audit.validation.AuditQueryValidator;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuditQueryServiceTest {

    private AuditEventRepository auditEventRepository;
    private AuditQueryService service;

    @BeforeEach
    void setUp() {
        auditEventRepository = mock(AuditEventRepository.class);
        AuditProperties auditProperties = new AuditProperties(200, 100000, true, 1000, null);
        AuditEventMapper auditEventMapper = new AuditEventMapper(
            mock(ru.ildar.schoolpoint.audit.service.ResourceTypeFormatter.class),
            mock(ru.ildar.schoolpoint.audit.service.AuditEventNameResolver.class),
            mock(ru.ildar.schoolpoint.audit.service.ChangeSetBuilder.class));
        AuditQueryValidator validator = new AuditQueryValidator(auditProperties);
        service = new AuditQueryService(auditEventRepository, auditEventMapper, validator);
    }

    @Test
    void findEventsSuccess() {
        when(auditEventRepository.findAll(any(Specification.class), any(PageRequest.class)))
            .thenReturn(new PageImpl<>(List.of(createEvent())));

        Page<AuditEventResponse> result = service.findEvents(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
            PageRequest.of(0, 20));

        assertEquals(1, result.getContent().size());
    }

    @Test
    void dateRangeValidation_throwsWhenFromAfterTo() {
        assertThrows(BusinessException.class, () -> service.findEvents(
            new AuditSearchRequest(null, null, null, null, null, null, null, null,
                Instant.parse("2026-12-31T00:00:00Z"),
                Instant.parse("2026-01-01T00:00:00Z"), null, null, null, null, null),
            PageRequest.of(0, 20)));
    }

    @Test
    void sortWhitelist_allowsAllowedFields() {
        when(auditEventRepository.findAll(any(Specification.class), any(PageRequest.class)))
            .thenReturn(Page.empty());

        for (String field : List.of("id", "eventId", "occurredAt", "eventType", "category", "result", "actorId")) {
            assertDoesNotThrow(() -> service.findEvents(
                new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
                PageRequest.of(0, 20, Sort.by(field))));
        }
    }

    @Test
    void sortWhitelist_rejectsUnknownField() {
        assertThrows(BusinessException.class, () -> service.findEvents(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
            PageRequest.of(0, 20, Sort.by("passwordHash"))));
    }

    @Test
    void pagination() {
        when(auditEventRepository.findAll(any(Specification.class), any(PageRequest.class)))
            .thenReturn(new PageImpl<>(List.of(createEvent(), createEvent())));

        Page<AuditEventResponse> result = service.findEvents(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
            PageRequest.of(1, 10));

        assertEquals(2, result.getTotalElements());
    }

    @Test
    void pageSizeExceedsMax_throws() {
        assertThrows(BusinessException.class, () -> service.findEvents(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
            PageRequest.of(0, 201)));
    }

    private static AuditEventEntity createEvent() {
        return new AuditEventEntity(
            UUID.randomUUID(),
            AuditEventCategory.AUTHENTICATION, AuditEventType.LOGIN_SUCCESS, AuditResult.SUCCESS, null,
            1L, null, "admin", "Admin", Collections.singletonList("ROLE_ADMIN"), null,
            "User", "1", null, "admin",
            AuthenticationDetails.success("admin", "127.0.0.1"), "corr-123", "127.0.0.1", null,
            null, null,
            Instant.now());
    }
}
