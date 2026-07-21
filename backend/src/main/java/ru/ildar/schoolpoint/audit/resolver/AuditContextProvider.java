package ru.ildar.schoolpoint.audit.resolver;

import ru.ildar.schoolpoint.audit.model.AuditContext;

import java.util.Optional;

public interface AuditContextProvider {

    boolean supports();

    Optional<AuditContext> resolve();
}
