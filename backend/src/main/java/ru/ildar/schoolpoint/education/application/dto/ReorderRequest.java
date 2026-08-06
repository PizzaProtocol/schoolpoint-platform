package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

/**
 * Единый контракт переупорядочивания списка дочерних сущностей.
 * <p>
 * Клиент присылает полный список идентификаторов с новыми значениями
 * {@code sortOrder}. Сервис перенумеровывает все сущности в одной
 * транзакции (двухфазное перенумерование для обхода уникальных индексов).
 *
 * <pre>{@code
 * {
 *   "items": [
 *     { "id": 1, "sortOrder": 1 },
 *     { "id": 2, "sortOrder": 2 }
 *   ]
 * }
 * }</pre>
 */
public record ReorderRequest(
    @Valid
    @NotEmpty(message = "items must not be empty")
    List<ReorderItemRequest> items
) {}
