package ru.ildar.schoolpoint.auth.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.EnumMap;
import java.util.Map;

/**
 * Sole place that records password-change audit events.
 *
 * <p>Responsibilities:
 * <ul>
 *   <li>maps {@link PasswordChangeReason} to the corresponding
 *       {@link AuditEventType}</li>
 *   <li>publishes the event through the audit DSL</li>
 * </ul>
 *
 * <p>No {@link AuditEventType} leaks outside this service — the rest of the
 * system (including the {@code PasswordService} facade) works only with
 * {@link PasswordChangeReason}.
 *
 * <p>Audit events are dispatched through {@link ApplicationEventPublisher} and
 * persisted after transaction commit in a dedicated transaction — the domain
 * operation (password mutation + history) and the audit record cannot be
 * partially committed.
 */
@Component
public class PasswordAuditService {

    private static final Map<PasswordChangeReason, AuditEventType> EVENT_BY_REASON;

    static {
        Map<PasswordChangeReason, AuditEventType> map = new EnumMap<>(PasswordChangeReason.class);
        map.put(PasswordChangeReason.USER_CHANGE, AuditEventType.PASSWORD_CHANGED);
        map.put(PasswordChangeReason.ADMIN_RESET, AuditEventType.PASSWORD_RESET_BY_ADMIN);
        map.put(PasswordChangeReason.ACTIVATION, AuditEventType.PASSWORD_ACTIVATED);
        map.put(PasswordChangeReason.PASSWORD_EXPIRED, AuditEventType.PASSWORD_EXPIRED);
        map.put(PasswordChangeReason.PASSWORD_ROTATED, AuditEventType.PASSWORD_ROTATED);
        EVENT_BY_REASON = Map.copyOf(map);
    }

    private final Audit audit;

    public PasswordAuditService(Audit audit) {
        this.audit = audit;
    }

    /**
     * Records an audit event for the given password change reason.
     *
     * @param reason the reason of the change
     * @param user   the user whose password was changed
     * @param actor  the acting user, or {@code null} for system-driven operations
     */
    public void record(PasswordChangeReason reason, UserEntity user, PasswordChangeActor actor) {
        AuditEventType eventType = EVENT_BY_REASON.get(reason);
        if (eventType == null) {
            throw new IllegalArgumentException("No audit event mapped for password change reason: " + reason);
        }

        var record = audit.record()
            .custom(eventType, "USER", user.getId().toString(), user.getUsername(),
                    ContentDetails.updated("USER", user.getId().toString(), user.getUsername()));

        if (actor != null) {
            record.by(actor.userId(), actor.username(), null, null);
        }

        record.commit();
    }
}
