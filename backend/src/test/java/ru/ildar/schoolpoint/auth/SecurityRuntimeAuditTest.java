package ru.ildar.schoolpoint.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.user.dto.ChangePasswordRequest;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.support.BaseIntegrationTest;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Runtime security audit test.
 *
 * <p>Tests HTTP status codes for various endpoints with a user
 * that has mustChangePassword=true.
 */
public class SecurityRuntimeAuditTest extends BaseIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserFactory userFactory;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private ObjectMapper objectMapper;

    private UserEntity testUser;
    private String jwtToken;

    @BeforeEach
    void setUp() {
        String rawPassword = "OldPassword123!";
        String encodedPassword = passwordEncoder.encode(rawPassword);

        UserCreationSpec spec = new UserCreationSpec(
                "audituser",
                "audituser@schoolpoint.local",
                encodedPassword,
                "Audit User",
                null,
                null
        );
        testUser = userFactory.create(spec, UserCreationPolicy.bootstrapAdmin());
        testUser.requirePasswordChange();

        RoleEntity adminRole = roleRepository.findByCode(RoleCode.SYSTEM_ADMIN)
                .orElseThrow(() -> new IllegalStateException("SYSTEM_ADMIN role not found"));
        testUser.setRole(adminRole);

        testUser = userRepository.save(testUser);

        jwtToken = jwtService.generateAccessToken(testUser);
    }

    @AfterEach
    void cleanup() {
        userRepository.deleteAll();
    }

    @Test
    void test_identity_me_with_mustChangePassword() throws Exception {
        mockMvc.perform(get("/api/v1/identity/me")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk());
    }

    @Test
    void test_auth_password_change_with_mustChangePassword() throws Exception {
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPassword123!",
                "NewPassword456!"
        );
        mockMvc.perform(post("/api/v1/auth/password/change")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNoContent());
    }

    @Test
    void test_users_me_password_with_mustChangePassword() throws Exception {
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPassword123!",
                "NewPassword456!"
        );
        mockMvc.perform(patch("/api/v1/users/me/password")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNoContent());
    }

    @Test
    void test_courses_with_mustChangePassword() throws Exception {
        mockMvc.perform(get("/api/v1/courses")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void test_admin_endpoint_with_mustChangePassword() throws Exception {
        mockMvc.perform(get("/api/v1/admin/staff/stats")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void test_onboarding_invitations_with_mustChangePassword() throws Exception {
        mockMvc.perform(post("/api/v1/onboarding/invitations")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }
}
