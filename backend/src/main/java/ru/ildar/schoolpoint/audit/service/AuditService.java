package ru.ildar.schoolpoint.audit.service;

public interface AuditService {

    void logSuccess(AuditCommand command);

    void logFailure(AuditCommand command);
}
