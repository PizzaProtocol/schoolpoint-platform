package ru.ildar.schoolpoint.navigation.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.dto.NavigationNodeResponse;
import ru.ildar.schoolpoint.navigation.dto.NavigationResponse;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationStatus;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationTarget;
import ru.ildar.schoolpoint.navigation.exception.NavigationTreeIntegrityException;
import ru.ildar.schoolpoint.navigation.filter.NavigationVisibilityPolicy;
import ru.ildar.schoolpoint.navigation.filter.NavigationTreePruner;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;
import ru.ildar.schoolpoint.navigation.repository.NavigationVersionRepository;
import ru.ildar.schoolpoint.navigation.repository.ScreenPermissionRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.workspace.model.Workspace;
import ru.ildar.schoolpoint.workspace.service.WorkspacePolicy;

import lombok.extern.slf4j.Slf4j;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
public class NavigationService {

    private final NavigationModuleRepository moduleRepository;
    private final NavigationItemRepository itemRepository;
    private final NavigationVersionRepository versionRepository;
    private final ScreenPermissionRepository screenPermissionRepository;
    private final UserRepository userRepository;
    private final PermissionService permissionService;
    private final NavigationVisibilityPolicy visibilityPolicy;
    private final NavigationTreePruner treePruner;
    private final WorkspacePolicy workspacePolicy;
    private final TranslationService translationService;

    public NavigationService(NavigationModuleRepository moduleRepository,
                              NavigationItemRepository itemRepository,
                              NavigationVersionRepository versionRepository,
                              ScreenPermissionRepository screenPermissionRepository,
                              UserRepository userRepository,
                              PermissionService permissionService,
                              NavigationVisibilityPolicy visibilityPolicy,
                              NavigationTreePruner treePruner,
                              WorkspacePolicy workspacePolicy,
                              TranslationService translationService) {
        this.moduleRepository = moduleRepository;
        this.itemRepository = itemRepository;
        this.versionRepository = versionRepository;
        this.screenPermissionRepository = screenPermissionRepository;
        this.userRepository = userRepository;
        this.permissionService = permissionService;
        this.visibilityPolicy = visibilityPolicy;
        this.treePruner = treePruner;
        this.workspacePolicy = workspacePolicy;
        this.translationService = translationService;
    }

    @Transactional(readOnly = true)
    public NavigationResponse getNavigationTree(Long userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("User not found: " + userId));

        EnumSet<Workspace> userWorkspaces = workspacePolicy.resolve(
                user.getRole() != null ? List.of(user.getRole().getCode()) : List.of());

        long version = versionRepository.findVersion().orElse(0L);

        if (userWorkspaces.isEmpty()) {
            log.debug("No workspaces resolved for user {}, returning empty tree", userId);
            return new NavigationResponse(List.of(), version);
        }

        List<Workspace> workspaceList = userWorkspaces.stream().toList();

        List<NavigationModuleEntity> modules = moduleRepository.findRootModules(workspaceList);
        if (modules.isEmpty()) {
            log.debug("No modules found for workspaces {}, returning empty tree", workspaceList);
            return new NavigationResponse(List.of(), version);
        }

        Set<Long> moduleIds = modules.stream()
                .map(NavigationModuleEntity::getId)
                .collect(Collectors.toSet());

        List<NavigationItemEntity> allItems = new ArrayList<>(
                itemRepository.findAllActiveByModuleIds(List.copyOf(moduleIds)));
        allItems.addAll(itemRepository.findAllActiveWithoutModule(workspaceList));

        if (allItems.isEmpty()) {
            log.debug("No navigation items found, returning empty tree");
            return new NavigationResponse(List.of(), version);
        }

        Map<String, Set<String>> screenPermissions = loadScreenPermissions();
        Set<String> permissions = permissionService.resolveEffectivePermissions(user);

        NavigationContext ctx = NavigationContext.builder()
                .user(user)
                .roleCode(user.getRole().getCode())
                .systemAdmin(user.getRole().getCode() == RoleCode.SYSTEM_ADMIN)
                .effectivePermissionCodes(permissions)
                .screenPermissions(screenPermissions)
                .build();

        Set<Long> allowedItems = visibilityPolicy.filter(allItems, ctx);
        Set<Long> includedItems = treePruner.prune(allItems, allowedItems);

        Map<Long, List<NavigationItemEntity>> parentMap = allItems.stream()
                .filter(i -> i.getParent() != null)
                .collect(Collectors.groupingBy(
                        i -> i.getParent().getId(),
                        Collectors.collectingAndThen(
                                Collectors.toCollection(ArrayList::new),
                                list -> {
                                    list.sort(Comparator.comparingInt(NavigationItemEntity::getSortOrder));
                                    return List.copyOf(list);
                                }
                        )
                ));

        List<NavigationNodeResponse> tree = buildModuleTree(modules, allItems, parentMap, includedItems);

        List<NavigationItemEntity> legacyItems = allItems.stream()
                .filter(i -> i.getModule() == null)
                .toList();

        List<NavigationNodeResponse> legacyTree = legacyItems.stream()
                .filter(i -> i.getParent() == null)
                .filter(i -> includedItems.contains(i.getId()))
                .sorted(Comparator.comparingInt(NavigationItemEntity::getSortOrder))
                .map(i -> buildNode(i, parentMap, includedItems, new HashSet<>()))
                .filter(Objects::nonNull)
                .toList();

