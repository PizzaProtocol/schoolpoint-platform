package ru.ildar.schoolpoint.common.mail;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import jakarta.mail.AuthenticationFailedException;
import jakarta.mail.internet.MimeMessage;
import org.eclipse.angus.mail.smtp.SMTPSendFailedException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailParseException;
import org.springframework.mail.javamail.JavaMailSender;

import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SmtpEmailProviderTest {

    private static final String FROM_EMAIL = "urazbakhtiniv@yandex.ru";
    private static final String FROM_NAME = "SchoolPoint";
    private static final String SMTP_HOST = "smtp.yandex.ru";
    private static final String SMTP_PORT = "465";
    private static final String SMTP_USER = "urazbakhtiniv@yandex.ru";
    private static final String SMTP_PASS = "app-password-here";
    private static final String TO = "user@example.com";
    private static final String SUBJECT = "Test subject";
    private static final String BODY = "<html><body>Привет, мир!</body></html>";

    @Mock
    private JavaMailSender mailSender;

    private MailProperties mailProperties;
    private ConfigurableEnvironment environment;
    private MeterRegistry meterRegistry;
    private SmtpEmailProvider provider;
    private AtomicInteger sendCalls;

    @BeforeEach
    void setUp() {
        meterRegistry = new SimpleMeterRegistry();
        mailProperties = mockMailProperties();
        environment = buildEnvironment();
        sendCalls = new AtomicInteger(0);

        MimeMessage mimeMessage = new MimeMessage(jakarta.mail.Session.getInstance(
                new java.util.Properties()));
        lenient().when(mailSender.createMimeMessage()).thenAnswer(inv -> mimeMessage);
        lenient().doAnswer(inv -> {
            sendCalls.incrementAndGet();
            return null;
        }).when(mailSender).send((MimeMessage) any());

        provider = new SmtpEmailProvider(mailSender, mailProperties, environment, meterRegistry);
    }

    private MailProperties mockMailProperties() {
        MailProperties props = mock(MailProperties.class);
        lenient().when(props.fromEmail()).thenReturn(FROM_EMAIL);
        lenient().when(props.fromName()).thenReturn(FROM_NAME);
        lenient().when(props.provider()).thenReturn(MailProvider.SMTP);
        return props;
    }

    private ConfigurableEnvironment buildEnvironment() {
        Map<String, Object> map = new HashMap<>();
        map.put("spring.mail.host", SMTP_HOST);
        map.put("spring.mail.port", SMTP_PORT);
        map.put("spring.mail.username", SMTP_USER);
        map.put("spring.mail.password", SMTP_PASS);
        ConfigurableEnvironment env = new StandardEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource("test", map));
        return env;
    }

    // ----------------------------------------------------------------
    // Happy path
    // ----------------------------------------------------------------

    @Test
    void sendsHtmlEmailViaJavaMailSender() throws Exception {
        MimeMessage mime = new MimeMessage(jakarta.mail.Session.getInstance(new java.util.Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mime);

        provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY));

        verify(mailSender).send((MimeMessage) any());
        assertEquals(1, sendCalls.get());
        assertEquals(1, meterRegistry.counter("email.provider.smtp.success").count());
    }

    @Test
    void fromAddressIsFormattedAsDisplayNameAndEmail() {
        // The provider passes the formatted "from" to the helper. We verify
        // the formatting by capturing the MimeMessage and reading it back.
        MimeMessage mime = new MimeMessage(jakarta.mail.Session.getInstance(new java.util.Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mime);

        provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, "<p>hi</p>"));

        try {
            String[] from = mime.getHeader("From");
            assertNotNull(from);
            assertEquals(1, from.length);
            assertEquals(FROM_NAME + " <" + FROM_EMAIL + ">", from[0]);
        } catch (Exception e) {
            fail("Failed to read From header: " + e.getMessage());
        }
    }

    @Test
    void utf8SubjectAndCyrillicBodyPreserved() throws Exception {
        MimeMessage mime = new MimeMessage(jakarta.mail.Session.getInstance(new java.util.Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mime);

        String cyrillicSubject = "Подтверждение Email";
        String cyrillicBody = "<p>Здравствуйте, Иван Иванович! Это тестовое сообщение.</p>";
        provider.send(new EmailProvider.EmailMessage(TO, cyrillicSubject, cyrillicBody));

        assertEquals(cyrillicSubject, mime.getSubject());
        Object content = mime.getContent();
        assertTrue(content instanceof String);
        assertTrue(((String) content).contains("Здравствуйте"));
        assertTrue(((String) content).contains("Иван Иванович"));
    }

    // ----------------------------------------------------------------
    // Exception classification
    // ----------------------------------------------------------------

    @Test
    void mailAuthenticationExceptionIsPermanent() {
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "auth failed", new MailAuthenticationException("bad creds"));
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, thrown.getFailureType());
        assertEquals("smtp", thrown.getProvider());
    }

    @Test
    void mailParseExceptionIsPermanent() {
        doThrow(new MailParseException("bad address")).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, thrown.getFailureType());
    }

    @Test
    void smtp4xxIsTransient() {
        SMTPSendFailedException smtpEx = new SMTPSendFailedException(
                "421 Service not available", 421, "RCPT TO", new IOException(), null, null, null);
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "smtp 421", smtpEx);
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, thrown.getFailureType());
    }

    @Test
    void smtp550IsPermanent() {
        SMTPSendFailedException smtpEx = new SMTPSendFailedException(
                "550 Mailbox does not exist", 550, "RCPT TO", new IOException(), null, null, null);
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "smtp 550", smtpEx);
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, thrown.getFailureType());
    }

    @Test
    void smtp553IsPermanent() {
        SMTPSendFailedException smtpEx = new SMTPSendFailedException(
                "553 Mailbox name not allowed", 553, "MAIL FROM", new IOException(), null, null, null);
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "smtp 553", smtpEx);
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, thrown.getFailureType());
    }

    @Test
    void authenticationFailedInChainIsPermanent() {
        AuthenticationFailedException afe = new AuthenticationFailedException(
                "535 Authentication credentials invalid");
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "smtp", afe);
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, thrown.getFailureType());
    }

    @Test
    void socketTimeoutExceptionIsTransient() {
        SocketTimeoutException timeout = new SocketTimeoutException("Read timed out");
        doThrow(new RuntimeException("wrapped", timeout))
                .when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, thrown.getFailureType());
    }

    @Test
    void connectExceptionIsTransient() {
        ConnectException connect = new ConnectException("Connection refused: smtp.yandex.ru:465");
        doThrow(new RuntimeException("wrapper", connect))
                .when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, thrown.getFailureType());
    }

    @Test
    void plainIOExceptionIsTransient() {
        doThrow(new RuntimeException(new IOException("Network is unreachable")))
                .when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, thrown.getFailureType());
    }

    @Test
    void mailSendExceptionWithMixedCodesPicksPermanent() {
        SMTPSendFailedException perm = new SMTPSendFailedException(
                "550 mailbox", 550, "RCPT TO", new IOException(), null, null, null);
        Map<Object, Exception> failedMessages = new HashMap<>();
        failedMessages.put("user@example.com", perm);
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "mixed", null, failedMessages);
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, thrown.getFailureType());
    }

    @Test
    void mailSendExceptionWithOnly4xxIsTransient() {
        SMTPSendFailedException trans = new SMTPSendFailedException(
                "452 Insufficient storage", 452, "DATA", new IOException(), null, null, null);
        Map<Object, Exception> failedMessages = new HashMap<>();
        failedMessages.put("user@example.com", trans);
        org.springframework.mail.MailSendException mse = new org.springframework.mail.MailSendException(
                "transient only", null, failedMessages);
        doThrow(mse).when(mailSender).send((MimeMessage) any());

        MailSendException thrown = assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, thrown.getFailureType());
    }

    // ----------------------------------------------------------------
    // Counters, health, snapshot
    // ----------------------------------------------------------------

    @Test
    void successCounterIncrementsOnSuccess() {
        provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY));
        assertEquals(1.0, meterRegistry.counter("email.provider.smtp.success").count());
    }

    @Test
    void failureCounterAndPermanentCounterOnAuthFailure() {
        doThrow(new org.springframework.mail.MailSendException(
                "auth", new MailAuthenticationException("bad creds")))
                .when(mailSender).send((MimeMessage) any());
        assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(1.0, meterRegistry.counter("email.provider.smtp.failure").count());
        assertEquals(1.0, meterRegistry.counter("email.provider.smtp.permanent").count());
    }

    @Test
    void failureCounterAndTransientCounterOnTimeout() {
        doThrow(new RuntimeException(new SocketTimeoutException("Read timed out")))
                .when(mailSender).send((MimeMessage) any());
        assertThrows(MailSendException.class,
                () -> provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(1.0, meterRegistry.counter("email.provider.smtp.failure").count());
        assertEquals(1.0, meterRegistry.counter("email.provider.smtp.transient").count());
        assertEquals(1.0, meterRegistry.counter("email.provider.smtp.timeout").count());
    }

    @Test
    void healthIsUpWhenAllMailPropsPresent() {
        assertTrue(provider.health());
    }

    @Test
    void healthIsDownWhenHostMissing() {
        Map<String, Object> map = new HashMap<>();
        map.put("spring.mail.port", SMTP_PORT);
        map.put("spring.mail.username", SMTP_USER);
        map.put("spring.mail.password", SMTP_PASS);
        ConfigurableEnvironment env = new StandardEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource("test", map));

        SmtpEmailProvider p = new SmtpEmailProvider(mailSender, mailProperties, env, meterRegistry);
        assertFalse(p.health());
    }

    @Test
    void healthIsDownWhenPasswordMissing() {
        Map<String, Object> map = new HashMap<>();
        map.put("spring.mail.host", SMTP_HOST);
        map.put("spring.mail.port", SMTP_PORT);
        map.put("spring.mail.username", SMTP_USER);
        ConfigurableEnvironment env = new StandardEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource("test", map));

        SmtpEmailProvider p = new SmtpEmailProvider(mailSender, mailProperties, env, meterRegistry);
        assertFalse(p.health(),
                "Missing password (MAIL_PASSWORD env var) must mark health as DOWN");
    }

    @Test
    void snapshotExposesCountersAndSmtpConfig() {
        EmailProvider.HealthSnapshot s = provider.snapshot();
        assertTrue(s.available());
        assertEquals("smtp", s.details().get("provider"));
        assertEquals(SMTP_HOST, s.details().get("smtpHost"));
        assertEquals(SMTP_PORT, s.details().get("smtpPort"));
        assertEquals("u***v@yandex.ru", s.details().get("smtpUsername"),
                "urazbakhtiniv@yandex.ru must mask to u***v@yandex.ru");
        assertEquals(0L, s.details().get("successCount"));
    }

    @Test
    void snapshotAfterSuccessShowsNonZeroCounters() {
        provider.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY));
        EmailProvider.HealthSnapshot s = provider.snapshot();
        assertEquals(1L, s.details().get("successCount"));
        assertTrue(((Number) s.details().get("lastSuccessEpochMs")).longValue() > 0);
    }

    @Test
    void providerNameIsSmtp() {
        assertEquals("smtp", provider.providerName());
    }
}
