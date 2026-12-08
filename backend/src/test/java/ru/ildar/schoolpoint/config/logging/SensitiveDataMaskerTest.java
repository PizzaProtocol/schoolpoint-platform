package ru.ildar.schoolpoint.config.logging;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class SensitiveDataMaskerTest {

    @Test
    void maskInvitationTokenInPath_shouldMaskTokenSegment() {
        String path = "/api/v1/onboarding/invitations/aBcD1234eFgH5678iJkL9012mN oP34/qR/stU56/accept";
        // token is exactly 32 alphanumeric chars
        String token = "aBcD1234eFgH5678iJkL9012mNoP34qR";
        String input = "/api/v1/onboarding/invitations/" + token + "/accept";
        String result = SensitiveDataMasker.maskInvitationTokenInPath(input);
        assertEquals("/api/v1/onboarding/invitations/[REDACTED]/accept", result);
        assertNotContainsToken(result, token);
    }

    @Test
    void maskInvitationTokenInPath_shouldMaskTokenAtEndOfPath() {
        String token = "aBcD1234eFgH5678iJkL9012mNoP34qR";
        String input = "/api/v1/onboarding/invitations/" + token;
        String result = SensitiveDataMasker.maskInvitationTokenInPath(input);
        assertEquals("/api/v1/onboarding/invitations/[REDACTED]", result);
        assertNotContainsToken(result, token);
    }

    @Test
    void maskInvitationTokenInPath_shouldNotAffectNonInvitationPaths() {
        String input = "/api/v1/users/123/profile";
        String result = SensitiveDataMasker.maskInvitationTokenInPath(input);
        assertEquals(input, result);
    }

    @Test
    void maskInvitationTokenInPath_shouldNotMaskShortSegments() {
        String input = "/api/v1/onboarding/invitations/short/accept";
        String result = SensitiveDataMasker.maskInvitationTokenInPath(input);
        assertEquals(input, result);
    }

    @Test
    void maskInvitationTokenInPath_shouldNotMaskNonAlphanumericSegments() {
        String input = "/api/v1/onboarding/invitations/abc-def-123/accept";
        String result = SensitiveDataMasker.maskInvitationTokenInPath(input);
        assertEquals(input, result);
    }

    @Test
    void maskAll_shouldIncludeInvitationPathMasking() {
        String token = "aBcD1234eFgH5678iJkL9012mNoP34qR";
        String input = "Request to /api/v1/onboarding/invitations/" + token + "/accept";
        String result = SensitiveDataMasker.maskAll(input);
        assertNotContainsToken(result, token);
        assertTrue(result.contains("[REDACTED]"));
    }

    @Test
    void maskAll_shouldStillMaskOtherSensitiveData() {
        String input = "password=secret123 token=abc123 Bearer eyJhbGci";
        String result = SensitiveDataMasker.maskAll(input);
        assertTrue(result.contains("password=********"));
        assertTrue(result.contains("token=********"));
    }

    @Test
    void maskInvitationTokenInPath_shouldHandleNull() {
        assertNull(SensitiveDataMasker.maskInvitationTokenInPath(null));
    }

    @Test
    void maskInvitationTokenInPath_shouldHandleBlank() {
        assertEquals("", SensitiveDataMasker.maskInvitationTokenInPath(""));
        assertEquals("   ", SensitiveDataMasker.maskInvitationTokenInPath("   "));
    }

    private static void assertNotContainsToken(String result, String token) {
        assertFalse(result.contains(token),
            "Result should not contain the raw token: " + result);
    }
}
