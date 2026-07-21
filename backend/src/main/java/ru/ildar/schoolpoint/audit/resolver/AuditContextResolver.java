package ru.ildar.schoolpoint.audit.resolver;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.model.AuditContext;

import java.util.List;
import java.util.Optional;

@Component
public class AuditContextResolver {

    private final List<AuditContextProvider> providers;

    public AuditContextResolver(List<AuditContextProvider> providers) {
        this.providers = providers;
    }

    public Optional<AuditContext> resolve() {
        for (AuditContextProvider provider : providers) {
            if (provider.supports()) {
                return provider.resolve();
            }
        }
        return Optional.empty();
    }
}
