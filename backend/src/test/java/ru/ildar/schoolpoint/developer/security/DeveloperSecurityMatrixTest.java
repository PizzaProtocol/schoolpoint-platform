package ru.ildar.schoolpoint.developer.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.developer.config.DeveloperProperties;
import ru.ildar.schoolpoint.developer.service.InMemoryDeveloperSessionService;

import java.time.Duration;
import java.util.List;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Security matrix for Developer API access.
 *
 * <pre>
 *  JWT  | Role          | Developer Session | Expected
 *  ❌   | —             | —                 | 401 (not authenticated)
 *  ✅   | STUDENT       | —                 | 403
 *  ✅   | SYSTEM_ADMIN  | OFF               | 403
 *  ✅   | SYSTEM_ADMIN  | EXPIRED           | 403
 *  ✅   | SYSTEM_ADMIN  | ON (same user)    | 200
 *  ✅   | SYSTEM_ADMIN  | ON (other user)   | 403
 * </pre>
 */
@DisplayName("Developer Security Matrix")
class DeveloperSecurityMatrixTest {

    private static final DeveloperProperties PROPS = new DeveloperProperties(true, Duration.ofMinutes(15));

    private DeveloperAuthorizationManager manager;
    private InMemoryDeveloperSessionService sessionService;

    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final RequestAuthorizationContext context = new RequestAuthorizationContext(request);

    private static final CurrentUser SYSTEM_ADMIN = new CurrentUser(1L, "root", false, "Root Admin", List.of("SYSTEM_ADMIN"));
    private static final CurrentUser STUDENT = new CurrentUser(3L, "student", false, "Student", List.of("STUDENT"));

    @BeforeEach
    void setUp() {
        sessionService = new InMemoryDeveloperSessionService(PROPS);
        manager = new DeveloperAuthorizationManager(sessionService);
    }

    private static Supplier<org.springframework.security.core.Authentication> auth(CurrentUser user) {
        var auth = new UsernamePasswordAuthenticationToken(user, null, List.of());
        return () -> auth;
    }

    @Test
    @DisplayName("NO JWT → Deny (401 via ExceptionTranslationFilter)")
    void noJwt() {
        var decision = manager.check(() -> null, context);
        assertThat(decision.isGranted()).isFalse();
    }

    @Test
    @DisplayName("STUDENT + no session → Deny (403)")
    void studentNoSession() {
        var decision = manager.check(auth(STUDENT), context);
        assertThat(decision.isGranted()).isFalse();
    }

    @Test
    @DisplayName("SYSTEM_ADMIN + session OFF → Deny (403)")
    void systemAdminSessionOff() {
        var decision = manager.check(auth(SYSTEM_ADMIN), context);
        assertThat(decision.isGranted()).isFalse();
    }

    @Test
    @DisplayName("SYSTEM_ADMIN + session EXPIRED → Deny (403)")
    void systemAdminSessionExpired() {
        var fastProps = new DeveloperProperties(true, Duration.ofMillis(1));
        sessionService = new InMemoryDeveloperSessionService(fastProps);
        manager = new DeveloperAuthorizationManager(sessionService);

        sessionService.enable("root");
        sleep(50);
        var decision = manager.check(auth(SYSTEM_ADMIN), context);
        assertThat(decision.isGranted()).isFalse();
    }

    @Test
    @DisplayName("SYSTEM_ADMIN + session ON (same user) → Allow (200)")
    void systemAdminSessionOnSameUser() {
        sessionService.enable("root");
        var decision = manager.check(auth(SYSTEM_ADMIN), context);
        assertThat(decision.isGranted()).isTrue();
    }

    @Test
    @DisplayName("SYSTEM_ADMIN + session ON (other user) → Deny (403)")
    void systemAdminSessionOnOtherUser() {
        sessionService.enable("other-admin");
        var decision = manager.check(auth(SYSTEM_ADMIN), context);
        assertThat(decision.isGranted()).isFalse();
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
