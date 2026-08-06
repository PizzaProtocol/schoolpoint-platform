package ru.ildar.schoolpoint.education.application.service;

import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.ReorderItemRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Единый механизм переупорядочивания дочерних сущностей.
 * <p>
 * Обходит partial unique-индексы {@code (parent_id, sort_order)} через
 * двухфазное перенумерование в одной транзакции:
 * <ol>
 *   <li>все сущности сдвигаются на большой положительный offset
 *       (уникальность сохраняется, коллизий с новыми значениями нет);</li>
 *   <li>применяются итоговые {@code sortOrder} из запроса.</li>
 * </ol>
 * <p>
 * Валидирует: непустой список, отсутствие дубликатов id, полное покрытие
 * списка сущностей родителя, уникальность итоговых sortOrder.
 */
public final class ReorderSupport {

    private static final long TEMP_OFFSET = 1_000_000L;

    private ReorderSupport() {
    }

    public static <T> void apply(
            List<T> entities,
            Function<T, Long> idExtractor,
            Function<T, Integer> sortExtractor,
            BiConsumer<T, Integer> orderSetter,
            ReorderRequest request) {
        if (entities == null || entities.isEmpty()) {
            throw new BusinessException("Reorder requires existing entities");
        }
        if (request.items() == null || request.items().isEmpty()) {
            throw new BusinessException("Reorder items must not be empty");
        }

        Map<Long, T> byId = entities.stream()
                .collect(Collectors.toMap(idExtractor, Function.identity()));

        Set<Long> requestedIds = new HashSet<>();
        Map<Long, Integer> newOrders = new HashMap<>();
        for (ReorderItemRequest item : request.items()) {
            if (item.id() == null || item.sortOrder() == null) {
                throw new BusinessException("Reorder item id and sortOrder must not be null");
            }
            if (item.sortOrder() < 0) {
                throw new BusinessException("sortOrder must be non-negative");
            }
            if (!requestedIds.add(item.id())) {
                throw new BusinessException("Duplicate reorder item id: " + item.id());
            }
            if (!byId.containsKey(item.id())) {
                throw new BusinessException("Reorder item does not belong to the parent: " + item.id());
            }
            newOrders.put(item.id(), item.sortOrder());
        }

        if (!byId.keySet().equals(requestedIds)) {
            throw new BusinessException("Reorder must cover all items of the parent");
        }
        if (new HashSet<>(newOrders.values()).size() != newOrders.size()) {
            throw new BusinessException("Reorder sortOrder values must be unique");
        }

        for (T entity : entities) {
            orderSetter.accept(entity, (int) (sortExtractor.apply(entity) + TEMP_OFFSET));
        }
        for (T entity : entities) {
            orderSetter.accept(entity, newOrders.get(idExtractor.apply(entity)));
        }
    }
}
