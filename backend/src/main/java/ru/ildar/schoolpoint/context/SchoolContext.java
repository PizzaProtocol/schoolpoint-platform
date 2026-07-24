package ru.ildar.schoolpoint.context;

import java.util.Optional;

public interface SchoolContext {

    boolean hasCurrent();

    Optional<SchoolContextData> getCurrent();

    default SchoolContextData requireCurrent() {
        return getCurrent()
            .orElseThrow(SchoolContextNotAvailableException::new);
    }
}
