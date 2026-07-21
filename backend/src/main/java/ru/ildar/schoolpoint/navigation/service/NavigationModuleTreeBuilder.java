package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationModuleAdminMapper;
import ru.ildar.schoolpoint.navigation.dto.NavigationModuleAdminResponse;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.navigation.exception.NavigationTreeIntegrityException;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;

import java.util.*;

@Component
public class NavigationModuleTreeBuilder {

    private final NavigationModuleRepository moduleRepository;
    private final NavigationModuleAdminMapper moduleMapper;

    public NavigationModuleTreeBuilder(NavigationModuleRepository moduleRepository,
                                        NavigationModuleAdminMapper moduleMapper) {
        this.moduleRepository = moduleRepository;
        this.moduleMapper = moduleMapper;
    }

    public List<NavigationModuleAdminResponse> buildTree() {
        List<NavigationModuleEntity> allModules = moduleRepository.findAll().stream()
                .filter(m -> !m.isDeleted())
                .sorted(Comparator.comparingInt(NavigationModuleEntity::getSortOrder))
                .toList();

        Map<Long, List<NavigationModuleEntity>> childrenByParent = new HashMap<>();
        for (NavigationModuleEntity m : allModules) {
            if (m.getParentModule() != null) {
                childrenByParent.computeIfAbsent(m.getParentModule().getId(), k -> new ArrayList<>()).add(m);
            }
        }
        for (List<NavigationModuleEntity> children : childrenByParent.values()) {
            children.sort(Comparator.comparingInt(NavigationModuleEntity::getSortOrder));
        }

        return allModules.stream()
                .filter(m -> m.getParentModule() == null)
                .map(m -> buildNode(m, childrenByParent))
                .toList();
    }

    private NavigationModuleAdminResponse buildNode(
            NavigationModuleEntity module,
            Map<Long, List<NavigationModuleEntity>> childrenByParent) {
        return buildNode(module, childrenByParent, new HashSet<>());
    }

    private NavigationModuleAdminResponse buildNode(
            NavigationModuleEntity module,
            Map<Long, List<NavigationModuleEntity>> childrenByParent,
            Set<Long> visited) {
        if (!visited.add(module.getId())) {
            throw new NavigationTreeIntegrityException(
                    "Cycle detected in module tree: " + module.getCode());
        }
        try {
            List<NavigationModuleAdminResponse> children = childrenByParent
                    .getOrDefault(module.getId(), List.of()).stream()
                    .map(c -> buildNode(c, childrenByParent, visited))
                    .toList();
            return moduleMapper.toResponse(module, children);
        } finally {
            visited.remove(module.getId());
        }
    }
}
