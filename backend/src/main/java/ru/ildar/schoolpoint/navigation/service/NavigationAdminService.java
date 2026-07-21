package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.navigation.dto.*;

import java.util.List;

/**
 * Orchestration layer for navigation administration.
 *
 * <p>Delegates module operations to {@link NavigationModuleService},
 * item operations to {@link NavigationItemService},
 * and tree building to {@link NavigationModuleTreeBuilder}
 * / {@link NavigationTreeBuilder}.
 */
@Service
public class NavigationAdminService {

    private final NavigationModuleService moduleService;
    private final NavigationItemService itemService;

    public NavigationAdminService(NavigationModuleService moduleService,
                                   NavigationItemService itemService) {
        this.moduleService = moduleService;
        this.itemService = itemService;
    }

    // =========================================================================
    // Module CRUD
    // =========================================================================

    @Transactional(readOnly = true)
    public List<NavigationModuleAdminResponse> getAllModules() {
        return moduleService.getAllModules();
    }

    @Transactional
    public NavigationModuleAdminResponse createModule(CreateNavigationModuleRequest req, Long userId) {
        return moduleService.createModule(req, userId);
    }

    @Transactional
    public NavigationModuleAdminResponse updateModule(Long id, UpdateNavigationModuleRequest req, Long userId) {
        return moduleService.updateModule(id, req, userId);
    }

    @Transactional
    public void deleteModule(Long id) {
        moduleService.deleteModule(id);
    }

    @Transactional
    public void activateModule(Long id) {
        moduleService.activateModule(id);
    }

    @Transactional
    public void deactivateModule(Long id) {
        moduleService.deactivateModule(id);
    }

    @Transactional
    public void reorderModule(Long id, int sortOrder) {
        moduleService.reorderModule(id, sortOrder);
    }

    // =========================================================================
    // Item CRUD
    // =========================================================================

    @Transactional(readOnly = true)
    public List<NavigationItemAdminResponse> getAll() {
        return itemService.getAll();
    }

    @Transactional
    public NavigationItemAdminResponse create(CreateNavigationItemRequest req, Long userId) {
        return itemService.create(req, userId);
    }

    @Transactional
    public NavigationItemAdminResponse update(Long id, UpdateNavigationItemRequest req, Long userId) {
        return itemService.update(id, req, userId);
    }

    @Transactional
    public void softDelete(Long id, Long userId) {
        itemService.softDelete(id, userId);
    }

    @Transactional
    public void restore(Long id, Long userId) {
        itemService.restore(id, userId);
    }

    @Transactional
    public void move(Long id, MoveNavigationItemRequest req, Long userId) {
        itemService.move(id, req, userId);
    }
}
