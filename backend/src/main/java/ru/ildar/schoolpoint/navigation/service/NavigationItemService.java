package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.navigation.dto.CreateNavigationItemRequest;
import ru.ildar.schoolpoint.navigation.dto.MoveNavigationItemRequest;
import ru.ildar.schoolpoint.navigation.dto.NavigationItemAdminMapper;
import ru.ildar.schoolpoint.navigation.dto.NavigationItemAdminResponse;
import ru.ildar.schoolpoint.navigation.dto.UpdateNavigationItemRequest;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.ScreenEntity;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Instant;
import java.util.List;

@Service
public class NavigationItemService {

    private final NavigationItemRepository itemRepository;
    private final NavigationItemAdminMapper itemMapper;
    private final NavigationCycleDetector cycleDetector;
    private final NavigationValidationService validationService;
    private final NavigationTreeBuilder treeBuilder;
    private final UserRepository userRepository;
    private final Audit audit;

    public NavigationItemService(NavigationItemRepository itemRepository,
                                  NavigationItemAdminMapper itemMapper,
                                  NavigationCycleDetector cycleDetector,
                                  NavigationValidationService validationService,
                                  NavigationTreeBuilder treeBuilder,
                                  UserRepository userRepository,
                                  Audit audit) {
        this.itemRepository = itemRepository;
        this.itemMapper = itemMapper;
        this.cycleDetector = cycleDetector;
        this.validationService = validationService;
        this.treeBuilder = treeBuilder;
        this.userRepository = userRepository;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<NavigationItemAdminResponse> getAll() {
        return treeBuilder.buildTree();
    }

    @Transactional
    public NavigationItemAdminResponse create(CreateNavigationItemRequest req, Long userId) {
        ScreenEntity screen = validationService.resolveScreen(req.type(), req.screenCode());

        NavigationItemEntity item = NavigationItemEntity.builder()
                .code(req.code())
                .parent(validationService.resolveParent(req.parentCode()))
                .module(validationService.resolveModule(req.moduleCode()))
                .feature(validationService.resolveFeature(req.featureCode()))
                .titleKey(req.titleKey())
                .icon(req.icon())
                .screen(screen)
                .type(req.type())
                .sortOrder(req.sortOrder())
                .visible(req.visible())
                .enabled(req.enabled())
                .defaultState(req.defaultState())
                .workspace(req.workspace())
                .createdBy(userReference(userId))
                .build();

        cycleDetector.validate(item, itemRepository.findAll());

        itemRepository.save(item);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_ITEM", item.getId().toString(), item.getCode(),
                    ContentDetails.created("NAVIGATION_ITEM", item.getId().toString(), item.getCode()))
            .by(userId, null, null, null)
            .commit();
        return itemMapper.toResponse(item, List.of());
    }

    @Transactional
    public NavigationItemAdminResponse update(Long id, UpdateNavigationItemRequest req, Long userId) {
        NavigationItemEntity item = itemRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Navigation item not found: " + id));

        if (req.code() != null) item.setCode(req.code());
        if (req.titleKey() != null) item.setTitleKey(req.titleKey());
        if (req.icon() != null) item.setIcon(req.icon());
        if (req.type() != null) item.setType(req.type());
        if (req.sortOrder() != null) item.setSortOrder(req.sortOrder());
        if (req.visible() != null) item.setVisible(req.visible());
        if (req.enabled() != null) item.setEnabled(req.enabled());
        if (req.defaultState() != null) item.setDefaultState(req.defaultState());
        if (req.workspace() != null) item.setWorkspace(req.workspace());

        if (req.moduleCode() != null && !req.moduleCode().isBlank()) {
            item.setModule(validationService.resolveModule(req.moduleCode()));
        } else if (req.moduleCode() != null && req.moduleCode().isBlank()) {
            item.setModule(null);
        }

        if (req.featureCode() != null && !req.featureCode().isBlank()) {
            item.setFeature(validationService.resolveFeature(req.featureCode()));
        } else if (req.featureCode() != null && req.featureCode().isBlank()) {
            item.setFeature(null);
        }

        NavigationItemType effectiveType = req.type() != null ? req.type() : item.getType();
        NavigationTarget newScreenCode = req.screenCode() != null ? req.screenCode() : null;
        item.setScreen(validationService.resolveScreen(effectiveType, newScreenCode));

        if (req.parentCode() != null && !req.parentCode().isBlank()) {
            item.setParent(validationService.resolveParent(req.parentCode()));
        } else if (req.parentCode() != null && req.parentCode().isBlank()) {
            item.setParent(null);
        }

        if (item.getParent() != null) {
            cycleDetector.validate(item, itemRepository.findAll());
        }

        item.setUpdatedBy(userReference(userId));
        itemRepository.save(item);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_ITEM", id.toString(), item.getCode(),
                    ContentDetails.updated("NAVIGATION_ITEM", id.toString(), item.getCode()))
            .by(userId, null, null, null)
            .commit();
        return itemMapper.toResponse(item, List.of());
    }

    @Transactional
    public void softDelete(Long id, Long userId) {
        NavigationItemEntity item = itemRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Navigation item not found: " + id));
        item.setDeleted(true);
        item.setDeletedAt(Instant.now());
        item.setUpdatedBy(userReference(userId));
        itemRepository.save(item);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_ITEM", id.toString(), item.getCode(),
                    ContentDetails.deleted("NAVIGATION_ITEM", id.toString(), item.getCode()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public void restore(Long id, Long userId) {
        NavigationItemEntity item = itemRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Navigation item not found: " + id));
        item.setDeleted(false);
        item.setDeletedAt(null);
        item.setUpdatedBy(userReference(userId));
        itemRepository.save(item);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_ITEM", id.toString(), item.getCode(),
                    ContentDetails.restored("NAVIGATION_ITEM", id.toString(), item.getCode()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public void move(Long id, MoveNavigationItemRequest req, Long userId) {
        NavigationItemEntity item = itemRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Navigation item not found: " + id));

        if (req.parentId() != null) {
            NavigationItemEntity parent = itemRepository.findById(req.parentId())
                    .orElseThrow(() -> new NotFoundException(
                            "Parent not found: " + req.parentId()));
            item.setParent(parent);
        } else {
            item.setParent(null);
        }

        item.setSortOrder(req.sortOrder());

        if (item.getParent() != null) {
            cycleDetector.validate(item, itemRepository.findAll());
        }

        item.setUpdatedBy(userReference(userId));
        itemRepository.save(item);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "NAVIGATION_ITEM", id.toString(), item.getCode(),
                    ContentDetails.of("NAVIGATION_ITEM", id.toString(), item.getCode(), "MOVED"))
            .by(userId, null, null, null)
            .commit();
    }

    private UserEntity userReference(Long userId) {
        return userRepository.getReferenceById(userId);
    }
}
