package ru.ildar.schoolpoint.audit.specification;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertNotNull;

class AuditEventSpecificationTest {

    @Test
    void categoryFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(AuditEventCategory.AUTHENTICATION, null, null, null, null, null, null, null, null, null, null, null, null, null, null)));
    }

    @Test
    void eventTypeFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, AuditEventType.LOGIN_SUCCESS, null, null, null, null, null, null, null, null, null, null, null, null, null)));
    }

    @Test
    void resultFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, AuditResult.SUCCESS, null, null, null, null, null, null, null, null, null, null, null, null)));
    }

    @Test
    void actorIdFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, 1L, null, null, null, null, null, null, null, null, null, null)));
    }

    @Test
    void searchFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, "admin", null, null, null, null, null, null, null)));
    }

    @Test
    void dateRangeFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null,
                Instant.now().minusSeconds(86400), Instant.now(), null, null, null, null, null)));
    }

    @Test
    void combinedFilters() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(AuditEventCategory.AUTHENTICATION, AuditEventType.LOGIN_SUCCESS,
                AuditResult.SUCCESS, null, 1L, null, null, "admin",
                Instant.now().minusSeconds(86400), Instant.now(), null, null, null, null, null)));
    }

    @Test
    void allNullFilters() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null)));
    }

    @Test
    void targetTypeFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, "USER", null, null, null, null)));
    }

    @Test
    void targetIdFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, "42", null, null, null)));
    }

    @Test
    void errorDescriptionFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, "already exists", null, null)));
    }

    @Test
    void correlationIdFilter() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null, null, null, null, "corr-123", null)));
    }

    @Test
    void allNewFiltersCombined() {
        assertNotNull(AuditEventSpecification.from(
            new AuditSearchRequest(null, null, null, null, null, null, null, null, null, null,
                "USER", "42", "already exists", null, null)));
    }
}
