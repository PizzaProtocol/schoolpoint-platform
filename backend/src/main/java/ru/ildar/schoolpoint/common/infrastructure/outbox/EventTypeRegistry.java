package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Bidirectional registry for event type to class mappings.
 * Provides O(1) lookups in both directions with startup validation.
 * 
 * Registry becomes immutable after application startup to prevent runtime mutations.
 * This ensures infrastructure metadata stability and prevents accidental overrides.
 */
@Component
public class EventTypeRegistry {

    private final Map<String, Class<?>> typeToClass = new ConcurrentHashMap<>();
    private final Map<Class<?>, String> classToType = new ConcurrentHashMap<>();
    private volatile boolean frozen = false;

    public EventTypeRegistry() {
        register("MembershipCreatedEvent.v1", ru.ildar.schoolpoint.organization.domain.event.MembershipCreatedEvent.class);
        register("MembershipSuspendedEvent.v1", ru.ildar.schoolpoint.organization.domain.event.MembershipSuspendedEvent.class);
        register("MembershipActivatedEvent.v1", ru.ildar.schoolpoint.organization.domain.event.MembershipActivatedEvent.class);
        register("MembershipArchivedEvent.v1", ru.ildar.schoolpoint.organization.domain.event.MembershipArchivedEvent.class);
        
        // Email Change Outbox Events
        register("EmailChangeRequestedPayload.v1", ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload.class);
        register("EmailChangeConfirmedPayload.v1", ru.ildar.schoolpoint.auth.event.outbox.EmailChangeConfirmedPayload.class);
        register("EmailChangeCompletedPayload.v1", ru.ildar.schoolpoint.auth.event.outbox.EmailChangeCompletedPayload.class);

        // Email Verification Outbox Events
        register("EmailVerificationRequestedPayload.v1", ru.ildar.schoolpoint.auth.event.outbox.EmailVerificationRequestedPayload.class);

        // System Admin Invitation
        register("SystemAdminInvitationPayload.v1", ru.ildar.schoolpoint.systemadmin.event.SystemAdminInvitationPayload.class);
    }

    /**
     * Freezes the registry after application startup.
     * All subsequent registration attempts will be rejected.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void freeze() {
        this.frozen = true;
    }

    /**
     * Registers a bidirectional mapping between type key and event class.
     * Validates that neither key nor class is already registered.
     * 
     * @throws IllegalArgumentException if duplicate key or class detected
     * @throws IllegalStateException if registry is frozen (after startup)
     */
    public void register(String typeKey, Class<?> eventClass) {
        if (frozen) {
            throw new IllegalStateException("EventTypeRegistry is frozen and cannot accept new registrations. " +
                "Attempted to register: " + typeKey);
        }
        
        if (typeToClass.containsKey(typeKey)) {
            throw new IllegalArgumentException("Duplicate event type key registered: " + typeKey);
        }
        if (classToType.containsKey(eventClass)) {
            throw new IllegalArgumentException("Duplicate event class registered: " + eventClass.getName());
        }
        typeToClass.put(typeKey, eventClass);
        classToType.put(eventClass, typeKey);
    }

    /**
     * Looks up event class by type key in O(1) time.
     */
    public Class<?> getClass(String typeKey) {
        Class<?> eventClass = typeToClass.get(typeKey);
        if (eventClass == null) {
            throw new IllegalArgumentException("Unknown event type: " + typeKey);
        }
        return eventClass;
    }

    /**
     * Looks up type key by event class in O(1) time.
     */
    public String getTypeKey(Class<?> eventClass) {
        String typeKey = classToType.get(eventClass);
        if (typeKey == null) {
            throw new IllegalArgumentException("Event class not registered: " + eventClass.getName());
        }
        return typeKey;
    }

    /**
     * Returns whether the registry is frozen.
     */
    public boolean isFrozen() {
        return frozen;
    }
}
