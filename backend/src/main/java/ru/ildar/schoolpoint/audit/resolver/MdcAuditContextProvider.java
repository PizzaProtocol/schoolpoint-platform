package ru.ildar.schoolpoint.audit.resolver;

import org.slf4j.MDC;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.model.AuditContext;

import java.util.Optional;

@Component
@Order(200)
public class MdcAuditContextProvider implements AuditContextProvider {

    @Override
    public boolean supports() {
        return MDC.get("correlationId") != null;
    }

    @Override
    public Optional<AuditContext> resolve() {
        String correlationId = MDC.get("correlationId");
        return Optional.of(new AuditContext(null, "SYSTEM", null, null, ActorType.SYSTEM, null, correlationId, null));
    }
}
