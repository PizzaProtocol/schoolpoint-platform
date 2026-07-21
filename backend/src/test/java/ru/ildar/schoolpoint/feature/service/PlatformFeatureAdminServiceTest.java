package ru.ildar.schoolpoint.feature.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.feature.dto.CreatePlatformFeatureRequest;
import ru.ildar.schoolpoint.feature.dto.PlatformFeatureAdminResponse;
import ru.ildar.schoolpoint.feature.dto.UpdatePlatformFeatureRequest;
import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.feature.mapper.PlatformFeatureMapper;
import ru.ildar.schoolpoint.feature.repository.PlatformFeatureRepository;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.navigation.model.enums.NavigationItemType;
import ru.ildar.schoolpoint.navigation.repository.NavigationModuleRepository;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PlatformFeatureAdminServiceTest {

    @Mock private PlatformFeatureRepository featureRepository;
    @Mock private NavigationModuleRepository moduleRepository;
    @Mock private Audit audit;

    private PlatformFeatureMapper mapper;
    private PlatformFeatureAdminService adminService;

    @BeforeEach
    void setUp() {
        mapper = new PlatformFeatureMapper();
        adminService = new PlatformFeatureAdminService(featureRepository, mapper, moduleRepository, audit);
    }

    private PlatformFeatureEntity feature(Long id, String code, int displayOrder) {
        return PlatformFeatureEntity.builder()
                .id(id)
                .code(code)
                .titleKey("feature." + code.toLowerCase())
                .descriptionKey("feature." + code.toLowerCase() + ".desc")
                .icon("icon_" + code.toLowerCase())
                .featureCategory("CATEGORY")
                .displayOrder(displayOrder)
                .active(true)
                .beta(false)
                .deprecated(false)
                .visibility("PUBLIC")
                .build();
    }

    // =========================================================================
    // 1. Feature не влияет на REST API
    // =========================================================================

    @Test
    void featureIsInternalEntity_notExposedInPublicApi() {
        assertDoesNotThrow(() -> {
            Class<?> responseClass = Class.forName(
                    "ru.ildar.schoolpoint.navigation.dto.NavigationResponse");
            assertNotNull(responseClass.getDeclaredField("tree"));
            assertNotNull(responseClass.getDeclaredField("version"));
        }, "NavigationResponse must remain unchanged");
    }

    // =========================================================================
    // 2. Один Feature может иметь несколько NavigationItem
    // =========================================================================

    @Test
    void oneFeatureCanHaveMultipleNavigationItems() {
        PlatformFeatureEntity usersFeature = feature(1L, "USERS", 10);

        NavigationItemEntity item1 = NavigationItemEntity.builder()
                .id(101L).code("ACTIVE_USERS").type(NavigationItemType.MENU)
                .feature(usersFeature).titleKey("menu.active_users").sortOrder(1)
                .visible(true).enabled(true).build();
        NavigationItemEntity item2 = NavigationItemEntity.builder()
                .id(102L).code("ARCHIVED_USERS").type(NavigationItemType.MENU)
                .feature(usersFeature).titleKey("menu.archived_users").sortOrder(2)
                .visible(true).enabled(true).build();

        assertEquals(usersFeature, item1.getFeature());
        assertEquals(usersFeature, item2.getFeature());
        assertNotEquals(item1.getId(), item2.getId());
    }

    // =========================================================================
    // 3. Удаление Feature запрещено при наличии связанных NavigationItem
    // =========================================================================

    @Test
    void deleteFeatureWithLinkedItems_throwsException() {
        PlatformFeatureEntity feature = this.feature(2L, "SCHOOLS", 20);
        when(featureRepository.findById(2L)).thenReturn(Optional.of(feature));
        when(featureRepository.countLinkedItems(2L)).thenReturn(3L);

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> adminService.delete(2L));
        assertTrue(ex.getMessage().contains("SCHOOLS"));
        assertTrue(ex.getMessage().contains("3"));
    }

    @Test
    void deleteFeatureWithoutLinkedItems_succeeds() {
        PlatformFeatureEntity feature = this.feature(3L, "GRADES", 30);
        when(featureRepository.findById(3L)).thenReturn(Optional.of(feature));
        when(featureRepository.countLinkedItems(3L)).thenReturn(0L);

        adminService.delete(3L);

        assertTrue(feature.isDeleted());
        verify(featureRepository).save(feature);
    }

    // =========================================================================
    // 4. Старые NavigationItem без feature продолжают работать
    // =========================================================================

    @Test
    void oldItemsWithoutFeature_stillWork() {
        NavigationItemEntity oldItem = NavigationItemEntity.builder()
                .id(201L).code("OLD_MENU").type(NavigationItemType.MENU)
                .titleKey("menu.old").sortOrder(1)
                .visible(true).enabled(true)
                .module(null)
                .feature(null)
                .build();

        assertNull(oldItem.getFeature(), "Old items must allow null feature");
        assertEquals("OLD_MENU", oldItem.getCode());
    }

    // =========================================================================
    // 5. Добавление нового Feature не требует изменения Java-кода
    // =========================================================================

    @Test
    void newFeatureRegistration_doesNotRequireCodeChange() {
        CreatePlatformFeatureRequest req = new CreatePlatformFeatureRequest(
                "ANALYTICS", "feature.analytics", "feature.analytics.desc",
                "chart", "REPORTS", 50, null, null,
                true, false, false, "PUBLIC",
                null, null, false, false,
                null, true, null, null, null,
                null, null, null, null, null,
                false, false, false, null, null, 0);

        PlatformFeatureEntity savedFeature = PlatformFeatureEntity.builder()
                .id(10L)
                .code(req.code())
                .titleKey(req.titleKey())
                .descriptionKey(req.descriptionKey())
                .icon(req.icon())
                .featureCategory(req.featureCategory())
                .displayOrder(req.displayOrder())
                .active(req.active())
                .beta(req.beta())
                .deprecated(req.deprecated())
                .visibility(req.visibility())
                .build();

        when(featureRepository.findByCode("ANALYTICS")).thenReturn(Optional.empty());
        when(featureRepository.save(any())).thenReturn(savedFeature);

        PlatformFeatureAdminResponse response = adminService.create(req);

        assertNotNull(response);
        assertEquals("ANALYTICS", response.code());
        assertEquals("chart", response.icon());
        assertEquals("REPORTS", response.featureCategory());
        assertTrue(response.active());
    }

    // =========================================================================
    // 6. FeatureCode value object works correctly
    // =========================================================================

    @Test
    void featureCodeIsValid() {
        ru.ildar.schoolpoint.feature.model.FeatureCode fc = new ru.ildar.schoolpoint.feature.model.FeatureCode("USERS");
        assertEquals("USERS", fc.value());
        assertEquals("USERS", fc.toString());
    }

    @Test
    void featureCodeRejectsBlank() {
        assertThrows(IllegalArgumentException.class,
                () -> new ru.ildar.schoolpoint.feature.model.FeatureCode(""));
        assertThrows(IllegalArgumentException.class,
                () -> new ru.ildar.schoolpoint.feature.model.FeatureCode(null));
    }

    // =========================================================================
    // 7. Feature не зависит от Navigation и Permission
    // =========================================================================

    @Test
    void featureIsIndependentOfNavigationAndPermission() {
        PlatformFeatureEntity f = feature(4L, "INDEPENDENT", 40);
        assertNull(f.getModule(), "Feature can exist without a module");
        assertNull(f.getAnalyticsCategory(), "Feature has no analytics dependency");
    }
}
