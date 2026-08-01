package ru.ildar.schoolpoint.user.provisioning;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.ErrorMapper;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.time.Instant;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Controller-layer tests for UserProvisioningController.
 *
 * <p>Tests request validation, error mapping, and service integration.
 * Security-layer tests (@PreAuthorize) are in
 * {@link UserProvisioningControllerSecurityTest} which requires a full
 * application context to evaluate method security annotations.
 */
@ExtendWith(MockitoExtension.class)
class UserProvisioningControllerTest {

    private MockMvc mockMvc;

    @Mock
    private UserProvisioningService userProvisioningService;

    @InjectMocks
    private UserProvisioningController controller;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private AuditFailureHandler auditFailureHandler;
    @Mock
    private ErrorMapper errorMapper;

    private static org.springframework.validation.Validator validator() {
        LocalValidatorFactoryBean factory = new LocalValidatorFactoryBean();
        factory.afterPropertiesSet();
        return factory;
    }

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
            .setValidator(validator())
            .setControllerAdvice(new GlobalExceptionHandler(new ErrorCodeHttpStatusResolver(),
                    Mockito.mock(AuthorizationDiagnosticService.class),
                    Mockito.mock(AuditFailureHandler.class)))
            .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                @Override
                public boolean supportsParameter(MethodParameter parameter) {
                    return parameter.getParameterType().equals(CurrentUser.class);
                }

                @Override
                public Object resolveArgument(MethodParameter parameter,
                                              ModelAndViewContainer mavContainer,
                                              NativeWebRequest webRequest,
                                              WebDataBinderFactory binderFactory) {
                    return new CurrentUser(1L, "admin", false);
                }
            })
            .build();
    }

    @Test
    void returns201OnSuccessfulCreation() throws Exception {
        var request = new CreateUserByAdminRequest(
            "author1", "author@test.com", "Str0ng!Pass", "Author One", RoleCode.ADMINISTRATOR);
        var response = new UserDetailsResponse(
            1L, "author@test.com", "Author One", "author1",
            RoleCode.ADMINISTRATOR, UserStatus.ACTIVE,
            false, null, false, Instant.now(), Instant.now(), null,
            null, null);

        when(userProvisioningService.createUser(any(), anyLong(), anyString()))
            .thenReturn(response);

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.id").value(1L))
            .andExpect(jsonPath("$.role").value("ADMINISTRATOR"))
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andExpect(jsonPath("$.displayName").value("Author One"))
            .andExpect(jsonPath("$.username").value("author1"))
            .andExpect(jsonPath("$.email").value("author@test.com"));
    }

    @Test
    void returns400WhenRoleCodeIsNull() throws Exception {
        String body = """
            {
                "username": "author1",
                "email": "author@test.com",
                "password": "Str0ng!Pass",
                "displayName": "Author One",
                "roleCode": null
            }
            """;

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void returns400WhenPasswordIsTooShort() throws Exception {
        String body = """
            {
                "username": "author1",
                "email": "author@test.com",
                "password": "12",
                "displayName": "Author One",
                "roleCode": "ADMINISTRATOR"
            }
            """;

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void returns400WhenUsernameIsBlank() throws Exception {
        String body = """
            {
                "username": "",
                "email": "author@test.com",
                "password": "Str0ng!Pass",
                "displayName": "Author One",
                "roleCode": "ADMINISTRATOR"
            }
            """;

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isBadRequest());
    }

    @Test
    void returns409OnDuplicateUsername() throws Exception {
        var request = new CreateUserByAdminRequest(
            "existing", "author@test.com", "Str0ng!Pass", "Author One", RoleCode.ADMINISTRATOR);

        when(userProvisioningService.createUser(any(), anyLong(), anyString()))
            .thenThrow(new DuplicateException("Username already exists: existing"));

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isConflict());
    }

    @Test
    void returns409OnDuplicateEmail() throws Exception {
        var request = new CreateUserByAdminRequest(
            "author1", "existing@test.com", "Str0ng!Pass", "Author One", RoleCode.ADMINISTRATOR);

        when(userProvisioningService.createUser(any(), anyLong(), anyString()))
            .thenThrow(new DuplicateException("Email is already in use"));

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isConflict());
    }

    @Test
    void returns400WhenCreatingSystemAdmin() throws Exception {
        var request = new CreateUserByAdminRequest(
            "sysadmin", "sysadmin@test.com", "Str0ng!Pass", "Sys Admin", RoleCode.SYSTEM_ADMIN);

        when(userProvisioningService.createUser(any(), anyLong(), anyString()))
            .thenThrow(new BusinessException("Role SYSTEM_ADMIN cannot be created through administrative provisioning"));

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isBadRequest());
    }

    @Test
    void returns400WhenCreatingAdministrator() throws Exception {
        var request = new CreateUserByAdminRequest(
            "admin1", "admin@test.com", "Str0ng!Pass", "Admin User", RoleCode.ADMINISTRATOR);

        when(userProvisioningService.createUser(any(), anyLong(), anyString()))
            .thenThrow(new BusinessException("Role ADMINISTRATOR cannot be created through administrative provisioning"));

        mockMvc.perform(post("/api/v1/admin/users")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isBadRequest());
    }
}
