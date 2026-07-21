package ru.ildar.schoolpoint.navigation.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;

import java.util.*;

/**
 * Отвечает за преобразование множества разрешённых элементов навигации
 * в финальное множество, которое будет включено в дерево.
 *
 * <p>Выполняет две операции:
 * <ol>
 *   <li><b>Force-include родителей</b> — если элемент разрешён, все его
 *       предки принудительно включаются в результат (иначе цепочка
 *       от корня до элемента была бы разорвана).</li>
 *   <li><b>Удаление пустых контейнеров</b> — элементы типа GROUP или HEADER,
 *       у которых нет ни одного включённого потомка, удаляются из результата.
 *       Процесс повторяется, так как удаление контейнера может сделать
 *       пустым его родителя.</li>
 * </ol>
 *
 * <p>Сложность: O(n) где n — количество элементов в {@code allItems}.
 */
@Slf4j
@Component
public class NavigationTreePruner {

    /**
     * Преобразует множество разрешённых элементов в финальное множество
     * элементов для отображения в дереве навигации.
     *
     * @param allItems       все элементы навигации (из БД)
     * @param allowedItemIds идентификаторы элементов, прошедших фильтры
     * @return неизменяемое множество ID элементов для включения в дерево
     */
    public Set<Long> prune(List<NavigationItemEntity> allItems, Set<Long> allowedItemIds) {
        if (allowedItemIds.isEmpty() || allItems.isEmpty()) {
            return Collections.emptySet();
        }

        Map<Long, Long> parentByChildId = new HashMap<>();
        Map<Long, List<Long>> childrenByParentId = new HashMap<>();
        Map<Long, NavigationItemType> typesById = new HashMap<>(allItems.size());

        for (NavigationItemEntity item : allItems) {
            typesById.put(item.getId(), item.getType());
            if (item.getParent() != null) {
                Long parentId = item.getParent().getId();
                parentByChildId.put(item.getId(), parentId);
                childrenByParentId.computeIfAbsent(parentId, k -> new ArrayList<>()).add(item.getId());
            }
        }

        Set<Long> included = forceIncludeParents(allowedItemIds, parentByChildId);
        included = removeEmptyContainers(included, typesById, childrenByParentId, parentByChildId);

        if (log.isDebugEnabled()) {
            log.debug("NavigationTreePruner: {} items in, {} items out (after prune)",
                    allowedItemIds.size(), included.size());
        }

        return Collections.unmodifiableSet(included);
    }

    private Set<Long> forceIncludeParents(Set<Long> allowedIds, Map<Long, Long> parentByChildId) {
        Set<Long> result = new HashSet<>(allowedIds);
        for (Long id : allowedIds) {
            Long current = parentByChildId.get(id);
            while (current != null && result.add(current)) {
                current = parentByChildId.get(current);
            }
        }
        return result;
    }

    private Set<Long> removeEmptyContainers(
            Set<Long> included,
            Map<Long, NavigationItemType> typesById,
            Map<Long, List<Long>> childrenByParentId,
            Map<Long, Long> parentByChildId) {

        Map<Long, Integer> childCount = new HashMap<>();
        for (Long id : included) {
            Long parentId = parentByChildId.get(id);
            if (parentId != null) {
                childCount.merge(parentId, 1, Integer::sum);
            }
        }

        Deque<Long> emptyContainers = new ArrayDeque<>();
        for (Long id : included) {
            NavigationItemType type = typesById.get(id);
            if (type == NavigationItemType.GROUP || type == NavigationItemType.HEADER) {
                if (childCount.getOrDefault(id, 0) == 0) {
                    emptyContainers.add(id);
                }
            }
        }

        Set<Long> result = new HashSet<>(included);
        while (!emptyContainers.isEmpty()) {
            Long id = emptyContainers.poll();
            if (!result.remove(id)) {
                continue;
            }

            Long parentId = parentByChildId.get(id);
            if (parentId != null && result.contains(parentId)) {
                int remaining = childCount.merge(parentId, -1, Integer::sum);
                if (remaining == 0) {
                    NavigationItemType parentType = typesById.get(parentId);
                    if (parentType == NavigationItemType.GROUP
                            || parentType == NavigationItemType.HEADER) {
                        emptyContainers.add(parentId);
                    }
                }
            }
        }

        return result;
    }
}
