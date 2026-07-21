package ru.ildar.schoolpoint.audit.resolver;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.AuditContext;

import java.util.Optional;

@Component
@Order(Integer.MAX_VALUE)
public class SystemAuditContextProvider implements AuditContextProvider {

    @Override
    public boolean supports() {
        return true;
    }

    @Override
    public Optional<AuditContext> resolve() {
        return Optional.of(AuditContext.SYSTEM);
    }
}
