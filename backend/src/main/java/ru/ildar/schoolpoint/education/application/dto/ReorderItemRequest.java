package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotNull;

/**
 * Элемент запроса переупорядочивания.
 *
 * @param id        идентификатор сущности
 * @param sortOrder новый порядок сортировки (в рамках родителя)
 */
public record ReorderItemRequest(
    @NotNull(message = "id must not be null")
    Long id,
    @NotNull(message = "sortOrder must not be null")
    Integer sortOrder
) {}
