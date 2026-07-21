package ru.ildar.schoolpoint.audit.service;

import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;

import java.util.List;
import java.util.Objects;

/**
 * Чистая бизнес-команда, описывающая событие аудита.
 *
 * <p>Неизменяемый объект, передаваемый между слоями приложения.
 * Не содержит зависимостей от Spring, Repository, Publisher или SecurityContext.
 *
 * <p>Инфраструктурный контекст (IP, correlationId) разрешается отдельно
 * в {@link ru.ildar.schoolpoint.audit.resolver.AuditContextResolver}.
 *
 * <h3>Обязательные поля</h3>
 * <ul>
 *   <li>{@code eventType} — тип события. Не null.</li>
 * </ul>
 *
 * <h3>Опциональные поля</h3>
 * <ul>
 *   <li>{@code targetType} — тип целевого ресурса (например "USER", "ROLE").</li>
 *   <li>{@code targetId} — идентификатор целевого ресурса.</li>
 *   <li>{@code targetCode} — код целевого ресурса (опциональный альтернативный идентификатор).</li>
 *   <li>{@code targetName} — человекочитаемое имя целевого ресурса.</li>
 *   <li>{@code details} — структурированные детали события.</li>
 *   <li>actorId, actorUsername, actorDisplayName, actorRoles — явный актор
 *       (если не указан, будет использован {@link ru.ildar.schoolpoint.audit.model.AuditContext}).</li>
 * </ul>
 *
 * <h3>Immutable</h3>
 * <p>Все поля финальны. Коллекция {@code actorRoles} защищена копированием
 * через {@link List#copyOf(List)}.
 *
 * <h3>Record</h3>
 * <p>{@code equals()}, {@code hashCode()}, {@code toString()} генерируются компилятором.
 */
public record AuditCommand(
    AuditEventType eventType,
    String targetType,
    String targetId,
    String targetCode,
    String targetName,
    AuditDetails details,
    Long actorId,
    String actorUsername,
    String actorDisplayName,
    List<String> actorRoles
) {

    /**
     * @param actorRoles список ролей актора. Будет скопирован в неизменяемую коллекцию.
     * @throws NullPointerException если eventType равен null
     */
    public AuditCommand {
        Objects.requireNonNull(eventType, "eventType must not be null");
        if (actorRoles != null) {
            actorRoles = List.copyOf(actorRoles);
        }
    }
}
