package ru.ildar.schoolpoint.audit.dsl;

import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.util.List;
import java.util.Map;

/**
 * Сервис для вычисления изменений между двумя состояниями сущности
 * и создания снепшотов состояния.
 *
 * <p>Единственная точка входа для сравнения объектов в системе аудита.
 * Реализация использует JaVers как промышленный Diff Engine.
 */
public interface AuditDiffService {

    /**
     * Вычисляет изменения между двумя состояниями объекта.
     *
     * @param before предыдущее состояние (может быть null)
     * @param after  текущее состояние (может быть null)
     * @return список изменений полей
     */
    List<ContentDetails.FieldChange> compare(Object before, Object after);

    /**
     * Создаёт снепшот состояния объекта в виде Map.
     *
     * @param entity объект для снепшота (может быть null)
     * @return Map с состоянием полей объекта
     */
    Map<String, Object> snapshot(Object entity);
}
