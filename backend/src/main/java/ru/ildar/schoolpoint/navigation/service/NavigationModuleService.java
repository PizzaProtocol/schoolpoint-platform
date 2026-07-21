package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.navigation.dto.CreateNavigationModuleRequest;
import ru.ildar.schoolpoint.navigation.dto.NavigationModuleAdminMapper;
import ru.ildar.schoolpoint.navigation.dto.NavigationModuleAdminResponse;
import ru.ildar.schoolpoint.navigation.dto.UpdateNavigationModuleRequest;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;

import java.util.List;

@Service
public class NavigationModuleService {

    private final NavigationModuleRepository moduleRepository;
    private final NavigationItemRepository itemRepository;
    private final NavigationModuleAdminMapper moduleMapper;
    private final NavigationModuleTreeBuilder treeBuilder;
    private final Audit audit;

    public NavigationModuleService(NavigationModuleRepository moduleRepository,
                                    NavigationItemRepository itemRepository,
                                    NavigationModuleAdminMapper moduleMapper,
                                    NavigationModuleTreeBuilder treeBuilder,
                                    Audit audit) {
        this.moduleRepository = moduleRepository;
        this.itemRepository = itemRepository;
        this.moduleMapper = moduleMapper;
        this.treeBuilder = treeBuilder;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<NavigationModuleAdminResponse> getAllModules() {
        return treeBuilder.buildTree();
    }

    @Transactional
    public NavigationModuleAdminResponse createModule(CreateNavigationModuleRequest req, Long userId) {
        if (moduleRepository.findByCode(req.code()).isPresent()) {
            throw new IllegalArgumentException("Module code already exists: " + req.code());
        }

        NavigationModuleEntity parentModule = null;
        if (req.parentModuleCode() != null) {
            parentModule = moduleRepository.findByCode(req.parentModuleCode())
                    .orElseThrow(() -> new NotFoundException("Parent module not found: " + req.parentModuleCode()));
        }

        NavigationModuleEntity module = NavigationModuleEntity.builder()
                .code(req.code())
                .workspace(req.workspace())
                .parentModule(parentModule)
                .titleKey(req.titleKey())
                .icon(req.icon())
                .sortOrder(req.sortOrder())
                .visible(req.visible())
                .active(req.active())
                .descriptionKey(req.descriptionKey())
                .featureCode(req.featureCode())
                .collapsible(req.collapsible())
                .expandedByDefault(req.expandedByDefault())
                .build();

        moduleRepository.save(module);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_MODULE", module.getId().toString(), module.getCode(),
                    ContentDetails.created("NAVIGATION_MODULE", module.getId().toString(), module.getCode()))
            .by(userId, null, null, null)
            .commit();
        return moduleMapper.toResponse(module, List.of());
    }

    @Transactional
    public NavigationModuleAdminResponse updateModule(Long id, UpdateNavigationModuleRequest req, Long userId) {
        NavigationModuleEntity module = moduleRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Module not found: " + id));

        if (req.code() != null) module.setCode(req.code());
        if (req.workspace() != null) module.setWorkspace(req.workspace());
        if (req.titleKey() != null) module.setTitleKey(req.titleKey());
        if (req.icon() != null) module.setIcon(req.icon());
        if (req.sortOrder() != null) module.setSortOrder(req.sortOrder());
        if (req.visible() != null) module.setVisible(req.visible());
        if (req.active() != null) module.setActive(req.active());
        if (req.descriptionKey() != null) module.setDescriptionKey(req.descriptionKey());
        if (req.featureCode() != null) module.setFeatureCode(req.featureCode());
        if (req.collapsible() != null) module.setCollapsible(req.collapsible());
        if (req.expandedByDefault() != null) module.setExpandedByDefault(req.expandedByDefault());

        if (req.parentModuleCode() != null && !req.parentModuleCode().isBlank()) {
            NavigationModuleEntity parent = moduleRepository.findByCode(req.parentModuleCode())
                    .orElseThrow(() -> new NotFoundException("Parent module not found: " + req.parentModuleCode()));
            module.setParentModule(parent);
        } else if (req.parentModuleCode() != null && req.parentModuleCode().isBlank()) {
            module.setParentModule(null);
        }

        moduleRepository.save(module);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_MODULE", id.toString(), module.getCode(),
                    ContentDetails.updated("NAVIGATION_MODULE", id.toString(), module.getCode()))
            .by(userId, null, null, null)
            .commit();
        return moduleMapper.toResponse(module, List.of());
    }

    @Transactional
    public void deleteModule(Long id) {
        NavigationModuleEntity module = moduleRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Module not found: " + id));

        List<NavigationItemEntity> moduleItems = itemRepository.findAllActiveByModuleIds(List.of(id));
        for (NavigationItemEntity item : moduleItems) {
            item.setModule(null);
        }

        List<NavigationModuleEntity> children = moduleRepository.findChildren(id);
        for (NavigationModuleEntity child : children) {
            child.setParentModule(null);
        }

        module.setDeleted(true);
        module.setActive(false);
        moduleRepository.save(module);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_MODULE", id.toString(), module.getCode(),
                    ContentDetails.deleted("NAVIGATION_MODULE", id.toString(), module.getCode()))
            .commit();
    }

    @Transactional
    public void activateModule(Long id) {
        NavigationModuleEntity module = moduleRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Module not found: " + id));
        module.setActive(true);
        moduleRepository.save(module);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_MODULE", id.toString(), module.getCode(),
                    ContentDetails.activated("NAVIGATION_MODULE", id.toString(), module.getCode()))
            .commit();
    }

    @Transactional
    public void deactivateModule(Long id) {
        NavigationModuleEntity module = moduleRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Module not found: " + id));
        module.setActive(false);
        moduleRepository.save(module);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_MODULE", id.toString(), module.getCode(),
                    ContentDetails.deactivated("NAVIGATION_MODULE", id.toString(), module.getCode()))
            .commit();
    }

    @Transactional
    public void reorderModule(Long id, int sortOrder) {
        NavigationModuleEntity module = moduleRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Module not found: " + id));
        module.setSortOrder(sortOrder);
        moduleRepository.save(module);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_MODULE", id.toString(), module.getCode(),
                    ContentDetails.reordered("NAVIGATION_MODULE", 1))
            .commit();
    }
}
