package ru.ildar.schoolpoint.audit.dsl;

import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.util.List;
import java.util.Map;

/**
 * Неизменяемый контейнер данных, собранных {@link AuditDsl}.
 *
 * <p>Переносится в {@link AuditEventComposer} для финальной сборки
 * и публикации события аудита.
 *
 * <p>Содержит два набора данных:
 * <ul>
 *   <li><b>Content path</b> — {@code action}, {@code previousState}, {@code storedEntity},
 *       {@code providedChanges}, {@code snapshotRequested}. Используется для построения
 *       {@link ContentDetails}.</li>
 *   <li><b>Custom path</b> — {@code customDetails}. Используется когда детали уже полностью
 *       сформированы (через {@code .custom(...)}).</li>
 * </ul>
 */
record AuditRecord(
    AuditEventType eventType,
    String resourceType,
    String resourceId,
    String resourceName,
    String action,
    AuditDetails customDetails,
    Object previousState,
    Object storedEntity,
    List<ContentDetails.FieldChange> providedChanges,
    boolean snapshotRequested,
    Long actorId,
    String actorUsername,
    String actorDisplayName,
    List<String> actorRoles,
    AuditResult result
) {

    boolean hasCustomDetails() {
        return customDetails != null;
    }

    Object snapshotSource() {
        return storedEntity != null ? storedEntity : previousState;
    }
}
