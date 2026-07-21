package ru.ildar.schoolpoint.developer.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.developer.config.DeveloperProperties;
import ru.ildar.schoolpoint.developer.model.DeveloperSession;

import java.time.Instant;

@Service
public class InMemoryDeveloperSessionService implements DeveloperSessionService {

    private volatile DeveloperSession currentSession = DeveloperSession.INACTIVE;

    private final DeveloperProperties properties;

    public InMemoryDeveloperSessionService(DeveloperProperties properties) {
        this.properties = properties;
    }

    @Override
    public void enable(String principalName) {
        Instant now = Instant.now();
        this.currentSession = new DeveloperSession(
            principalName,
            now,
            now.plus(properties.sessionTimeout())
        );
    }

    @Override
    public void disable() {
        this.currentSession = DeveloperSession.INACTIVE;
    }

    @Override
    public boolean isActive() {
        return currentSession.isActive();
    }

    @Override
    public DeveloperSession currentSession() {
        DeveloperSession session = this.currentSession;
        if (session.isExpired()) {
            this.currentSession = DeveloperSession.INACTIVE;
            return this.currentSession;
        }
        return session;
    }
}