        List<NavigationNodeResponse> combined = new ArrayList<>(tree);
        combined.addAll(legacyTree);

        log.debug("Navigation tree built: {} top-level items, {} included items out of {}",
                combined.size(), includedItems.size(), allItems.size());

        return new NavigationResponse(combined, version);
    }

    private Map<String, Set<String>> loadScreenPermissions() {
        var mappings = screenPermissionRepository.findAllScreenPermissionMappings();
        Map<String, Set<String>> result = new HashMap<>();
        for (var mapping : mappings) {
            result.computeIfAbsent(mapping.screenCode(), k -> new HashSet<>()).add(mapping.permissionCode());
        }
        return result;
    }

    private List<NavigationNodeResponse> buildModuleTree(
            List<NavigationModuleEntity> modules,
            List<NavigationItemEntity> allItems,
            Map<Long, List<NavigationItemEntity>> parentMap,
            Set<Long> includedItems) {

        Map<Long, List<NavigationItemEntity>> itemsByModule = allItems.stream()
                .filter(i -> i.getModule() != null)
                .collect(Collectors.groupingBy(i -> i.getModule().getId(), Collectors.toList()));

        List<NavigationNodeResponse> result = new ArrayList<>();
        for (NavigationModuleEntity module : modules) {
            List<NavigationNodeResponse> moduleChildren = collectModuleChildren(
                    module, itemsByModule, parentMap, includedItems);

            if (!moduleChildren.isEmpty()) {
                String moduleTitle = module.getTitleKey() != null
                        ? translationService.translate(module.getTitleKey())
                        : null;
                result.add(new NavigationNodeResponse(
                        module.getCode(),
                        NavigationItemType.GROUP,
                        module.getTitleKey(),
                        moduleTitle,
                        module.getIcon(),
                        null,
                        moduleChildren,
                        NavigationStatus.ACTIVE,
                        module.getSortOrder(),
                        null,
                        null
                ));
            }
        }
        return result;
    }

    private List<NavigationNodeResponse> collectModuleChildren(
            NavigationModuleEntity module,
            Map<Long, List<NavigationItemEntity>> itemsByModule,
            Map<Long, List<NavigationItemEntity>> parentMap,
            Set<Long> includedItems) {

        List<NavigationItemEntity> moduleItems = itemsByModule.getOrDefault(module.getId(), List.of());

        List<NavigationItemEntity> rootItems = new ArrayList<>();
        for (NavigationItemEntity item : moduleItems) {
            if (item.getParent() != null) continue;
            if (isLegacyGroupWrapper(item, module)) {
                rootItems.addAll(parentMap.getOrDefault(item.getId(), List.of()));
            } else {
                rootItems.add(item);
            }
        }

        return rootItems.stream()
                .filter(i -> includedItems.contains(i.getId()))
                .sorted(Comparator.comparingInt(NavigationItemEntity::getSortOrder))
                .map(i -> buildNode(i, parentMap, includedItems, new HashSet<>()))
                .filter(Objects::nonNull)
                .toList();
    }

    private boolean isLegacyGroupWrapper(NavigationItemEntity item, NavigationModuleEntity module) {
        return item.getType() == NavigationItemType.GROUP
                && item.getCode().equals(module.getCode());
    }

    @Transactional(readOnly = true)
    public long getCurrentVersion() {
        return versionRepository.findVersion().orElse(0L);
    }

    private NavigationNodeResponse buildNode(NavigationItemEntity item,
                                               Map<Long, List<NavigationItemEntity>> parentMap,
                                               Set<Long> includedItems,
                                               Set<Long> recursionStack) {
        if (!recursionStack.add(item.getId())) {
            throw new NavigationTreeIntegrityException(
                    "Cycle detected in navigation tree: " + item.getCode());
        }

        try {
            List<NavigationItemEntity> allChildren = parentMap.getOrDefault(item.getId(), List.of());

            List<NavigationNodeResponse> children = allChildren.stream()
                    .filter(c -> includedItems.contains(c.getId()))
                    .map(c -> buildNode(c, parentMap, includedItems, recursionStack))
                    .filter(Objects::nonNull)
                    .toList();

            boolean isContainer = item.getType() == NavigationItemType.GROUP
                    || item.getType() == NavigationItemType.HEADER;
            if (isContainer && children.isEmpty()) {
                return null;
            }

            return toNavigationNodeResponse(item, children);
        } finally {
            recursionStack.remove(item.getId());
        }
    }

    private NavigationNodeResponse toNavigationNodeResponse(NavigationItemEntity item,
                                                               List<NavigationNodeResponse> children) {
        NavigationStatus status = item.isEnabled()
                ? NavigationStatus.ACTIVE : NavigationStatus.DISABLED;

        NavigationTarget screenCode = item.getScreen() != null
                ? NavigationTarget.valueOf(item.getScreen().getCode())
                : null;

        String title = item.getTitleKey() != null
                ? translationService.translate(item.getTitleKey())
                : null;

        return new NavigationNodeResponse(
                item.getCode(),
                item.getType(),
                item.getTitleKey(),
                title,
                item.getIcon(),
                screenCode,
                children,
                status,
                item.getSortOrder(),
                null,
                null
        );
    }
}
