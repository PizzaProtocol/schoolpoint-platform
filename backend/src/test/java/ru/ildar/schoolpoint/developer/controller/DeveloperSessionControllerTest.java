package ru.ildar.schoolpoint.developer.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.dsl.AuditDsl;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.developer.config.DeveloperProperties;
import ru.ildar.schoolpoint.developer.dto.DeveloperSessionStatus;
import ru.ildar.schoolpoint.developer.model.DeveloperSession;
import ru.ildar.schoolpoint.developer.service.DeveloperSessionService;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("DeveloperSessionController")
class DeveloperSessionControllerTest {

    @Mock
    private DeveloperSessionService sessionService;

    @Mock
    private DeveloperProperties properties;

    @Mock
    private Audit audit;

    @Mock
    private AuditDsl auditDsl;

    private DeveloperSessionController controller;

    private static final CurrentUser SYSTEM_ADMIN = new CurrentUser(1L, "root", false, "Root Admin", List.of("SYSTEM_ADMIN"));

    @Captor
    private ArgumentCaptor<AuditEventType> eventTypeCaptor;

    @BeforeEach
    void setUp() {
        controller = new DeveloperSessionController(sessionService, properties, audit);
        lenient().when(audit.record()).thenReturn(auditDsl);
        lenient().when(auditDsl.by(any(CurrentUser.class))).thenReturn(auditDsl);
        lenient().when(auditDsl.custom(any(), any(), any(), any(), any())).thenReturn(auditDsl);
    }

    private static DeveloperSession activeSession() {
        return new DeveloperSession("root", Instant.now(), Instant.now().plusSeconds(900));
    }

    @Nested
    @DisplayName("GET /api/dev/session")
    class GetStatus {

        @Test
        @DisplayName("returns disabled status when session is inactive")
        void returnsDisabled() {
            when(sessionService.currentSession()).thenReturn(DeveloperSession.inactive());

            ResponseEntity<DeveloperSessionStatus> response = controller.status();

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(response.getBody()).isNotNull();
            assertThat(response.getBody().enabled()).isFalse();
        }

        @Test
        @DisplayName("returns enabled status when session is active")
        void returnsEnabled() {
            when(sessionService.currentSession()).thenReturn(activeSession());

            ResponseEntity<DeveloperSessionStatus> response = controller.status();

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(response.getBody()).isNotNull();
            assertThat(response.getBody().enabled()).isTrue();
            assertThat(response.getBody().activatedAt()).isNotNull();
            assertThat(response.getBody().expiresAt()).isNotNull();
            assertThat(response.getBody().remainingSeconds()).isPositive();
        }
    }

    @Nested
    @DisplayName("POST /api/dev/session/enable")
    class PostEnable {

        @Test
        @DisplayName("enables session and returns status")
        void enablesSession() {
            when(properties.enabled()).thenReturn(true);
            when(sessionService.isActive()).thenReturn(false);
            when(properties.sessionTimeout()).thenReturn(Duration.ofMinutes(15));
            when(sessionService.currentSession()).thenReturn(activeSession());

            ResponseEntity<DeveloperSessionStatus> response = controller.enable(SYSTEM_ADMIN);

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(response.getBody()).isNotNull();
            assertThat(response.getBody().enabled()).isTrue();
            verify(sessionService).enable("root");
        }

        @Test
        @DisplayName("returns conflict when already active")
        void conflictsWhenAlreadyActive() {
            when(properties.enabled()).thenReturn(true);
            when(sessionService.isActive()).thenReturn(true);
            when(sessionService.currentSession()).thenReturn(activeSession());

            ResponseEntity<DeveloperSessionStatus> response = controller.enable(SYSTEM_ADMIN);

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            verify(sessionService, never()).enable(anyString());
        }

        @Test
        @DisplayName("returns conflict when dev mode disabled")
        void conflictsWhenDevDisabled() {
            when(properties.enabled()).thenReturn(false);

            ResponseEntity<DeveloperSessionStatus> response = controller.enable(SYSTEM_ADMIN);

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(response.getBody()).isNotNull();
            assertThat(response.getBody().enabled()).isFalse();
            verify(sessionService, never()).enable(anyString());
        }
    }

    @Nested
    @DisplayName("POST /api/dev/session/disable")
    class PostDisable {

        @Test
        @DisplayName("disables active session")
        void disablesActiveSession() {
            ResponseEntity<Void> response = controller.disable(SYSTEM_ADMIN);

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
            verify(sessionService).disable();
        }

        @Test
        @DisplayName("disables even when session is already inactive")
        void succeedsWhenAlreadyInactive() {
            ResponseEntity<Void> response = controller.disable(SYSTEM_ADMIN);

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
            verify(sessionService).disable();
        }
    }

    @Nested
    @DisplayName("audit logging")
    class AuditLogging {

        @Test
        @DisplayName("logs DEVELOPER_SESSION_ENABLED on enable")
        void logsEnabled() {
            when(properties.enabled()).thenReturn(true);
            when(sessionService.isActive()).thenReturn(false);
            when(properties.sessionTimeout()).thenReturn(Duration.ofMinutes(15));
            when(sessionService.currentSession()).thenReturn(activeSession());

            controller.enable(SYSTEM_ADMIN);

            verify(auditDsl).custom(eq(AuditEventType.DEVELOPER_SESSION_ENABLED), any(), any(), any(), any());
        }

        @Test
        @DisplayName("logs DEVELOPER_SESSION_ENABLE_FAILED on conflict")
        void logsFailed() {
            when(properties.enabled()).thenReturn(true);
            when(sessionService.isActive()).thenReturn(true);
            when(sessionService.currentSession()).thenReturn(activeSession());

            controller.enable(SYSTEM_ADMIN);

            verify(auditDsl).custom(eq(AuditEventType.DEVELOPER_SESSION_ENABLE_FAILED), any(), any(), any(), any());
        }

        @Test
        @DisplayName("logs DEVELOPER_SESSION_DISABLED on disable")
        void logsDisabled() {
            controller.disable(SYSTEM_ADMIN);

            verify(auditDsl).custom(eq(AuditEventType.DEVELOPER_SESSION_DISABLED), any(), any(), any(), any());
        }
    }
}
