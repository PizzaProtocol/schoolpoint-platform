package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationItemAdminMapper;
import ru.ildar.schoolpoint.navigation.dto.NavigationItemAdminResponse;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.exception.NavigationTreeIntegrityException;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;

import java.util.*;
import java.util.stream.Collectors;

@Component
public class NavigationTreeBuilder {

    private final NavigationItemRepository itemRepository;
    private final NavigationItemAdminMapper itemMapper;

    public NavigationTreeBuilder(NavigationItemRepository itemRepository,
                                  NavigationItemAdminMapper itemMapper) {
        this.itemRepository = itemRepository;
        this.itemMapper = itemMapper;
    }

    public List<NavigationItemAdminResponse> buildTree() {
        List<NavigationItemEntity> allItems = itemRepository.findAll();

        Map<Long, List<NavigationItemEntity>> childrenByParent = buildChildrenByParent(allItems);

        return allItems.stream()
                .filter(i -> !i.isDeleted())
                .filter(i -> i.getParent() == null)
                .sorted(Comparator.comparingInt(NavigationItemEntity::getSortOrder))
                .map(i -> buildNode(i, childrenByParent))
                .toList();
    }

    private Map<Long, List<NavigationItemEntity>> buildChildrenByParent(List<NavigationItemEntity> allItems) {
        Map<Long, List<NavigationItemEntity>> map = new HashMap<>();
        for (NavigationItemEntity item : allItems) {
            if (!item.isDeleted() && item.getParent() != null) {
                map.computeIfAbsent(item.getParent().getId(), k -> new ArrayList<>())
                        .add(item);
            }
        }
        for (Map.Entry<Long, List<NavigationItemEntity>> entry : map.entrySet()) {
            entry.getValue().sort(Comparator.comparingInt(NavigationItemEntity::getSortOrder));
            entry.setValue(Collections.unmodifiableList(entry.getValue()));
        }
        return Collections.unmodifiableMap(map);
    }

    private NavigationItemAdminResponse buildNode(
            NavigationItemEntity item,
            Map<Long, List<NavigationItemEntity>> childrenByParent) {
        return buildNode(item, childrenByParent, new HashSet<>());
    }

    private NavigationItemAdminResponse buildNode(
            NavigationItemEntity item,
            Map<Long, List<NavigationItemEntity>> childrenByParent,
            Set<Long> visited) {
        if (!visited.add(item.getId())) {
            throw new NavigationTreeIntegrityException(
                    "Cycle detected in navigation tree: " + item.getCode());
        }
        try {
            List<NavigationItemAdminResponse> children = childrenByParent
                    .getOrDefault(item.getId(), List.of()).stream()
                    .map(c -> buildNode(c, childrenByParent, visited))
                    .toList();

            return itemMapper.toResponse(item, children);
        } finally {
            visited.remove(item.getId());
        }
    }
}
