package ru.ildar.schoolpoint.developer.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.developer.config.DeveloperProperties;
import ru.ildar.schoolpoint.developer.service.InMemoryDeveloperSessionService;

import java.time.Duration;
import java.util.List;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("DeveloperAuthorizationManager")
class DeveloperAuthorizationManagerTest {

    private static final DeveloperProperties PROPS = new DeveloperProperties(true, Duration.ofMinutes(15));

    private DeveloperAuthorizationManager manager;
    private InMemoryDeveloperSessionService sessionService;

    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final RequestAuthorizationContext context = new RequestAuthorizationContext(request);

    @BeforeEach
    void setUp() {
        sessionService = new InMemoryDeveloperSessionService(PROPS);
        manager = new DeveloperAuthorizationManager(sessionService);
    }

    private static Supplier<Authentication> auth(CurrentUser user, String... authorities) {
        var auth = new UsernamePasswordAuthenticationToken(
            user, null, List.of(authorities).stream().map(a -> (org.springframework.security.core.GrantedAuthority) () -> a).toList()
        );
        return () -> auth;
    }

    private static final CurrentUser SYSTEM_ADMIN = new CurrentUser(1L, "root", false, "Root Admin", List.of("SYSTEM_ADMIN"));
    private static final CurrentUser REGULAR_ADMIN = new CurrentUser(2L, "admin", false, "Admin", List.of("ADMINISTRATOR"));

    @Nested
    @DisplayName("authentication checks")
    class AuthenticationChecks {

        @Test
        @DisplayName("denies when not authenticated")
        void deniesWhenNotAuthenticated() {
            var decision = manager.check(() -> null, context);
            assertThat(decision.isGranted()).isFalse();
        }
    }

    @Nested
    @DisplayName("role checks")
    class RoleChecks {

        @Test
        @DisplayName("denies when not SYSTEM_ADMIN")
        void deniesWhenNotSystemAdmin() {
            var decision = manager.check(auth(REGULAR_ADMIN), context);
            assertThat(decision.isGranted()).isFalse();
        }

        @Test
        @DisplayName("allows SYSTEM_ADMIN with active session")
        void allowsSystemAdminWithActiveSession() {
            sessionService.enable("root");
            var decision = manager.check(auth(SYSTEM_ADMIN), context);
            assertThat(decision.isGranted()).isTrue();
        }
    }

    @Nested
    @DisplayName("session checks")
    class SessionChecks {

        @Test
        @DisplayName("denies when no active session")
        void deniesWhenNoSession() {
            var decision = manager.check(auth(SYSTEM_ADMIN), context);
            assertThat(decision.isGranted()).isFalse();
        }

        @Test
        @DisplayName("denies with expired session")
        void deniesWhenSessionExpired() {
            var fastProps = new DeveloperProperties(true, Duration.ofMillis(1));
            sessionService = new InMemoryDeveloperSessionService(fastProps);
            manager = new DeveloperAuthorizationManager(sessionService);

            sessionService.enable("root");
            sleep(50);
            var decision = manager.check(auth(SYSTEM_ADMIN), context);
            assertThat(decision.isGranted()).isFalse();
        }

        @Test
        @DisplayName("denies when principal names don't match")
        void deniesWhenPrincipalMismatch() {
            sessionService.enable("different-user");
            var decision = manager.check(auth(SYSTEM_ADMIN), context);
            assertThat(decision.isGranted()).isFalse();
        }
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
