package ru.ildar.schoolpoint.auth.event.listener;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeConfirmedPayload;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailChangeConfirmedEventListenerTest {

    @Mock
    private EmailService emailService;

    @Mock
    private EmailTemplateService emailTemplateService;

    private EmailChangeConfirmedEventListener listener;

    private static final Long USER_ID = 1L;
    private static final String OLD_EMAIL = "old@example.com";
    private static final String NEW_EMAIL = "new@example.com";

    @BeforeEach
    void setUp() {
        listener = new EmailChangeConfirmedEventListener(emailService, emailTemplateService);
        lenient().when(emailTemplateService.buildEmailChangeSuccessOldTemplate(any(), any(), any()))
                .thenReturn("<html>success-old</html>");
        lenient().when(emailTemplateService.buildEmailChangeSuccessNewTemplate(any(), any(), any()))
                .thenReturn("<html>success-new</html>");
    }

    @Test
    void sendsToBothOldAndNew() {
        EmailChangeConfirmedPayload payload = payload(USER_ID, OLD_EMAIL, NEW_EMAIL);

        listener.handleEmailChangeConfirmedEvent(payload);

        verify(emailTemplateService).buildEmailChangeSuccessOldTemplate(eq(OLD_EMAIL), eq(NEW_EMAIL), any());
        verify(emailTemplateService).buildEmailChangeSuccessNewTemplate(eq(OLD_EMAIL), eq(NEW_EMAIL), any());

        verify(emailService).send(
                eq(OLD_EMAIL), eq("Email учетной записи изменен"), eq("<html>success-old</html>"));
        verify(emailService).send(
                eq(NEW_EMAIL), eq("Смена Email успешно завершена"), eq("<html>success-new</html>"));

        verifyNoMoreInteractions(emailService);
    }

    @Test
    void sendsOnlyToNewWhenOldEmailIsNull() {
        EmailChangeConfirmedPayload payload = payload(USER_ID, null, NEW_EMAIL);

        listener.handleEmailChangeConfirmedEvent(payload);

        verify(emailService).send(eq(NEW_EMAIL), any(), any());
        verify(emailService, never()).send(
                any(), eq("Email учетной записи изменен"), any());
    }

    @Test
    void sendsOnlyToNewWhenOldEmailIsBlank() {
        EmailChangeConfirmedPayload payload = payload(USER_ID, "   ", NEW_EMAIL);

        listener.handleEmailChangeConfirmedEvent(payload);

        verify(emailService).send(eq(NEW_EMAIL), any(), any());
        verify(emailService, never()).send(
                any(), eq("Email учетной записи изменен"), any());
    }

    @Test
    void successOldTemplateReceivesCorrectArguments() {
        EmailChangeConfirmedPayload payload = payload(USER_ID, OLD_EMAIL, NEW_EMAIL);

        listener.handleEmailChangeConfirmedEvent(payload);

        verify(emailTemplateService).buildEmailChangeSuccessOldTemplate(
                eq(OLD_EMAIL), eq(NEW_EMAIL), any());
    }

    @Test
    void successNewTemplateReceivesCorrectArguments() {
        EmailChangeConfirmedPayload payload = payload(USER_ID, OLD_EMAIL, NEW_EMAIL);

        listener.handleEmailChangeConfirmedEvent(payload);

        verify(emailTemplateService).buildEmailChangeSuccessNewTemplate(
                eq(OLD_EMAIL), eq(NEW_EMAIL), any());
    }

    private static EmailChangeConfirmedPayload payload(Long userId, String oldEmail, String newEmail) {
        return new EmailChangeConfirmedPayload(
                UUID.randomUUID(),
                Instant.now(Clock.fixed(Instant.parse("2025-01-01T00:00:00Z"), ZoneId.of("UTC"))),
                userId, oldEmail, newEmail);
    }
}
