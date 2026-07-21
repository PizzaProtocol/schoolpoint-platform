package ru.ildar.schoolpoint.authorization.permission.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionCatalogService;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.config.JwtService;

import java.util.List;

import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * MVC slice test for {@link PermissionController}.
 *
 * <p>Tests only the controller layer (serialization, HTTP status, response structure).
 * Security filter chain is disabled — see {@code PermissionControllerSecurityTest}
 * for 401/403, JWT filter, and PermissionEvaluator tests.
 *
 * <p>See Also: {@code PermissionControllerSecurityTest} (separate test class).
 */
@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = PermissionController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = ru.ildar.schoolpoint.config.SecurityConfig.class))
@DisplayName("PermissionController MVC")
class PermissionControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private PermissionCatalogService permissionCatalogService;

    @MockitoBean
    private PermissionService permissionService;

    @BeforeEach
    void setUp() {
        var currentUser = new CurrentUser(1L, "admin", false);
        var auth = new UsernamePasswordAuthenticationToken(
                currentUser, null,
                List.of(new SimpleGrantedAuthority(PermissionCode.PERMISSION_VIEW)));
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @Nested
    @DisplayName("GET /api/v1/permissions — happy path")
    class HappyPath {

        @Test
        @DisplayName("returns catalog with version and permissions")
        void returnsVersionedCatalog() throws Exception {
            var userView = PermissionFixtures.userView();
            var auditView = PermissionFixtures.auditView();
            var workspaceAccess = PermissionFixtures.workspaceAccess();

            given(permissionCatalogService.getActivePermissionCatalog())
                    .willReturn(PermissionFixtures.catalog(userView, auditView, workspaceAccess));

            // @formatter:off
            mockMvc.perform(get("/api/v1/permissions"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))

                    // — response structure —
                    .andExpect(jsonPath("$.version").isNumber())
                    .andExpect(jsonPath("$.version").value(1_700_000_000_000L))
                    .andExpect(jsonPath("$.permissions").isArray())
                    .andExpect(jsonPath("$.permissions.length()").value(3))

                    // — permissions[0]: USER_VIEW —
                    .andExpect(jsonPath("$.permissions[0].id").value(1))
                    .andExpect(jsonPath("$.permissions[0].code").value(PermissionCode.USER_VIEW))
                    .andExpect(jsonPath("$.permissions[0].displayName").value("Просмотр пользователей"))
                    .andExpect(jsonPath("$.permissions[0].shortDescription").value("Просмотр списка пользователей."))
                    .andExpect(jsonPath("$.permissions[0].longDescription").value("Позволяет просматривать пользователей."))
                    .andExpect(jsonPath("$.permissions[0].category").value("USERS"))
                    .andExpect(jsonPath("$.permissions[0].domain").value("USERS"))
                    .andExpect(jsonPath("$.permissions[0].assignable").value(true))
                    .andExpect(jsonPath("$.permissions[0].active").value(true))
                    .andExpect(jsonPath("$.permissions[0].deprecated").value(false))
                    .andExpect(jsonPath("$.permissions[0].replacementPermissionCode").isEmpty())

                    // — permissions[1]: AUDIT_VIEW —
                    .andExpect(jsonPath("$.permissions[1].code").value(PermissionCode.AUDIT_VIEW))
                    .andExpect(jsonPath("$.permissions[1].assignable").value(true))
                    .andExpect(jsonPath("$.permissions[1].active").value(true))

                    // — permissions[2]: SYSTEM_WORKSPACE_ACCESS (non-assignable) —
                    .andExpect(jsonPath("$.permissions[2].code").value(PermissionCode.SYSTEM_WORKSPACE_ACCESS))
                    .andExpect(jsonPath("$.permissions[2].category").value("WORKSPACE"))
                    .andExpect(jsonPath("$.permissions[2].assignable").value(false))
                    .andExpect(jsonPath("$.permissions[2].active").value(true));
            // @formatter:on

            verify(permissionCatalogService, times(1)).getActivePermissionCatalog();
            verifyNoMoreInteractions(permissionCatalogService);
        }

        @Test
        @DisplayName("preserves permission order as returned by service")
        void preservesOrder() throws Exception {
            var userView = PermissionFixtures.userView();
            var auditView = PermissionFixtures.auditView();

            given(permissionCatalogService.getActivePermissionCatalog())
                    .willReturn(PermissionFixtures.catalog(userView, auditView));

            mockMvc.perform(get("/api/v1/permissions"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.permissions.length()").value(2))
                    .andExpect(jsonPath("$.permissions[0].code").value(PermissionCode.USER_VIEW))
                    .andExpect(jsonPath("$.permissions[1].code").value(PermissionCode.AUDIT_VIEW));

            verify(permissionCatalogService, times(1)).getActivePermissionCatalog();
        }
    }

    @Nested
    @DisplayName("GET /api/v1/permissions — edge cases")
    class EdgeCases {

        @Test
        @DisplayName("returns version 0 when catalog is empty")
        void emptyCatalog_returnsZeroVersion() throws Exception {
            given(permissionCatalogService.getActivePermissionCatalog())
                    .willReturn(PermissionFixtures.emptyCatalog());

            mockMvc.perform(get("/api/v1/permissions"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.version").value(0))
                    .andExpect(jsonPath("$.permissions.length()").value(0));

            verify(permissionCatalogService, times(1)).getActivePermissionCatalog();
        }

        @Test
        @DisplayName("returns 500 when service throws exception")
        void serviceException_returnsInternalServerError() throws Exception {
            given(permissionCatalogService.getActivePermissionCatalog())
                    .willThrow(new RuntimeException("Database connection failed"));

            mockMvc.perform(get("/api/v1/permissions"))
                    .andExpect(status().isInternalServerError());

            verify(permissionCatalogService, times(1)).getActivePermissionCatalog();
        }
    }
}
