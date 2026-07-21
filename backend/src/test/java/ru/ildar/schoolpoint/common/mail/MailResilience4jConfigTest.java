package ru.ildar.schoolpoint.common.mail;

import io.github.resilience4j.common.circuitbreaker.configuration.CircuitBreakerConfigCustomizer;
import io.github.resilience4j.common.retry.configuration.RetryConfigCustomizer;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.concurrent.TimeoutException;

import static org.junit.jupiter.api.Assertions.*;

class MailResilience4jConfigTest {

    @Test
    void shouldRetryOnlyOnTransientMailSendException() {
        MailSendException transientEx = new MailSendException(
                "transient", MailFailureType.TRANSIENT, "resend");
        MailSendException permanentEx = new MailSendException(
                "permanent", MailFailureType.PERMANENT, "resend");
        assertTrue(MailResilience4jConfig.shouldRetry(transientEx));
        assertFalse(MailResilience4jConfig.shouldRetry(permanentEx));
    }

    @Test
    void shouldRetryOnWrappedMailSendException() {
        MailSendException permanentWrapped = new MailSendException(
                "permanent", MailFailureType.PERMANENT, "resend");
        RuntimeException wrapper = new RuntimeException("wrapper", permanentWrapped);
        assertFalse(MailResilience4jConfig.shouldRetry(wrapper),
                "Wrapped PERMANENT exception must not be retried");
    }

    @Test
    void shouldRetryOnIoAndTimeout() {
        assertTrue(MailResilience4jConfig.shouldRetry(new IOException("network")));
        assertTrue(MailResilience4jConfig.shouldRetry(new TimeoutException("timeout")));
    }

    @Test
    void shouldNotRetryOnUnrelatedExceptions() {
        assertFalse(MailResilience4jConfig.shouldRetry(new IllegalArgumentException()));
        assertFalse(MailResilience4jConfig.shouldRetry(new NullPointerException()));
    }

    @Test
    void circuitBreakerRecordsOnlyTransient() {
        MailSendException transientEx = new MailSendException(
                "transient", MailFailureType.TRANSIENT, "resend");
        MailSendException permanentEx = new MailSendException(
                "permanent", MailFailureType.PERMANENT, "resend");
        assertTrue(MailResilience4jConfig.shouldRecordCircuitBreakerFailure(transientEx));
        assertFalse(MailResilience4jConfig.shouldRecordCircuitBreakerFailure(permanentEx));
    }

    @Test
    void customizersAreConfiguredForSmtpAndResend() {
        MailResilience4jConfig config = new MailResilience4jConfig();
        RetryConfigCustomizer smtpRetry = config.smtpRetryCustomizer();
        CircuitBreakerConfigCustomizer smtpCb = config.smtpCircuitBreakerCustomizer();
        RetryConfigCustomizer resendRetry = config.resendRetryCustomizer();
        CircuitBreakerConfigCustomizer resendCb = config.resendCircuitBreakerCustomizer();
        assertNotNull(smtpRetry);
        assertNotNull(smtpCb);
        assertNotNull(resendRetry);
        assertNotNull(resendCb);
        assertEquals("smtp", smtpRetry.name());
        assertEquals("smtp", smtpCb.name());
        assertEquals("resend", resendRetry.name());
        assertEquals("resend", resendCb.name());
    }
}
