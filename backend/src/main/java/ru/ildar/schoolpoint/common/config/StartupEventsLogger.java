package ru.ildar.schoolpoint.common.config;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.context.event.ApplicationStartedEvent;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class StartupEventsLogger {

    @EventListener
    public void onApplicationStarted(ApplicationStartedEvent event) {
        System.err.println("[EVENT] ApplicationStartedEvent");
    }

    @EventListener
    public void onApplicationReady(ApplicationReadyEvent event) {
        System.err.println("[EVENT] ApplicationReadyEvent");
    }

    @EventListener
    public void onContextClosed(ContextClosedEvent event) {
        System.err.println("[EVENT] ContextClosedEvent");
    }
}
