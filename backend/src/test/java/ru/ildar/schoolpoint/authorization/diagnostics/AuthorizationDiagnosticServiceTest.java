package ru.ildar.schoolpoint.authorization.diagnostics;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import ch.qos.logback.classic.LoggerContext;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerExecutionChain;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RolePermissionRepository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthorizationDiagnosticServiceTest {

    @Mock
    private RequestMappingHandlerMapping handlerMapping;
    @Mock
    private RolePermissionRepository rolePermissionRepository;
    @Mock
    private PermissionRepository permissionRepository;

    private AuthorizationDiagnosticService service;
    private AuthorizationDiagnosticProperties properties;
    private ListAppender<ILoggingEvent> logAppender;
    private Logger logbackLogger;

    @BeforeEach
    void setUp() {
        properties = new AuthorizationDiagnosticProperties();
        properties.setEnabled(true);
        service = new AuthorizationDiagnosticService(properties, handlerMapping, rolePermissionRepository, permissionRepository);

        LoggerContext loggerContext = (LoggerContext) LoggerFactory.getILoggerFactory();
        logbackLogger = loggerContext.getLogger(AuthorizationDiagnosticService.class);
        logAppender = new ListAppender<>();
        logAppender.start();
        logbackLogger.addAppender(logAppender);
        logbackLogger.setLevel(Level.WARN);
    }

    @AfterEach
    void tearDown() {
        logbackLogger.detachAppender(logAppender);
        SecurityContextHolder.clearContext();
    }

    private HttpServletRequest mockRequest(String method, String uri) {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getMethod()).thenReturn(method);
        when(request.getRequestURI()).thenReturn(uri);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        return request;
    }

    private void setupHandlerWithPermission(String permissionCode) throws Exception {
        HandlerMethod hm = mock(HandlerMethod.class);
        HandlerExecutionChain chain = mock(HandlerExecutionChain.class);
        when(handlerMapping.getHandler(any())).thenReturn(chain);
        when(chain.getHandler()).thenReturn(hm);

        var preAuthorize = new org.springframework.security.access.prepost.PreAuthorize() {
            @Override public Class<? extends java.lang.annotation.Annotation> annotationType() { return org.springframework.security.access.prepost.PreAuthorize.class; }
            @Override public String value() { return "hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode)." + permissionCode + ")"; }
        };
        when(hm.getMethodAnnotation(org.springframework.security.access.prepost.PreAuthorize.class)).thenReturn(preAuthorize);
    }

    private void setupUserInContext(Long userId, String username, String... roles) {
        CurrentUser cu = new CurrentUser(userId, username, false, username, List.of(roles));
        var authorities = java.util.Arrays.stream(roles)
                .map(SimpleGrantedAuthority::new)
                .toList();
        Authentication auth = new UsernamePasswordAuthenticationToken(cu, null, authorities);
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    private String getLogOutput() {
        return logAppender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .findFirst()
                .orElse("");
    }

    @Test
    void logDiagnostics_missingRole_showsMissingRole() throws Exception {
        setupUserInContext(42L, "teacher", "TEACHER");
        setupHandlerWithPermission("EXERCISE_VIEW");
        when(permissionRepository.findByCode("EXERCISE_VIEW")).thenReturn(Optional.of(new PermissionEntity()));
        when(rolePermissionRepository.findRoleCodesByPermissionCode("EXERCISE_VIEW")).thenReturn(List.of(RoleCode.CONTENT_MANAGER));

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("AUTHORIZATION DENIED"));
        assertTrue(output.contains("User ID       : 42"));
        assertTrue(output.contains("Username      : teacher"));
        assertTrue(output.contains("Method        : GET"));
        assertTrue(output.contains("Endpoint      : /api/v1/exercises"));
        assertTrue(output.contains("Required Perm : EXERCISE_VIEW"));
        assertTrue(output.contains("TEACHER"));
        assertTrue(output.contains("CONTENT_MANAGER"));
        assertTrue(output.contains("Missing roles"));
    }

    @Test
    void logDiagnostics_rbacConfigMismatch_userHasRoleButPermissionMissing() throws Exception {
        setupUserInContext(42L, "cm", "CONTENT_MANAGER");
        setupHandlerWithPermission("EXERCISE_VIEW");
        when(permissionRepository.findByCode("EXERCISE_VIEW")).thenReturn(Optional.of(new PermissionEntity()));
        when(rolePermissionRepository.findRoleCodesByPermissionCode("EXERCISE_VIEW")).thenReturn(List.of(RoleCode.CONTENT_MANAGER));

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("MISMATCH"));
        assertTrue(output.contains("User has all granting roles but access still denied"));
    }

    @Test
    void logDiagnostics_permissionNotAssignedToAnyRole() throws Exception {
        setupUserInContext(42L, "teacher", "TEACHER");
        setupHandlerWithPermission("EXERCISE_VIEW");
        when(permissionRepository.findByCode("EXERCISE_VIEW")).thenReturn(Optional.of(new PermissionEntity()));
        when(rolePermissionRepository.findRoleCodesByPermissionCode("EXERCISE_VIEW")).thenReturn(List.of());

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("NONE"));
        assertTrue(output.contains("NOT assigned to any role"));
    }

    @Test
    void logDiagnostics_permissionDoesNotExist() throws Exception {
        setupUserInContext(42L, "teacher", "TEACHER");
        setupHandlerWithPermission("NONEXISTENT_PERM");
        when(permissionRepository.findByCode("NONEXISTENT_PERM")).thenReturn(Optional.empty());

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("Permission exists    : NO"));
        assertTrue(output.contains("does not exist in the permissions table"));
    }

    @Test
    void logDiagnostics_multipleRolesGrantPermission_someMissing() throws Exception {
        setupUserInContext(42L, "teacher", "TEACHER");
        setupHandlerWithPermission("QUESTION_VIEW");
        when(permissionRepository.findByCode("QUESTION_VIEW")).thenReturn(Optional.of(new PermissionEntity()));
        when(rolePermissionRepository.findRoleCodesByPermissionCode("QUESTION_VIEW"))
                .thenReturn(List.of(RoleCode.CONTENT_MANAGER, RoleCode.TEACHER, RoleCode.SYSTEM_ADMIN));

        HttpServletRequest request = mockRequest("GET", "/api/v1/questions");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("CONTENT_MANAGER"));
        assertTrue(output.contains("TEACHER"));
        assertTrue(output.contains("SYSTEM_ADMIN"));
        assertTrue(output.contains("Missing roles"));
    }

    @Test
    void logDiagnostics_anonymousUser_showsAnonymous() throws Exception {
        SecurityContextHolder.clearContext();
        setupHandlerWithPermission("EXERCISE_VIEW");
        when(permissionRepository.findByCode("EXERCISE_VIEW")).thenReturn(Optional.of(new PermissionEntity()));
        when(rolePermissionRepository.findRoleCodesByPermissionCode("EXERCISE_VIEW")).thenReturn(List.of(RoleCode.CONTENT_MANAGER));

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("anonymous"));
    }

    @Test
    void logDiagnostics_disabled_usesSimpleFormat() throws Exception {
        properties.setEnabled(false);
        setupHandlerWithPermission("EXERCISE_VIEW");

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertFalse(output.contains("AUTHORIZATION DENIED"));
        assertTrue(output.contains("Access denied"));
    }

    @Test
    void logDiagnostics_noPreAuthorizeAnnotation_showsUnknown() throws Exception {
        setupUserInContext(42L, "teacher", "TEACHER");
        HandlerMethod hm = mock(HandlerMethod.class);
        HandlerExecutionChain chain = mock(HandlerExecutionChain.class);
        when(handlerMapping.getHandler(any())).thenReturn(chain);
        when(chain.getHandler()).thenReturn(hm);
        when(hm.getMethodAnnotation(org.springframework.security.access.prepost.PreAuthorize.class)).thenReturn(null);

        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");
        service.logDiagnostics(request);

        String output = getLogOutput();
        assertTrue(output.contains("(unknown)"));
        assertTrue(output.contains("could not extract"));
    }

    @Test
    void buildResponse_containsRequiredPermission() throws Exception {
        setupHandlerWithPermission("EXERCISE_VIEW");
        HttpServletRequest request = mockRequest("GET", "/api/v1/exercises");

        AuthorizationDiagnosticResponse response = service.buildResponse(request);

        assertEquals("ACCESS_DENIED", response.code());
        assertEquals("EXERCISE_VIEW", response.requiredPermission());
        assertEquals("GET", response.requestMethod());
        assertEquals("/api/v1/exercises", response.requestPath());
        assertNotNull(response.requestId());
        assertNotNull(response.timestamp());
    }

    @Test
    void buildResponse_productionMode_returnsMinimalResponse() {
        properties.setEnabled(false);
        AuthorizationDiagnosticResponse response = service.buildResponse(mock(HttpServletRequest.class));

        assertEquals("ACCESS_DENIED", response.code());
        assertNull(response.requiredPermission());
        assertNull(response.requestMethod());
    }
}
