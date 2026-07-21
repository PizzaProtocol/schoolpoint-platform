package ru.ildar.schoolpoint.auth.entity;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class EmailChangeRequestEntityTest {

    @Test
    void rotateToken_pendingRequest_success() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "old-hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );

        String newHash = "new-hash-12345";
        request.rotateToken(newHash);

        assertEquals(newHash, request.getTokenHash());
    }

    @Test
    void rotateToken_confirmedRequest_throwsException() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );
        request.confirm(Instant.now());

        assertThrows(IllegalStateException.class, () -> request.rotateToken("new-hash"));
    }

    @Test
    void rotateToken_cancelledRequest_throwsException() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );
        request.cancel();

        assertThrows(IllegalStateException.class, () -> request.rotateToken("new-hash"));
    }

    @Test
    void rotateToken_expiredRequest_throwsException() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );
        request.expire();

        assertThrows(IllegalStateException.class, () -> request.rotateToken("new-hash"));
    }

    @Test
    void rotateToken_nullToken_throwsException() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "old-hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );

        assertThrows(NullPointerException.class, () -> request.rotateToken(null));
    }

    @Test
    void rotateToken_replacesOldHash() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "old-hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );

        String oldHash = request.getTokenHash();
        String newHash = "new-hash-67890";
        request.rotateToken(newHash);

        assertNotEquals(oldHash, request.getTokenHash());
        assertEquals(newHash, request.getTokenHash());
    }

    @Test
    void isPending_returnsTrueForPendingStatus() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );

        assertTrue(request.isPending());
    }

    @Test
    void isConfirmed_returnsTrueForConfirmedStatus() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );
        request.confirm(Instant.now());

        assertTrue(request.isConfirmed());
    }

    @Test
    void isCancelled_returnsTrueForCancelledStatus() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );
        request.cancel();

        assertTrue(request.isCancelled());
    }

    @Test
    void isExpiredStatus_returnsTrueForExpiredStatus() {
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "hash",
                Instant.now().plus(24, java.time.temporal.ChronoUnit.HOURS), Instant.now()
        );
        request.expire();

        assertTrue(request.isExpiredStatus());
    }

    @Test
    void tokenExpiresExactlyAtBoundary() {
        Instant now = Instant.parse("2026-06-02T12:00:00Z");
        EmailChangeRequestEntity request = new EmailChangeRequestEntity(
                1L, "old@example.com", "new@example.com", "token-hash",
                now, // expiresAt равен текущему времени ровно секунда в секунду
                now.minusSeconds(10)
        );

        // Тестируем жесткую границу: токен в эту же секунду уже должен быть просрочен (!now.isBefore(expiresAt))
        assertTrue(request.isExpired(now));
    }
}
