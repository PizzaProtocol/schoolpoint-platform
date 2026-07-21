package ru.ildar.schoolpoint.audit.service;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import ru.ildar.schoolpoint.audit.model.AuditContext;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.model.ErrorAuditDetails;
import ru.ildar.schoolpoint.audit.resolver.AuditContextResolver;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.config.JwtService;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static ru.ildar.schoolpoint.auth.filter.JwtRequestAttributes.AUTH_HEADER;
import static ru.ildar.schoolpoint.auth.filter.JwtRequestAttributes.RAW_TOKEN;

class AuditFailureHandlerTest {

    private AuditContextResolver contextResolver;
    private AuditAttemptContext attemptContext;
    private AuditFailurePersistence persistence;
    private AuditDetailsFactory detailsFactory;
    private JwtService jwtService;
    private AuditFailureHandler handler;
    private MockHttpServletRequest request;

    @BeforeEach
    void setUp() {
        contextResolver = mock(AuditContextResolver.class);
        attemptContext = mock(AuditAttemptContext.class);
        persistence = mock(AuditFailurePersistence.class);
        detailsFactory = mock(AuditDetailsFactory.class);
        jwtService = mock(JwtService.class);

        when(attemptContext.isDispatched()).thenReturn(false);
        when(detailsFactory.createErrorDetails(any(), any()))
            .thenReturn(ErrorAuditDetails.of(new RuntimeException("test"),
                "POST", "/api/v1/test", "Test error", false));

        SecurityContextHolder.clearContext();

        handler = new AuditFailureHandler(contextResolver, attemptContext,
            persistence, detailsFactory, jwtService);

        request = new MockHttpServletRequest();
        request.setMethod("POST");
        request.setRequestURI("/api/v1/test");
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void user_whenCurrentUserInSecurityContext() {
        CurrentUser cu = new CurrentUser(42L, "jdoe", false, "John Doe", List.of("TEACHER"));
        Authentication auth = new UsernamePasswordAuthenticationToken(
            cu, null, List.of(new SimpleGrantedAuthority("SUBJECT_TYPE_MANAGE")));
        SecurityContextHolder.getContext().setAuthentication(auth);

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(argThat(cmd ->
            cmd.actorId() == 42L
        ), assertContext(ctx -> {
            assertEquals(42L, ctx.actorId());
            assertEquals("jdoe", ctx.actorUsername());
            assertEquals("John Doe", ctx.actorDisplayName());
            assertEquals(ActorType.USER, ctx.actorType());
        }));
    }

    @Test
    void systemAdmin_whenHasSystemAdminRole() {
        CurrentUser cu = new CurrentUser(7L, "admin", false, "Platform Admin", List.of("SYSTEM_ADMIN"));
        Authentication auth = new UsernamePasswordAuthenticationToken(
            cu, null, List.of(new SimpleGrantedAuthority("ROLE_SYSTEM_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(auth);

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(any(), assertContext(ctx -> {
            assertEquals(7L, ctx.actorId());
            assertEquals(ActorType.SYSTEM_ADMIN, ctx.actorType());
        }));
    }

    @Test
    void anonymous_whenNoJwtInRequest() {
        SecurityContextHolder.getContext().setAuthentication(
            new AnonymousAuthenticationToken("key", "anonymousUser",
                List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS"))));

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(any(), assertContext(ctx -> {
            assertNull(ctx.actorId());
            assertEquals(ActorType.ANONYMOUS, ctx.actorType());
        }));
    }

    @Test
    void unauthorized_whenJwtPresentButMalformed() {
        request.setAttribute(RAW_TOKEN, "malformed.jwt.token");
        request.setAttribute(AUTH_HEADER, "Bearer malformed.jwt.token");
        when(jwtService.extractSubjectIgnoringExpiration("malformed.jwt.token")).thenReturn(null);

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(any(), assertContext(ctx -> {
            assertNull(ctx.actorId());
            assertEquals(ActorType.UNAUTHORIZED, ctx.actorType());
        }));
    }

    @Test
    void user_whenJwtExpiredButSubjectExtractable() {
        request.setAttribute(RAW_TOKEN, "expired.jwt.token");
        when(jwtService.extractSubjectIgnoringExpiration("expired.jwt.token")).thenReturn(99L);

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(argThat(cmd ->
            cmd.actorId() == 99L
        ), assertContext(ctx -> {
            assertEquals(99L, ctx.actorId());
            assertEquals(ActorType.USER, ctx.actorType());
        }));
    }

    @Test
    void unauthorized_whenHttpRequestWithoutAnyAuth() {
        SecurityContextHolder.clearContext();

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(any(), assertContext(ctx -> {
            assertNull(ctx.actorId());
            assertEquals(ActorType.UNAUTHORIZED, ctx.actorType());
        }));
    }

    @Test
    void unauthorized_whenBearerHeaderWithoutRawToken() {
        request.setAttribute(AUTH_HEADER, "Bearer some-token");

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence).persist(any(), assertContext(ctx -> {
            assertNull(ctx.actorId());
            assertEquals(ActorType.UNAUTHORIZED, ctx.actorType());
        }));
    }

    @Test
    void skipDuplicate_whenAlreadyDispatched() {
        when(attemptContext.isDispatched()).thenReturn(true);

        handler.handleFailure(new RuntimeException("test"), request, AuditEventType.AUTHENTICATION_REQUIRED);

        verify(persistence, never()).persist(any(), any());
    }

    private static AuditContext assertContext(java.util.function.Consumer<AuditContext> assertions) {
        return argThat(ctx -> {
            assertions.accept(ctx);
            return true;
        });
    }
}
