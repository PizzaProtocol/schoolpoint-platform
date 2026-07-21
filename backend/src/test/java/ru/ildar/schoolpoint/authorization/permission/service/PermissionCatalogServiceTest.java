package ru.ildar.schoolpoint.authorization.permission.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionCatalogResponse;
import ru.ildar.schoolpoint.authorization.permission.mapper.PermissionResponseMapper;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PermissionCatalogServiceTest {

    @Mock
    private PermissionRepository permissionRepository;

    @Mock
    private TranslationService translationService;

    private PermissionCatalogService service;
    private PermissionResponseMapper permissionResponseMapper;

    private static PermissionEntity buildPermission(long id, String code,
                                                     PermissionCategory category,
                                                     boolean active, boolean assignable) {
        return PermissionEntity.builder()
            .id(id).code(code)
            .name("name-" + code)
            .shortDescription("short-" + code)
            .longDescription("long-" + code)
            .category(category)
            .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.CURRICULUM)
            .active(active)
            .assignable(assignable)
            .build();
    }

    @BeforeEach
    void setUp() {
        permissionResponseMapper = new PermissionResponseMapper();
        service = new PermissionCatalogService(permissionRepository, permissionResponseMapper);

        when(translationService.translate(anySet())).thenAnswer(invocation -> {
            Set<String> keys = invocation.getArgument(0);
            return keys.stream().collect(Collectors.toMap(k -> k, k -> "translated-" + k));
        });
        when(translationService.translate(anyString())).thenAnswer(invocation -> "translated-" + invocation.getArgument(0));
    }

    @Test
    void findAllActive_delegatesToRepository() {
        PermissionEntity p = buildPermission(1L, "USER_VIEW", PermissionCategory.USERS, true, true);
        when(permissionRepository.findByActiveTrue()).thenReturn(List.of(p));

        List<PermissionEntity> result = service.findAllActive();

        assertEquals(1, result.size());
        assertEquals("USER_VIEW", result.get(0).getCode());
    }

    @Test
    void computeCatalogVersion_returnsMaxUpdatedAtAsEpochMillis() {
        Instant t = Instant.ofEpochMilli(1_700_000_000_000L);
        when(permissionRepository.findMaxUpdatedAtOfActive()).thenReturn(Optional.of(t));

        assertEquals(1_700_000_000_000L, service.computeCatalogVersion());
    }

    @Test
    void computeCatalogVersion_empty_returnsZero() {
        when(permissionRepository.findMaxUpdatedAtOfActive()).thenReturn(Optional.empty());

        assertEquals(0L, service.computeCatalogVersion());
    }

    @Test
    void getActivePermissionCatalog_mapsAllFields() {
        PermissionEntity assignable = buildPermission(11L, "X", PermissionCategory.SECURITY, true, true);
        PermissionEntity nonAssignable = buildPermission(12L, "WORKSPACE_FLAG", PermissionCategory.WORKSPACE, true, false);
        when(permissionRepository.findByActiveTrue()).thenReturn(List.of(assignable, nonAssignable));
        when(permissionRepository.findMaxUpdatedAtOfActive())
            .thenReturn(Optional.of(Instant.parse("2026-07-05T12:00:00Z")));

        PermissionCatalogResponse catalog = service.getActivePermissionCatalog();

        assertEquals(2, catalog.permissions().size());
        assertEquals(Instant.parse("2026-07-05T12:00:00Z").toEpochMilli(), catalog.version());

        var byCode = catalog.permissions().stream()
            .collect(Collectors.toMap(r -> r.code(), r -> r));
        assertTrue(byCode.get("X").assignable());
        assertFalse(byCode.get("WORKSPACE_FLAG").assignable());
    }

    @Test
    void getActivePermissionCatalog_versionDerivedFromMaxUpdatedAt() {
        Instant t = Instant.parse("2030-01-01T00:00:00Z");
        when(permissionRepository.findByActiveTrue())
            .thenReturn(List.of(buildPermission(1L, "USER_VIEW", PermissionCategory.USERS, true, true)));
        when(permissionRepository.findMaxUpdatedAtOfActive()).thenReturn(Optional.of(t));

        PermissionCatalogResponse catalog = service.getActivePermissionCatalog();

        assertEquals(t.toEpochMilli(), catalog.version());
    }

    @Test
    void getActivePermissionCatalog_excludesDeprecatedPermissions() {
        PermissionEntity activePerm = buildPermission(11L, "USER_VIEW", PermissionCategory.USERS, true, true);
        PermissionEntity deprecatedPerm = PermissionEntity.builder()
                .id(12L).code("SETTINGS_MANAGE").name("Manage Settings")
                .shortDescription("short-SETTINGS_MANAGE")
                .longDescription("long-SETTINGS_MANAGE")
                .category(PermissionCategory.SETTINGS)
                .domain(ru.ildar.schoolpoint.authorization.security.model.PermissionDomain.SETTINGS)
                .active(true).assignable(true).deprecated(true)
                .replacementPermissionCode("SETTINGS_VIEW")
                .build();
        when(permissionRepository.findByActiveTrue()).thenReturn(List.of(activePerm, deprecatedPerm));
        when(permissionRepository.findMaxUpdatedAtOfActive()).thenReturn(Optional.of(Instant.now()));

        PermissionCatalogResponse catalog = service.getActivePermissionCatalog();

        assertEquals(1, catalog.permissions().size());
        assertEquals("USER_VIEW", catalog.permissions().getFirst().code());
        assertTrue(catalog.permissions().stream().noneMatch(p -> p.deprecated()));
    }

    @Test
    void getActivePermissionCatalog_emptyActiveRows_returnsVersionZero() {
        when(permissionRepository.findByActiveTrue()).thenReturn(List.of());
        when(permissionRepository.findMaxUpdatedAtOfActive()).thenReturn(Optional.empty());

        PermissionCatalogResponse catalog = service.getActivePermissionCatalog();

        assertTrue(catalog.permissions().isEmpty());
        assertEquals(0L, catalog.version());
    }
}
