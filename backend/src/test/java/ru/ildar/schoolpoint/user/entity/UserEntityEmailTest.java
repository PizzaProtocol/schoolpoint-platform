package ru.ildar.schoolpoint.user.entity;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class UserEntityEmailTest {

    @Test
    void updateEmail_changesEmailAndResetsVerification() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        user.setEmailVerified(true);
        user.setEmailVerifiedAt(Instant.now());
        user.setEmailVerificationToken("old-token");
        user.setEmailVerificationExpiresAt(Instant.now().plusSeconds(3600));

        user.updateEmail("new@test.com");

        assertEquals("new@test.com", user.getEmail());
        assertFalse(user.isEmailVerified());
        assertNull(user.getEmailVerifiedAt());
        assertNull(user.getEmailVerificationToken());
        assertNull(user.getEmailVerificationExpiresAt());
    }

    @Test
    void updateEmail_sameEmail_doesNotChangeVerification() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        user.setEmailVerified(true);
        user.setEmailVerifiedAt(Instant.now());

        user.updateEmail(user.getEmail());

        assertTrue(user.isEmailVerified());
        assertNotNull(user.getEmailVerifiedAt());
    }

    @Test
    void updateEmail_rejectsNull() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        assertThrows(NullPointerException.class, () -> user.updateEmail(null));
    }

    @Test
    void updateEmail_normalizesEmail() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();
        user.setEmailVerified(true);

        user.updateEmail("  NEW@TEST.COM  ");

        assertEquals("new@test.com", user.getEmail());
        assertFalse(user.isEmailVerified());
    }
}
