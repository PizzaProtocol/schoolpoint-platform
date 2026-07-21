package ru.ildar.schoolpoint.auth.event.listener;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;
import ru.ildar.schoolpoint.common.mail.MailProperties;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailChangeRequestedEventListenerTest {

    @Mock
    private EmailService emailService;

    @Mock
    private EmailTemplateService emailTemplateService;

    @Mock
    private MailProperties mailProperties;

    private EmailChangeRequestedEventListener listener;

    private static final Long USER_ID = 1L;
    private static final String CURRENT_EMAIL = "old@example.com";
    private static final String NEW_EMAIL = "new@example.com";
    private static final String TOKEN = "test-verification-token";
    private static final String FRONTEND_URL = "https://app.schoolpoint.local";
    private static final String CONFIRMATION_URL = FRONTEND_URL + "/email-confirmation?token=" + TOKEN;

    @BeforeEach
    void setUp() {
        listener = new EmailChangeRequestedEventListener(emailService, emailTemplateService, mailProperties);
        lenient().when(mailProperties.frontendUrl()).thenReturn(FRONTEND_URL);
        lenient().when(emailTemplateService.buildEmailChangeConfirmationTemplate(any(), any()))
                .thenReturn("<html>confirmation</html>");
        lenient().when(emailTemplateService.buildEmailChangeNotificationOldTemplate(any(), any(), any()))
                .thenReturn("<html>notification</html>");
    }

    @Test
    void sendsConfirmationAndNotification() {
        EmailChangeRequestedPayload payload = payload(USER_ID, CURRENT_EMAIL, NEW_EMAIL, TOKEN);

        listener.handleEmailChangeRequestedEvent(payload);

        verify(emailTemplateService).buildEmailChangeConfirmationTemplate(eq(NEW_EMAIL), eq(CONFIRMATION_URL));
        verify(emailTemplateService).buildEmailChangeNotificationOldTemplate(eq(CURRENT_EMAIL), eq(NEW_EMAIL), any());

        verify(emailService).send(eq(NEW_EMAIL), eq("Подтверждение смены Email"), eq("<html>confirmation</html>"));
        verify(emailService).send(eq(CURRENT_EMAIL), eq("Уведомление о смене Email"), eq("<html>notification</html>"));

        verifyNoMoreInteractions(emailService);
    }

    @Test
    void sendsOnlyConfirmationWhenCurrentEmailIsNull() {
        EmailChangeRequestedPayload payload = payload(USER_ID, null, NEW_EMAIL, TOKEN);

        listener.handleEmailChangeRequestedEvent(payload);

        verify(emailService).send(eq(NEW_EMAIL), any(), any());
        verify(emailService, never()).send(contains("@"), eq("Уведомление о смене Email"), any());
    }

    @Test
    void sendsOnlyConfirmationWhenCurrentEmailIsBlank() {
        EmailChangeRequestedPayload payload = payload(USER_ID, "   ", NEW_EMAIL, TOKEN);

        listener.handleEmailChangeRequestedEvent(payload);

        verify(emailService).send(eq(NEW_EMAIL), any(), any());
        verify(emailService, never()).send(contains("@"), eq("Уведомление о смене Email"), any());
    }

    @Test
    void confirmationUrlContainsTokenAndFrontendUrl() {
        EmailChangeRequestedPayload payload = payload(USER_ID, CURRENT_EMAIL, NEW_EMAIL, TOKEN);

        listener.handleEmailChangeRequestedEvent(payload);

        verify(emailTemplateService).buildEmailChangeConfirmationTemplate(
                eq(NEW_EMAIL), eq(CONFIRMATION_URL));
    }

    @Test
    void notificationTemplateReceivesCorrectArguments() {
        EmailChangeRequestedPayload payload = payload(USER_ID, CURRENT_EMAIL, NEW_EMAIL, TOKEN);

        listener.handleEmailChangeRequestedEvent(payload);

        verify(emailTemplateService).buildEmailChangeNotificationOldTemplate(
                eq(CURRENT_EMAIL), eq(NEW_EMAIL), any());
    }

    @Test
    void frontendUrlFromMailProperties() {
        EmailChangeRequestedPayload payload = payload(USER_ID, CURRENT_EMAIL, NEW_EMAIL, TOKEN);

        listener.handleEmailChangeRequestedEvent(payload);

        verify(mailProperties).frontendUrl();
    }

    private static EmailChangeRequestedPayload payload(Long userId, String currentEmail,
                                                       String newEmail, String token) {
        return new EmailChangeRequestedPayload(
                UUID.randomUUID(),
                Instant.now(Clock.fixed(Instant.parse("2025-01-01T00:00:00Z"), ZoneId.of("UTC"))),
                userId, currentEmail, newEmail, token);
    }
}
