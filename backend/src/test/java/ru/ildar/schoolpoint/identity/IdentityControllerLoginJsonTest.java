package ru.ildar.schoolpoint.identity;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.identity.application.controller.IdentityController;
import ru.ildar.schoolpoint.identity.application.dto.command.LoginCommand;
import ru.ildar.schoolpoint.identity.application.dto.response.IdentityResponse;
import ru.ildar.schoolpoint.identity.application.dto.response.LoginResponse;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration test verifying that the Login HTTP endpoint returns mustChangePassword
 * in the JSON response under user.mustChangePassword.
 *
 * <p>Tests the controller layer with a mocked IdentityService to prove that
 * the HTTP response serialization does not drop or alter mustChangePassword.
 */
@WebMvcTest(IdentityController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import(IdentityControllerLoginJsonTest.TestConfig.class)
class IdentityControllerLoginJsonTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private IdentityService identityService;

    @Test
    void loginResponse_containsMustChangePasswordInUserField() throws Exception {
        IdentityResponse userIdentity = new IdentityResponse(
                1L,
                "admin",
                "System Administrator",
                "admin@schoolpoint.local",
                UserStatus.ACTIVE,
                null,
                null,
                false,
                true,
                Instant.parse("2026-07-14T10:00:00Z"),
                "SYSTEM_ADMIN",
                List.of("SYSTEM_ADMIN"),
                List.of("SYSTEM_ADMIN_VIEW"),
                List.of("system"),
                null
        );

        LoginResponse loginResponse = new LoginResponse(
                "jwt-token-value",
                "Bearer",
                3600000L,
                userIdentity
        );

        when(identityService.login(any(LoginCommand.class), anyString()))
                .thenReturn(loginResponse);

        String requestBody = objectMapper.writeValueAsString(
                new LoginCommand("admin", "Qwerty123123!")
        );

        String jsonResponse = mockMvc.perform(post("/api/v1/identity/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("jwt-token-value"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(3600000))
                .andExpect(jsonPath("$.user.id").value(1))
                .andExpect(jsonPath("$.user.username").value("admin"))
                .andExpect(jsonPath("$.user.mustChangePassword").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        System.out.println("=== IDENTITY CONTROLLER LOGIN RESPONSE ===");
        System.out.println(jsonResponse);
        System.out.println("=== END ===");
    }

    @Test
    void loginResponse_mustChangePasswordFalse_whenServiceReturnsFalse() throws Exception {
        IdentityResponse userIdentity = new IdentityResponse(
                2L,
                "user",
                "Regular User",
                "user@schoolpoint.local",
                UserStatus.ACTIVE,
                null,
                null,
                true,
                false,
                Instant.parse("2026-07-14T10:00:00Z"),
                "STUDENT",
                List.of("STUDENT"),
                List.of("STUDENT_VIEW"),
                List.of("student"),
                null
        );

        LoginResponse loginResponse = new LoginResponse(
                "jwt-token-2",
                "Bearer",
                3600000L,
                userIdentity
        );

        when(identityService.login(any(LoginCommand.class), anyString()))
                .thenReturn(loginResponse);

        String requestBody = objectMapper.writeValueAsString(
                new LoginCommand("user", "Password123!")
        );

        String jsonResponse = mockMvc.perform(post("/api/v1/identity/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.mustChangePassword").value(false))
                .andReturn()
                .getResponse()
                .getContentAsString();

        System.out.println("=== IDENTITY CONTROLLER LOGIN RESPONSE (mustChangePassword=false) ===");
        System.out.println(jsonResponse);
        System.out.println("=== END ===");
    }

    /**
     * Config to ensure ObjectMapper can serialize Java 8 date/time types.
     */
    @org.springframework.boot.test.context.TestConfiguration
    static class TestConfig {
    }
}
