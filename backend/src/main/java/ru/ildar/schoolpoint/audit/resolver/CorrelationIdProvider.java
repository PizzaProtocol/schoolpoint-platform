package ru.ildar.schoolpoint.audit.resolver;

import org.slf4j.MDC;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class CorrelationIdProvider {

    public Optional<String> resolve() {
        return Optional.ofNullable(MDC.get("correlationId"));
    }
}
