package ru.ildar.schoolpoint.auth.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MustChangeAuthorizationManagerTest {

    @Mock
    private SecurityOperationRegistry registry;

    private MustChangeAuthorizationManager authorizationManager;

    @BeforeEach
    void setUp() {
        authorizationManager = new MustChangeAuthorizationManager(registry);
    }

    @Test
    void whenMustChangePasswordTrue_andBusinessOperation_thenDeny() {
        CurrentUser currentUser = new CurrentUser(1L, "test", true);
        Authentication authentication = mock(Authentication.class);
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getPrincipal()).thenReturn(currentUser);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/organizations");
        RequestAuthorizationContext context = new RequestAuthorizationContext(request);

        when(registry.resolve(request)).thenReturn(SecurityCapability.BUSINESS_OPERATION);

        Supplier<Authentication> authSupplier = () -> authentication;
        AuthorizationDecision decision = authorizationManager.check(authSupplier, context);

        assertFalse(decision.isGranted());
    }

    @Test
    void whenMustChangePasswordTrue_andPasswordChange_thenAllow() {
        CurrentUser currentUser = new CurrentUser(1L, "test", true);
        Authentication authentication = mock(Authentication.class);
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getPrincipal()).thenReturn(currentUser);

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/auth/password/change");
        RequestAuthorizationContext context = new RequestAuthorizationContext(request);

        when(registry.resolve(request)).thenReturn(SecurityCapability.PASSWORD_CHANGE);

        Supplier<Authentication> authSupplier = () -> authentication;
        AuthorizationDecision decision = authorizationManager.check(authSupplier, context);

        assertTrue(decision.isGranted());
    }

    @Test
    void whenMustChangePasswordFalse_thenAllowAll() {
        CurrentUser currentUser = new CurrentUser(1L, "test", false);
        Authentication authentication = mock(Authentication.class);
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getPrincipal()).thenReturn(currentUser);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/organizations");
        RequestAuthorizationContext context = new RequestAuthorizationContext(request);

        Supplier<Authentication> authSupplier = () -> authentication;
        AuthorizationDecision decision = authorizationManager.check(authSupplier, context);

        assertTrue(decision.isGranted());
    }

    @Test
    void whenMustChangePasswordTrue_andSelfView_thenAllow() {
        CurrentUser currentUser = new CurrentUser(1L, "test", true);
        Authentication authentication = mock(Authentication.class);
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getPrincipal()).thenReturn(currentUser);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/users/me");
        RequestAuthorizationContext context = new RequestAuthorizationContext(request);

        when(registry.resolve(request)).thenReturn(SecurityCapability.SELF_VIEW);

        Supplier<Authentication> authSupplier = () -> authentication;
        AuthorizationDecision decision = authorizationManager.check(authSupplier, context);

        assertTrue(decision.isGranted());
    }

    @Test
    void whenMustChangePasswordTrue_andLogout_thenAllow() {
        CurrentUser currentUser = new CurrentUser(1L, "test", true);
        Authentication authentication = mock(Authentication.class);
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getPrincipal()).thenReturn(currentUser);

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/auth/logout");
        RequestAuthorizationContext context = new RequestAuthorizationContext(request);

        when(registry.resolve(request)).thenReturn(SecurityCapability.LOGOUT);

        Supplier<Authentication> authSupplier = () -> authentication;
        AuthorizationDecision decision = authorizationManager.check(authSupplier, context);

        assertTrue(decision.isGranted());
    }
}
