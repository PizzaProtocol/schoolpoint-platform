package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

import java.util.*;
import java.util.stream.Collectors;

@Component
public class NavigationCycleDetector {

    public void validate(NavigationItemEntity target, List<NavigationItemEntity> allItems) {
        if (hasCycle(target, allItems)) {
            throw new ConflictException("Cycle detected in navigation tree");
        }
    }

    private boolean hasCycle(NavigationItemEntity target, List<NavigationItemEntity> allItems) {
        List<NavigationItemEntity> items = new ArrayList<>(allItems);
        if (target.getId() != null) {
            items.removeIf(i -> i.getId().equals(target.getId()));
        }
        items.add(target);

        Map<Long, NavigationItemEntity> byId = items.stream()
                .collect(Collectors.toMap(NavigationItemEntity::getId, item -> item));

        Set<Long> visited = new HashSet<>();
        Set<Long> stack = new HashSet<>();

        for (NavigationItemEntity item : items) {
            if (hasCycleFrom(item, byId, visited, stack)) return true;
        }
        return false;
    }

    private boolean hasCycleFrom(NavigationItemEntity item,
                                  Map<Long, NavigationItemEntity> byId,
                                  Set<Long> visited,
                                  Set<Long> stack) {
        if (stack.contains(item.getId())) return true;
        if (visited.contains(item.getId())) return false;

        visited.add(item.getId());
        stack.add(item.getId());

        if (item.getParent() != null) {
            NavigationItemEntity parent = byId.get(item.getParent().getId());
            if (parent != null && hasCycleFrom(parent, byId, visited, stack)) return true;
        }

        stack.remove(item.getId());
        return false;
    }
}
