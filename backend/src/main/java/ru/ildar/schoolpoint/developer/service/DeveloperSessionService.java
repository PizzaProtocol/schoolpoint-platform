package ru.ildar.schoolpoint.developer.service;

import ru.ildar.schoolpoint.developer.model.DeveloperSession;

public interface DeveloperSessionService {

    /**
     * Активирует сессию разработчика для указанного пользователя.
     * Время жизни сессии берётся из {@code schoolpoint.development.session-timeout}.
     */
    void enable(String principalName);

    void disable();

    boolean isActive();

    DeveloperSession currentSession();
}
