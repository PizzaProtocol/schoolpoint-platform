package ru.ildar.schoolpoint.rolepermission;

import com.fasterxml.jackson.databind.ObjectMapper;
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
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.rolepermission.controller.RolePermissionController;
import ru.ildar.schoolpoint.rolepermission.dto.ReplaceRolePermissionsRequest;
import ru.ildar.schoolpoint.rolepermission.service.RolePermissionService;

import java.util.List;
import java.util.Set;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * MVC slice test for {@link RolePermissionController}.
 *
 * <p>Tests only the controller layer (serialization, HTTP status, response structure).
 * Security filter chain is disabled — see separate test class
 * {@code RolePermissionControllerSecurityTest} for 401/403, JWT filter,
 * and PermissionEvaluator tests.
 */
@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = RolePermissionController.class,
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.ASSIGNABLE_TYPE,
                classes = ru.ildar.schoolpoint.config.SecurityConfig.class))
@DisplayName("RolePermissionController MVC")
class RolePermissionControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private RolePermissionService rolePermissionService;

    @BeforeEach
    void setUpSecurityContext() {
        var currentUser = new CurrentUser(1L, "admin", false);
        var authorities = List.of(
                new SimpleGrantedAuthority(PermissionCode.ROLE_ASSIGN),
                new SimpleGrantedAuthority(PermissionCode.ROLE_VIEW)
        );
        var authentication = new UsernamePasswordAuthenticationToken(currentUser, null, authorities);
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    @Nested
    @DisplayName("GET /api/v1/roles/{roleCode}/permissions")
    class GetRolePermissions {

        @Test
        @DisplayName("returns 200 with assigned and available permissions")
        void validRoleCode_returns200() throws Exception {
            given(rolePermissionService.getRolePermissions(RoleCode.TEACHER))
                    .willReturn(RolePermissionFixtures.teacherPermissions());

            // @formatter:off
            mockMvc.perform(get("/api/v1/roles/TEACHER/permissions"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))

                    // — response structure —
                    .andExpect(jsonPath("$.roleId").value(4))
                    .andExpect(jsonPath("$.roleCode").value(RoleCode.TEACHER.name()))
                    .andExpect(jsonPath("$.assignedPermissions").isArray())
                    .andExpect(jsonPath("$.assignedPermissions.length()").value(1))
                    .andExpect(jsonPath("$.availablePermissions").isArray())
                    .andExpect(jsonPath("$.availablePermissions.length()").value(1))

                    // — assignedPermissions[0] —
                    .andExpect(jsonPath("$.assignedPermissions[0].id").value(101))
                    .andExpect(jsonPath("$.assignedPermissions[0].code").value(PermissionCode.STUDENT_GRADE_CREATE))
                    .andExpect(jsonPath("$.assignedPermissions[0].displayName").value("Создание оценок обучающихся"))
                    .andExpect(jsonPath("$.assignedPermissions[0].shortDescription").value("Создание новых оценок."))
                    .andExpect(jsonPath("$.assignedPermissions[0].category").value("ASSESSMENT"))
                    .andExpect(jsonPath("$.assignedPermissions[0].domain").value("ASSESSMENT"))
                    .andExpect(jsonPath("$.assignedPermissions[0].assignable").value(true))
                    .andExpect(jsonPath("$.assignedPermissions[0].active").value(true))
                    .andExpect(jsonPath("$.assignedPermissions[0].deprecated").value(false))
                    .andExpect(jsonPath("$.assignedPermissions[0].replacementPermissionCode").isEmpty())

                    // — availablePermissions[0] —
                    .andExpect(jsonPath("$.availablePermissions[0].code").value(PermissionCode.AUDIT_VIEW))
                    .andExpect(jsonPath("$.availablePermissions[0].assignable").value(true));
            // @formatter:on

            verify(rolePermissionService, times(1)).getRolePermissions(RoleCode.TEACHER);
            verifyNoMoreInteractions(rolePermissionService);
        }

        @Test
        @DisplayName("returns 400 for invalid role code")
        void invalidRoleCode_returns400() throws Exception {
            mockMvc.perform(get("/api/v1/roles/INVALID_ROLE/permissions"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(rolePermissionService);
        }

        @Test
        @DisplayName("returns 400 for lowercase role code")
        void lowerCaseRoleCode_returns400() throws Exception {
            mockMvc.perform(get("/api/v1/roles/teacher/permissions"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(rolePermissionService);
        }

        @Test
        @DisplayName("returns 500 when service throws exception")
        void serviceException_returns500() throws Exception {
            given(rolePermissionService.getRolePermissions(RoleCode.TEACHER))
                    .willThrow(new RuntimeException("Database error"));

            mockMvc.perform(get("/api/v1/roles/TEACHER/permissions"))
                    .andExpect(status().isInternalServerError());

            verify(rolePermissionService, times(1)).getRolePermissions(RoleCode.TEACHER);
        }

        @Test
        @DisplayName("preserves order of assigned permissions")
        void preservesAssignedOrder() throws Exception {
            var first = RolePermissionFixtures.studentGradeCreate();
            var second = RolePermissionFixtures.auditRead();
            given(rolePermissionService.getRolePermissions(RoleCode.TEACHER))
                    .willReturn(RolePermissionFixtures.rolePermissions(
                            4L, "TEACHER", List.of(first, second), List.of()));

            mockMvc.perform(get("/api/v1/roles/TEACHER/permissions"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.assignedPermissions.length()").value(2))
                    .andExpect(jsonPath("$.assignedPermissions[0].code").value(PermissionCode.STUDENT_GRADE_CREATE))
                    .andExpect(jsonPath("$.assignedPermissions[1].code").value(PermissionCode.AUDIT_VIEW));

            verify(rolePermissionService, times(1)).getRolePermissions(RoleCode.TEACHER);
        }
    }

    @Nested
    @DisplayName("PUT /api/v1/roles/{roleId}/permissions")
    class ReplaceRolePermissions {

        @Test
        @DisplayName("returns 200 with updated permission snapshot")
        void validRequest_returns200() throws Exception {
            var body = new ReplaceRolePermissionsRequest(Set.of(101L, 102L));
            given(rolePermissionService.replaceRolePermissions(eq(4L), anySet(), anyLong(), any(), anyList()))
                    .willReturn(RolePermissionFixtures.teacherSnapshot());

            // @formatter:off
            mockMvc.perform(put("/api/v1/roles/4/permissions")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))

                    // — response structure —
                    .andExpect(jsonPath("$.roleId").value(4))
                    .andExpect(jsonPath("$.roleCode").value("TEACHER"))
                    .andExpect(jsonPath("$.permissions").isArray())
                    .andExpect(jsonPath("$.permissions.length()").value(1))

                    // — permissions[0] —
                    .andExpect(jsonPath("$.permissions[0].id").value(101))
                    .andExpect(jsonPath("$.permissions[0].code").value(PermissionCode.STUDENT_GRADE_CREATE))
                    .andExpect(jsonPath("$.permissions[0].displayName").value("Создание оценок обучающихся"))
                    .andExpect(jsonPath("$.permissions[0].assignable").value(true))
                    .andExpect(jsonPath("$.permissions[0].active").value(true))
                    .andExpect(jsonPath("$.permissions[0].deprecated").value(false))
                    .andExpect(jsonPath("$.permissions[0].replacementPermissionCode").isEmpty());
            // @formatter:on

            verify(rolePermissionService, times(1)).replaceRolePermissions(
                    eq(4L), argThat(s -> s.containsAll(Set.of(101L, 102L))), anyLong(), any(), anyList());
            verifyNoMoreInteractions(rolePermissionService);
        }

        @Test
        @DisplayName("returns 200 with empty permission list when no permissions assigned")
        void emptySet_returns200() throws Exception {
            var body = new ReplaceRolePermissionsRequest(Set.of());
            given(rolePermissionService.replaceRolePermissions(eq(4L), anySet(), anyLong(), any(), anyList()))
                    .willReturn(RolePermissionFixtures.emptySnapshot());

            mockMvc.perform(put("/api/v1/roles/4/permissions")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                    .andExpect(jsonPath("$.roleId").value(4))
                    .andExpect(jsonPath("$.roleCode").value("TEACHER"))
                    .andExpect(jsonPath("$.permissions").isArray())
                    .andExpect(jsonPath("$.permissions.length()").value(0));

            verify(rolePermissionService, times(1)).replaceRolePermissions(
                    eq(4L), eq(Set.of()), anyLong(), any(), anyList());
        }

        @Test
        @DisplayName("returns 500 when service throws exception")
        void serviceException_returns500() throws Exception {
            var body = new ReplaceRolePermissionsRequest(Set.of(101L));
            given(rolePermissionService.replaceRolePermissions(eq(4L), anySet(), anyLong(), any(), anyList()))
                    .willThrow(new RuntimeException("Database error"));

            mockMvc.perform(put("/api/v1/roles/4/permissions")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isInternalServerError());

            verify(rolePermissionService, times(1)).replaceRolePermissions(
                    eq(4L), anySet(), anyLong(), any(), anyList());
        }

        @Test
        @DisplayName("returns 400 for malformed JSON body")
        void malformedJson_returns400() throws Exception {
            mockMvc.perform(put("/api/v1/roles/4/permissions")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{invalid}"))
                    .andExpect(status().isBadRequest());

            verifyNoInteractions(rolePermissionService);
        }

        @Test
        @DisplayName("returns 500 for unsupported media type (no dedicated handler)")
        void unsupportedMediaType_returns500() throws Exception {
            mockMvc.perform(put("/api/v1/roles/4/permissions")
                            .contentType(MediaType.TEXT_PLAIN)
                            .content("plain text"))
                    .andExpect(status().isInternalServerError());

            verifyNoInteractions(rolePermissionService);
        }
    }

    @Nested
    @DisplayName("HTTP method validation")
    class MethodValidation {

        @Test
        @DisplayName("returns 405 for POST")
        void post_notAllowed_returns405() throws Exception {
            var body = new ReplaceRolePermissionsRequest(Set.of(1L));

            mockMvc.perform(post("/api/v1/roles/4/permissions")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isMethodNotAllowed());
        }

        @Test
        @DisplayName("returns 404 for DELETE (endpoint removed)")
        void delete_notFound_returns404() throws Exception {
            mockMvc.perform(delete("/api/v1/roles/4/permissions/STUDENT_GRADE_CREATE"))
                    .andExpect(status().isNotFound());
        }
    }
}
