package ru.ildar.schoolpoint.audit.validation;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.config.AuditProperties;
import ru.ildar.schoolpoint.audit.config.AuditSortFields;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.common.exception.BusinessException;

@Component
@RequiredArgsConstructor
public class AuditQueryValidator {

    private final AuditProperties auditProperties;

    public void validate(AuditSearchRequest request, Pageable pageable) {
        validateDateRange(request);
        validateSort(pageable);
        validatePageSize(pageable);
    }

    private void validateDateRange(AuditSearchRequest request) {
        if (request.dateFrom() != null && request.dateTo() != null
                && request.dateFrom().isAfter(request.dateTo())) {
            throw new BusinessException("dateFrom must be before dateTo");
        }
    }

    private void validateSort(Pageable pageable) {
        for (var order : pageable.getSort()) {
            if (!AuditSortFields.isAllowed(order.getProperty())) {
                throw new BusinessException("Unsupported sort field: " + order.getProperty());
            }
        }
    }

    private void validatePageSize(Pageable pageable) {
        if (pageable.getPageSize() > auditProperties.maxPageSize()) {
            throw new BusinessException(
                "Page size must not exceed " + auditProperties.maxPageSize());
        }
    }
}
