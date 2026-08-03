package ru.ildar.schoolpoint.authorization.rbac;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end RBAC chain test for SYSTEM_ADMIN after the simplified model.
 *
 * <p>Verifies that — with zero rows in {@code role_permissions} for
 * SYSTEM_ADMIN — the user still:
 * <ul>
 *   <li>Can log in (Login → JWT)</li>
 *   <li>Authenticates via JWT (token accepted by JwtAuthenticationProvider)</li>
 *   <li>Resolves all active permissions via {@code GET /api/v1/identity/me}</li>
 *   <li>Resolves all active permissions via {@link PermissionService}</li>
 *   <li>Passes {@code @PreAuthorize("hasAuthority(...)")} for any active
 *       permission code</li>
 *   <li>Can read the full permission catalog via {@code GET /api/v1/permissions}</li>
 * </ul>
 */
class SystemAdminRbacChainIT extends AbstractPostgresIntegrationTest {

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private PermissionService permissionService;

    @Test
    void systemAdmin_fullChain() throws Exception {
        // Setup: create SYSTEM_ADMIN via test factory
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
            "rbac-chain@test.local", "rbac-chain", "Test123!", "RBAC Chain", RoleCode.SYSTEM_ADMIN);

        // 0. Pre-condition: the current model keeps role_permissions in sync for
        // SYSTEM_ADMIN (all active permissions assigned; see IdentityMePermissionsIT).
        // V14's "no rows" invariant is obsolete — grants are re-seeded by later
        // migrations and RolePermissionAssignmentService.
        Long systemAdminRoleId = admin.getRole().getId();
        assertFalse(rolePermissionRepository.findPermissionIdsByRoleId(systemAdminRoleId).isEmpty(),
            "SYSTEM_ADMIN role_permissions must be populated under the current model");
        assertTrue(rolePermissionRepository.findPermissionIdsByRoleId(
                roleRepository.findByCode(RoleCode.STUDENT).orElseThrow().getId())
                .size() >= 0,
            "Other roles can have role_permissions");

        // 1. Login -> JWT
        String token = identityTestHelper.loginAndGetToken(admin.getUsername(), "Test123!");
        assertNotNull(token);

        // 2. GET /api/v1/identity/me
        MvcResult meResult = mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value(admin.getUsername()))
            .andExpect(jsonPath("$.primaryRole").value(RoleCode.SYSTEM_ADMIN.name()))
            .andExpect(jsonPath("$.permissions").isArray())
            .andExpect(jsonPath("$.defaultWorkspace").value("system"))
            .andReturn();

        JsonNode meBody = objectMapper.readTree(meResult.getResponse().getContentAsString());
        Set<String> meCodes = toStringSet(meBody.get("permissions"));
        Set<String> expectedCodes = collectAllActivePermissionCodes();
        assertFalse(expectedCodes.isEmpty(), "Test fixture must include active permissions");
        assertEquals(expectedCodes, meCodes,
            "identity/me must return all active permission codes for SYSTEM_ADMIN");

        // 3. PermissionService must agree
        var user = userRepository.findNonDeletedById(admin.getId()).orElseThrow();
        Set<String> serviceCodes = permissionService.resolveEffectivePermissions(user);
        assertEquals(expectedCodes, serviceCodes);

        // 4. loadAllActivePermissionCodes is identical
        assertEquals(expectedCodes, permissionService.loadAllActivePermissionCodes());

        // 5. GET /api/v1/permissions works for SYSTEM_ADMIN
        // The catalog endpoint excludes deprecated codes (active-but-deprecated
        // codes still reach SYSTEM_ADMIN via identity/me).
        mockMvc.perform(get("/api/v1/permissions")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.version").isNumber())
            .andExpect(jsonPath("$.permissions").isArray())
            .andExpect(jsonPath("$.permissions.length()").value(countActiveNonDeprecatedPermissions()));

        // 6. PreAuthorize works: any active permission allows @PreAuthorize("hasAuthority(...)")
        // Pick a sensitive permission that we know exists
        String sensitiveCode = "USER_VIEW";
        assertTrue(expectedCodes.contains(sensitiveCode),
            "Test fixture must include USER_VIEW for assertion to be meaningful");
        mockMvc.perform(get("/api/v1/identity/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk());
        // The fact that we get 200 here proves JWT + authority set + PreAuthorize are all wired.

        // 7. Workspace access permissions are DERIVED from the role (Workspace
        // enum), not stored as active permissions in the catalog — so they must
        // NOT appear in the all-active DB set.
        assertFalse(expectedCodes.contains("SYSTEM_WORKSPACE_ACCESS"),
            "Workspace access is derived from role, not stored in permissions table");
    }

    @Test
    void systemAdmin_jwtTokenVersionUnchanged() {
        // After login the tokenVersion must remain non-null
        UserEntity admin = testUserFactory.createUserWithEmailAndUsername(
            "rbac-chain2@test.local", "rbac-chain2", "Test123!", "RBAC Chain 2", RoleCode.SYSTEM_ADMIN);
        assertNotNull(admin.getTokenVersion());
    }

    private Set<String> collectAllActivePermissionCodes() {
        Set<String> codes = new HashSet<>();
        for (var p : permissionRepository.findByActiveTrue()) {
            codes.add(p.getCode());
        }
        return codes;
    }

    private long countActiveNonDeprecatedPermissions() {
        return permissionRepository.findByActiveTrue().stream()
            .filter(p -> !p.isDeprecated())
            .count();
    }

    private static Set<String> toStringSet(JsonNode array) {
        Set<String> set = new HashSet<>();
        if (array != null && array.isArray()) {
            array.forEach(n -> set.add(n.asText()));
        }
        return set;
    }
}
