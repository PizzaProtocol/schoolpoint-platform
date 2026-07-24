package ru.ildar.schoolpoint.context;

import java.util.Optional;

public interface TenantContext {

    boolean hasCurrent();

    Optional<TenantContextData> getCurrent();

    default TenantContextData requireCurrent() {
        return getCurrent()
            .orElseThrow(TenantContextNotAvailableException::new);
    }
}
