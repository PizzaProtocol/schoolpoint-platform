package ru.ildar.schoolpoint.config.logging;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import java.io.IOException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RequestContextEnricherTest {

    @Test
    void sanitizeUri_shouldMaskInvitationToken() {
        String token = "aBcD1234eFgH5678iJkL9012mNoP34qR";
        String uri = "/api/v1/onboarding/invitations/" + token + "/accept";
        String result = RequestContextEnricher.sanitizeUri(uri);
        assertEquals("/api/v1/onboarding/invitations/[REDACTED]/accept", result);
        assertNotContainsToken(result, token);
    }

    @Test
    void sanitizeUri_shouldNotMaskRegularPaths() {
        String uri = "/api/v1/users/123/profile";
        assertEquals(uri, RequestContextEnricher.sanitizeUri(uri));
    }

    @Test
    void doFilterInternal_shouldPutSanitizedUriInMdc() throws ServletException, IOException {
        String token = "aBcD1234eFgH5678iJkL9012mNoP34qR";
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/v1/onboarding/invitations/" + token);
        request.setMethod("GET");
        MockHttpServletResponse response = new MockHttpServletResponse();

        RequestContextEnricher enricher = new RequestContextEnricher();
        FilterChain chain = (req, res) -> {};

        enricher.doFilterInternal(request, response, chain);

        String uri = org.slf4j.MDC.get(RequestContextEnricher.URI);
        assertEquals("/api/v1/onboarding/invitations/[REDACTED]", uri);
        assertNotContainsToken(uri, token);

        org.slf4j.MDC.clear();
    }

    @Test
    void sanitizeUri_shouldHandleNull() {
        assertNull(RequestContextEnricher.sanitizeUri(null));
    }

    @Test
    void sanitizeUri_shouldHandleBlank() {
        assertEquals("", RequestContextEnricher.sanitizeUri(""));
    }

    private static void assertNotContainsToken(String result, String token) {
        assertFalse(result.contains(token),
            "Result should not contain the raw token: " + result);
    }
}
