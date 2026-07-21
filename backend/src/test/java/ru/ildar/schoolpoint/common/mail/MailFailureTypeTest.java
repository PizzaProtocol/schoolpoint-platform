package ru.ildar.schoolpoint.common.mail;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class MailFailureTypeTest {

    @Test
    void transientIsRetryable() {
        assertTrue(MailFailureType.TRANSIENT.isRetryable());
    }

    @Test
    void permanentIsNotRetryable() {
        assertFalse(MailFailureType.PERMANENT.isRetryable());
    }

    @Test
    void enumHasTwoValues() {
        assertEquals(2, MailFailureType.values().length);
    }
}
