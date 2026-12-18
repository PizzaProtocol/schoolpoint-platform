package ru.ildar.schoolpoint.user.controller;

import jakarta.annotation.PostConstruct;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCategory;
import ru.ildar.schoolpoint.authorization.security.model.PermissionDomain;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;
import ru.ildar.schoolpoint.user.dto.UpdatePreferencesRequest;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Access control for {@code /api/v1/admin/users/{userId}/preferences}.
 *
 * <p>Verifies that reading/updating another user's lesson preferences is
 * allowed only for administrators (USER_VIEW / USER_EDIT), returns 403 for
 * non-administrators, 401 without authentication, and 404 for an unknown user.
 *
 * <p>Note: the {@code test} profile uses an in-memory H2 database with Flyway
 * disabled, so the {@code permissions} catalog is not seeded by migrations.
 * The test configuration below inserts the {@code USER_VIEW} and
 * {@code USER_EDIT} permission rows so that a SYSTEM_ADMIN user (which is
 * granted every active permission) obtains the corresponding authorities.
 */
@Import(AdminUserPreferencesControllerIntegrationTest.RolesTestConfig.class)
class AdminUserPreferencesControllerIntegrationTest extends BaseIntegrationTest {

    @TestConfiguration
    static class RolesTestConfig {
        @Autowired
        private RoleRepository roleRepository;

        @Autowired
        private PermissionRepository permissionRepository;

        @PostConstruct
        void seedRolesAndPermissions() {
            for (RoleCode code : new RoleCode[]{RoleCode.ADMINISTRATOR, RoleCode.SYSTEM_ADMIN, RoleCode.STUDENT}) {
                if (roleRepository.findByCode(code).isEmpty()) {
                    roleRepository.save(RoleEntity.builder().code(code).build());
                }
            }
            if (permissionRepository.findByCode("USER_VIEW").isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code("USER_VIEW")
                        .name("View users")
                        .shortDescription("View user list and details")
                        .longDescription("Allows viewing the list of users and individual user profiles")
                        .category(PermissionCategory.USERS)
                        .domain(PermissionDomain.USERS)
                        .active(true)
                        .assignable(true)
                        .deprecated(false)
                        .build());
            }
            if (permissionRepository.findByCode("USER_EDIT").isEmpty()) {
                permissionRepository.save(PermissionEntity.builder()
                        .code("USER_EDIT")
                        .name("Edit users")
                        .shortDescription("Modify existing user accounts")
                        .longDescription("Allows modifying existing user accounts and their settings")
                        .category(PermissionCategory.USERS)
                        .domain(PermissionDomain.USERS)
                        .active(true)
                        .assignable(true)
                        .deprecated(false)
                        .build());
            }
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private UserEntity administrator;
    private UserEntity nonAdmin;
    private String adminToken;
    private String nonAdminToken;

    @BeforeEach
    void setUp() throws Exception {
        administrator = testUserFactory.createUserWithEmailAndUsername(
                "admin-prefs@schoolpoint.local", "adminprefs", "AdminPassword123!",
                "Administrator", RoleCode.SYSTEM_ADMIN);
        nonAdmin = testUserFactory.createUserWithEmailAndUsername(
                "student-prefs@schoolpoint.local", "studentprefs", "StudentPassword123!",
                "Student", RoleCode.STUDENT);

        // Give the foreign target a known preference value
        userRepository.updateDefaultLessonsPerTopic(nonAdmin.getId(), 7);

        adminToken = identityTestHelper.loginAndGetToken("adminprefs", "AdminPassword123!");
        nonAdminToken = identityTestHelper.loginAndGetToken("studentprefs", "StudentPassword123!");
    }

    @Test
    void getForeignPreferences_asNonAdmin_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/admin/users/{userId}/preferences", nonAdmin.getId())
                        .header("Authorization", "Bearer " + nonAdminToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void patchForeignPreferences_asNonAdmin_returns403AndDoesNotChangeValue() throws Exception {
        mockMvc.perform(patch("/api/v1/admin/users/{userId}/preferences", nonAdmin.getId())
                        .header("Authorization", "Bearer " + nonAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(12))))
                .andExpect(status().isForbidden());

        assertThat(userRepository.findById(nonAdmin.getId()))
                .isPresent()
                .get()
                .satisfies(u -> assertThat(u.getDefaultLessonsPerTopic()).isEqualTo(7));
    }

    @Test
    void getPreferences_asAdmin_returns200() throws Exception {
        mockMvc.perform(get("/api/v1/admin/users/{userId}/preferences", nonAdmin.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(7));
    }

    @Test
    void patchPreferences_asAdmin_persists() throws Exception {
        mockMvc.perform(patch("/api/v1/admin/users/{userId}/preferences", nonAdmin.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferencesRequest(12))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultLessonsPerTopic").value(12));

        assertThat(userRepository.findById(nonAdmin.getId()))
                .isPresent()
                .get()
                .satisfies(u -> assertThat(u.getDefaultLessonsPerTopic()).isEqualTo(12));
    }

    @Test
    void getForeignPreferences_withoutAuth_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/admin/users/{userId}/preferences", nonAdmin.getId()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getForeignPreferences_unknownUser_returns404() throws Exception {
        mockMvc.perform(get("/api/v1/admin/users/{userId}/preferences", 999999L)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNotFound());
    }
}
