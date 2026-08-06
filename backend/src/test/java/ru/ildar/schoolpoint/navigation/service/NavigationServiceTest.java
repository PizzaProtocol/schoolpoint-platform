package ru.ildar.schoolpoint.navigation.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.navigation.dto.NavigationNodeResponse;
import ru.ildar.schoolpoint.navigation.dto.NavigationResponse;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.navigation.filter.NavigationVisibilityPolicy;
import ru.ildar.schoolpoint.navigation.filter.NavigationTreePruner;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationDefaultState;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationStatus;
import ru.ildar.schoolpoint.navigation.repository.NavigationItemRepository;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;
import ru.ildar.schoolpoint.navigation.repository.NavigationVersionRepository;
import ru.ildar.schoolpoint.navigation.repository.ScreenPermissionRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.workspace.model.Workspace;
import ru.ildar.schoolpoint.workspace.service.WorkspacePolicy;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NavigationServiceTest {

    @Mock private NavigationModuleRepository moduleRepository;
    @Mock private NavigationItemRepository itemRepository;
    @Mock private NavigationVersionRepository versionRepository;
    @Mock private ScreenPermissionRepository screenPermissionRepository;
    @Mock private UserRepository userRepository;
    @Mock private PermissionService permissionService;
    @Mock private NavigationVisibilityPolicy visibilityPolicy;
    @Mock private NavigationTreePruner treePruner;
    @Mock private WorkspacePolicy workspacePolicy;
    @Mock private TranslationService translationService;

    private NavigationService navigationService;

    @BeforeEach
    void setUp() {
        navigationService = new NavigationService(
                moduleRepository, itemRepository, versionRepository, screenPermissionRepository,
                userRepository, permissionService, visibilityPolicy, treePruner, workspacePolicy,
                translationService);
        when(screenPermissionRepository.findAllScreenPermissionMappings()).thenReturn(List.of());
    }

    private UserEntity userWithRole(RoleCode roleCode, Long userId) {
        RoleEntity role = RoleEntity.builder().id(10L).code(roleCode).build();
        return UserTestBuilder.aUser()
                .withId(userId)
                .withRole(role)
                .build();
    }

    private NavigationModuleEntity module(Long id, String code, Workspace workspace, int sortOrder) {
        return NavigationModuleEntity.builder()
                .id(id)
                .code(code)
                .workspace(workspace)
                .titleKey("menu." + code.toLowerCase())
                .icon("icon_" + code.toLowerCase())
                .sortOrder(sortOrder)
                .visible(true)
                .active(true)
                .build();
    }

    private NavigationItemEntity item(Long id, String code, NavigationItemType type,
                                       NavigationModuleEntity module, NavigationItemEntity parent,
                                       int sortOrder, NavigationDefaultState defaultState) {
        return NavigationItemEntity.builder()
                .id(id)
                .code(code)
                .type(type)
                .module(module)
                .parent(parent)
                .titleKey("menu." + code.toLowerCase())
                .icon("icon_" + code.toLowerCase())
                .sortOrder(sortOrder)
                .visible(true)
                .enabled(true)
                .defaultState(defaultState)
                .build();
    }

    /**
     * Sets up visibilityPolicy and treePruner mocks to include all items.
     */
    private void mockAllIncluded(List<NavigationItemEntity> items) {
        Set<Long> allIds = new HashSet<>();
        for (NavigationItemEntity item : items) {
            allIds.add(item.getId());
            // Force-include ancestors so tree structure is preserved
            NavigationItemEntity p = item.getParent();
            while (p != null && allIds.add(p.getId())) {
                p = p.getParent();
            }
        }
        Set<Long> allowed = new HashSet<>();
        for (NavigationItemEntity item : items) {
            allowed.add(item.getId());
        }
        when(visibilityPolicy.filter(anyList(), any())).thenReturn(allowed);
        when(treePruner.prune(anyList(), anySet())).thenReturn(allIds);
    }

    // =========================================================================
    // 1. NavigationModule не попадает напрямую в REST API
    // =========================================================================

    @Test
    void moduleNodes_useGroupTypeNotModuleTypeInResponse() {
        Long userId = 1L;
        UserEntity user = userWithRole(RoleCode.ADMINISTRATOR, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.ADMIN));
        when(versionRepository.findVersion()).thenReturn(Optional.of(1L));

        NavigationModuleEntity dictModule = module(1L, "DICTIONARIES", Workspace.ADMIN, 20);
        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(dictModule));

        NavigationItemEntity subjects = item(101L, "SUBJECTS", NavigationItemType.MENU, dictModule, null, 1, NavigationDefaultState.VISIBLE);
        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(subjects));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of("SUBJECT_MANAGE"));
        mockAllIncluded(List.of(subjects));

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertEquals(1, response.tree().size());
        NavigationNodeResponse root = response.tree().get(0);
        assertEquals(NavigationItemType.GROUP, root.nodeType(),
                "Module must appear as GROUP in REST API, not MODULE");
        assertThrows(IllegalArgumentException.class, () -> NavigationItemType.valueOf("MODULE"),
                "NavigationItemType.MODULE must not exist - old clients never see it");
    }

    // =========================================================================
    // 2. NavigationResponse содержит только корректные NavigationNode types
    // =========================================================================

    @Test
    void responseContainsOnlyValidNodeTypes() {
        Long userId = 2L;
        UserEntity user = userWithRole(RoleCode.ADMINISTRATOR, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.ADMIN));
        when(versionRepository.findVersion()).thenReturn(Optional.of(2L));

        NavigationModuleEntity dictModule = module(2L, "DICTIONARIES", Workspace.ADMIN, 20);
        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(dictModule));

        var group = item(201L, "ACADEMIC_GROUP", NavigationItemType.GROUP, dictModule, null, 1, NavigationDefaultState.VISIBLE);
        var subjects = item(202L, "SUBJECTS", NavigationItemType.MENU, dictModule, group, 1, NavigationDefaultState.VISIBLE);
        var programs = item(203L, "PROGRAMS", NavigationItemType.MENU, dictModule, group, 2, NavigationDefaultState.VISIBLE);
        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(group, subjects, programs));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of("SUBJECT_MANAGE", "PROGRAM_VIEW"));
        mockAllIncluded(List.of(group, subjects, programs));

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertEquals(1, response.tree().size());
        NavigationNodeResponse root = response.tree().get(0);
        assertEquals(NavigationItemType.GROUP, root.nodeType());

        assertEquals(1, root.children().size());
        NavigationNodeResponse academicGroup = root.children().get(0);
        assertEquals(NavigationItemType.GROUP, academicGroup.nodeType());
        assertEquals("ACADEMIC_GROUP", academicGroup.code());

        assertEquals(2, academicGroup.children().size());
        assertEquals(NavigationItemType.MENU, academicGroup.children().get(0).nodeType());
        assertEquals(NavigationItemType.MENU, academicGroup.children().get(1).nodeType());

        for (NavigationNodeResponse node : flattenTree(response.tree())) {
            assertNotEquals(null, node.nodeType(), "Every node must have a type");
            assertTrue(
                    node.nodeType() == NavigationItemType.GROUP
                            || node.nodeType() == NavigationItemType.MENU
                            || node.nodeType() == NavigationItemType.LINK
                            || node.nodeType() == NavigationItemType.EXTERNAL
                            || node.nodeType() == NavigationItemType.HEADER
                            || node.nodeType() == NavigationItemType.DIVIDER,
                    "Unexpected node type: " + node.nodeType());
        }
    }

    private List<NavigationNodeResponse> flattenTree(List<NavigationNodeResponse> nodes) {
        List<NavigationNodeResponse> result = new ArrayList<>();
        for (NavigationNodeResponse node : nodes) {
            result.add(node);
            result.addAll(flattenTree(node.children()));
        }
        return result;
    }

    // =========================================================================
    // 3. Legacy migration wrapper (GROUP with same code as module) is skipped
    // =========================================================================

    @Test
    void legacyGroupWrapperWithSameCodeAsModule_isSkipped() {
        Long userId = 3L;
        UserEntity user = userWithRole(RoleCode.ADMINISTRATOR, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.ADMIN));
        when(versionRepository.findVersion()).thenReturn(Optional.of(3L));

        NavigationModuleEntity dictModule = module(3L, "DICTIONARIES", Workspace.ADMIN, 20);
        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(dictModule));

        var legacyGroup = item(301L, "DICTIONARIES", NavigationItemType.GROUP, dictModule, null, 0, NavigationDefaultState.VISIBLE);
        var subjects = item(302L, "SUBJECTS", NavigationItemType.MENU, dictModule, legacyGroup, 1, NavigationDefaultState.VISIBLE);
        var schools = item(303L, "SCHOOLS", NavigationItemType.MENU, dictModule, legacyGroup, 2, NavigationDefaultState.VISIBLE);
        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(legacyGroup, subjects, schools));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of("SUBJECT_MANAGE", "SCHOOL_VIEW"));
        mockAllIncluded(List.of(legacyGroup, subjects, schools));

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertEquals(1, response.tree().size());
        NavigationNodeResponse dictNode = response.tree().get(0);
        assertEquals("DICTIONARIES", dictNode.code());

        assertEquals(2, dictNode.children().size());
        assertEquals("SUBJECTS", dictNode.children().get(0).code());
        assertEquals("SCHOOLS", dictNode.children().get(1).code());
    }

    // =========================================================================
    // 4. GROUP inside MODULE works correctly
    // =========================================================================

    @Test
    void groupInsideModule_isPreservedAsSubgroup() {
        Long userId = 4L;
        UserEntity user = userWithRole(RoleCode.ADMINISTRATOR, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.ADMIN));
        when(versionRepository.findVersion()).thenReturn(Optional.of(4L));

        NavigationModuleEntity dictModule = module(4L, "DICTIONARIES", Workspace.ADMIN, 20);
        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(dictModule));

        var academicGroup = item(401L, "ACADEMIC_PROCESS", NavigationItemType.GROUP, dictModule, null, 1, NavigationDefaultState.VISIBLE);
        var subjects = item(402L, "SUBJECTS", NavigationItemType.MENU, dictModule, academicGroup, 1, NavigationDefaultState.VISIBLE);
        var programs = item(403L, "PROGRAMS", NavigationItemType.MENU, dictModule, academicGroup, 2, NavigationDefaultState.VISIBLE);
        var orgGroup = item(404L, "ORGANIZATIONS", NavigationItemType.GROUP, dictModule, null, 2, NavigationDefaultState.VISIBLE);
        var schools = item(405L, "SCHOOLS", NavigationItemType.MENU, dictModule, orgGroup, 1, NavigationDefaultState.VISIBLE);
        var classes = item(406L, "CLASSES", NavigationItemType.MENU, dictModule, orgGroup, 2, NavigationDefaultState.VISIBLE);

        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(academicGroup, subjects, programs, orgGroup, schools, classes));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of("SUBJECT_MANAGE", "PROGRAM_VIEW", "SCHOOL_VIEW", "CLASS_VIEW"));
        mockAllIncluded(List.of(academicGroup, subjects, programs, orgGroup, schools, classes));

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertEquals(1, response.tree().size());
        NavigationNodeResponse dictNode = response.tree().get(0);

        assertEquals(2, dictNode.children().size());
        assertEquals("ACADEMIC_PROCESS", dictNode.children().get(0).code());
        assertEquals(NavigationItemType.GROUP, dictNode.children().get(0).nodeType());
        assertEquals(2, dictNode.children().get(0).children().size());

        assertEquals("ORGANIZATIONS", dictNode.children().get(1).code());
        assertEquals(NavigationItemType.GROUP, dictNode.children().get(1).nodeType());
        assertEquals(2, dictNode.children().get(1).children().size());
    }

    // =========================================================================
    // 5. Empty GROUP inside module is removed
    // =========================================================================

    @Test
    void emptyGroupInsideModule_isRemoved() {
        Long userId = 5L;
        UserEntity user = userWithRole(RoleCode.ADMINISTRATOR, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.ADMIN));
        when(versionRepository.findVersion()).thenReturn(Optional.of(5L));

        NavigationModuleEntity dictModule = module(5L, "DICTIONARIES", Workspace.ADMIN, 20);
        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(dictModule));

        var academicGroup = item(501L, "ACADEMIC_PROCESS", NavigationItemType.GROUP, dictModule, null, 1, NavigationDefaultState.VISIBLE);
        var subjects = item(502L, "SUBJECTS", NavigationItemType.MENU, dictModule, academicGroup, 1, NavigationDefaultState.VISIBLE);
        var orgGroup = item(503L, "ORGANIZATIONS", NavigationItemType.GROUP, dictModule, null, 2, NavigationDefaultState.VISIBLE);
        var schools = item(504L, "SCHOOLS", NavigationItemType.MENU, dictModule, orgGroup, 1, NavigationDefaultState.VISIBLE);

        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(academicGroup, subjects, orgGroup, schools));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of("SCHOOL_VIEW"));

        // Visibility policy mock simulates the real filter chain: ScreenPermissionFilter
        // would reject SUBJECTS (screen REFERENCE_SUBJECTS requires SUBJECT_MANAGE,
        // which the user lacks). Only SCHOOLS passes.
        when(visibilityPolicy.filter(anyList(), any())).thenAnswer(invocation -> {
            List<NavigationItemEntity> items = invocation.getArgument(0);
            Set<Long> allowed = new HashSet<>();
            for (NavigationItemEntity item : items) {
                if (item.getCode().equals("SCHOOLS")) {
                    allowed.add(item.getId());
                }
            }
            return allowed;
        });

        // Tree pruner: force-include parents + remove empty containers
        when(treePruner.prune(anyList(), anySet())).thenAnswer(invocation -> {
            List<NavigationItemEntity> items = invocation.getArgument(0);
            Set<Long> allowed = invocation.getArgument(1);

            Map<Long, List<NavigationItemEntity>> childrenByParent = new HashMap<>();
            Map<Long, NavigationItemEntity> itemById = new HashMap<>();
            Map<Long, Long> parentByChildId = new HashMap<>();

            for (NavigationItemEntity item : items) {
                itemById.put(item.getId(), item);
                if (item.getParent() != null) {
                    Long pid = item.getParent().getId();
                    parentByChildId.put(item.getId(), pid);
                    childrenByParent.computeIfAbsent(pid, k -> new ArrayList<>()).add(item);
                }
            }

            // Force-include parents
            Set<Long> included = new HashSet<>(allowed);
            for (Long id : allowed) {
                Long current = parentByChildId.get(id);
                while (current != null && included.add(current)) {
                    current = parentByChildId.get(current);
                }
            }

            // Count included children per parent
            Map<Long, Integer> childCount = new HashMap<>();
            for (Long id : included) {
                Long pid = parentByChildId.get(id);
                if (pid != null) {
                    childCount.merge(pid, 1, Integer::sum);
                }
            }

            // Remove empty containers bottom-up
            Deque<Long> queue = new ArrayDeque<>();
            for (Long id : included) {
                NavigationItemEntity item = itemById.get(id);
                if (item != null
                        && (item.getType() == NavigationItemType.GROUP || item.getType() == NavigationItemType.HEADER)) {
                    if (childCount.getOrDefault(id, 0) == 0) {
                        queue.add(id);
                    }
                }
            }

            Set<Long> result = new HashSet<>(included);
            while (!queue.isEmpty()) {
                Long id = queue.poll();
                if (!result.remove(id)) continue;
                Long pid = parentByChildId.get(id);
                if (pid != null && result.contains(pid)) {
                    int rem = childCount.merge(pid, -1, Integer::sum);
                    if (rem == 0) {
                        NavigationItemEntity parent = itemById.get(pid);
                        if (parent != null
                                && (parent.getType() == NavigationItemType.GROUP || parent.getType() == NavigationItemType.HEADER)) {
                            queue.add(pid);
                        }
                    }
                }
            }

            return result;
        });

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertEquals(1, response.tree().size());
        NavigationNodeResponse dictNode = response.tree().get(0);

        assertEquals(1, dictNode.children().size());
        assertEquals("ORGANIZATIONS", dictNode.children().get(0).code());
        assertEquals(1, dictNode.children().get(0).children().size());
        assertEquals("SCHOOLS", dictNode.children().get(0).children().get(0).code());
    }

    // =========================================================================
    // 6. Empty module is removed
    // =========================================================================

    @Test
    void emptyModule_shouldBeRemovedFromResponse() {
        Long userId = 6L;
        UserEntity user = userWithRole(RoleCode.ADMINISTRATOR, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.ADMIN));
        when(versionRepository.findVersion()).thenReturn(Optional.of(6L));

        NavigationModuleEntity dictionaries = module(6L, "DICTIONARIES", Workspace.ADMIN, 20);
        NavigationModuleEntity security = module(7L, "ROLE_MANAGEMENT", Workspace.ADMIN, 10);

        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(security, dictionaries));

        NavigationItemEntity subjects = item(601L, "SUBJECTS", NavigationItemType.MENU, dictionaries, null, 1, NavigationDefaultState.HIDDEN);
        NavigationItemEntity schools = item(602L, "SCHOOLS", NavigationItemType.MENU, dictionaries, null, 2, NavigationDefaultState.HIDDEN);
        NavigationItemEntity roles = item(603L, "ROLES", NavigationItemType.MENU, security, null, 1, NavigationDefaultState.HIDDEN);

        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(subjects, schools, roles));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of());

        when(visibilityPolicy.filter(anyList(), any())).thenReturn(Collections.emptySet());
        when(treePruner.prune(anyList(), anySet())).thenReturn(Collections.emptySet());

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertTrue(response.tree().isEmpty(), "All modules should be empty and removed");
    }

    // =========================================================================
    // 7. Старые клиенты корректно разбирают NavigationResponse
    // =========================================================================

    @Test
    void responseStructure_isBackwardCompatible() {
        Long userId = 7L;
        UserEntity user = userWithRole(RoleCode.SYSTEM_ADMIN, userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspacePolicy.resolve(anyList())).thenReturn(EnumSet.of(Workspace.SYSTEM));
        when(versionRepository.findVersion()).thenReturn(Optional.of(7L));

        NavigationModuleEntity sysAdmin = module(8L, "SYS_ADMINISTRATION", Workspace.SYSTEM, 10);
        when(moduleRepository.findRootModules(anyList())).thenReturn(List.of(sysAdmin));

        NavigationItemEntity usersItem = item(701L, "USERS", NavigationItemType.MENU, sysAdmin, null, 1, NavigationDefaultState.VISIBLE);
        NavigationItemEntity auditItem = item(702L, "AUDIT_LOG", NavigationItemType.MENU, sysAdmin, null, 2, NavigationDefaultState.VISIBLE);

        when(itemRepository.findAllActiveByModuleIds(anyList())).thenReturn(List.of(usersItem, auditItem));
        when(itemRepository.findAllActiveWithoutModule(anyList())).thenReturn(List.of());
        when(permissionService.resolveEffectivePermissions(user)).thenReturn(Set.of("USER_VIEW", "AUDIT_VIEW"));
        mockAllIncluded(List.of(usersItem, auditItem));

        NavigationResponse response = navigationService.getNavigationTree(userId);

        assertEquals(1, response.tree().size());
        NavigationNodeResponse node = response.tree().get(0);
        assertNotNull(node.code(), "code must not be null");
        assertNotNull(node.titleKey(), "titleKey must not be null");
        assertNotNull(node.nodeType(), "nodeType must not be null");
        assertNotNull(node.children(), "children must not be null (use empty list)");
        assertNotNull(node.status(), "status must not be null");
        assertTrue(node.order() >= 0, "order must be non-negative");
        assertEquals("SYS_ADMINISTRATION", node.code());
        assertEquals(2, node.children().size());
    }
}
