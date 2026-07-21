package ru.ildar.schoolpoint.common.mail;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class MailSendExceptionTest {

    @Test
    void carriesAllFields() {
        Throwable cause = new RuntimeException("network error");
        MailSendException ex = new MailSendException(
                "Failed to send",
                MailFailureType.PERMANENT,
                "resend",
                403,
                "{\"error\":\"forbidden\"}",
                cause);

        assertEquals(cause, ex.getCause());
        assertEquals(MailFailureType.PERMANENT, ex.getFailureType());
        assertEquals("resend", ex.getProvider());
        assertEquals(403, ex.getHttpStatus());
        assertEquals("{\"error\":\"forbidden\"}", ex.getResponseBody());
        assertFalse(ex.isRetryable());
        assertTrue(ex.getMessage().startsWith("Failed to send"));
        assertTrue(ex.getMessage().contains("provider=resend"));
        assertTrue(ex.getMessage().contains("httpStatus=403"));
    }

    @Test
    void transientIsRetryable() {
        MailSendException ex = new MailSendException(
                "transient",
                MailFailureType.TRANSIENT,
                "resend");
        assertTrue(ex.isRetryable());
    }

    @Test
    void permanentIsNotRetryable() {
        MailSendException ex = new MailSendException(
                "permanent",
                MailFailureType.PERMANENT,
                "resend");
        assertFalse(ex.isRetryable());
    }

    @Test
    void httpStatusAndResponseBodyCanBeNull() {
        MailSendException ex = new MailSendException(
                "io error",
                MailFailureType.TRANSIENT,
                "resend",
                new java.io.IOException("connection refused"));
        assertNull(ex.getHttpStatus());
        assertNull(ex.getResponseBody());
        assertEquals(MailFailureType.TRANSIENT, ex.getFailureType());
    }

    @Test
    void requiresFailureType() {
        assertThrows(NullPointerException.class,
                () -> new MailSendException("x", null, "resend"));
    }

    @Test
    void messageIncludesProviderAndFailureType() {
        MailSendException ex = new MailSendException(
                "boom",
                MailFailureType.PERMANENT,
                "resend",
                422,
                "{\"error\":\"validation\"}",
                null);
        String msg = ex.getMessage();
        assertTrue(msg.contains("provider=resend"));
        assertTrue(msg.contains("failureType=PERMANENT"));
        assertTrue(msg.contains("httpStatus=422"));
    }

    @Test
    void messageOmitsHttpStatusWhenNull() {
        MailSendException ex = new MailSendException(
                "io",
                MailFailureType.TRANSIENT,
                "resend",
                null, null, null);
        assertFalse(ex.getMessage().contains("httpStatus"));
    }
}
