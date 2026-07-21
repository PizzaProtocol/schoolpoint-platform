package ru.ildar.schoolpoint.common.mail;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.Status;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MailHealthIndicatorTest {

    private EmailProviderFactory factory;
    private MailHealthIndicator indicator;

    @BeforeEach
    void setUp() {
        factory = mock(EmailProviderFactory.class);
        indicator = new MailHealthIndicator(factory);
    }

    @Test
    void upWhenActiveProviderReportsHealthy() {
        EmailProvider active = stub("smtp", true);
        when(factory.active()).thenReturn(active);
        Health h = indicator.health();
        assertEquals(Status.UP, h.getStatus());
        assertEquals("smtp", h.getDetails().get("provider"));
        assertEquals(true, h.getDetails().get("available"));
    }

    @Test
    void downWhenActiveProviderReportsUnhealthy() {
        EmailProvider active = stub("smtp", false);
        when(factory.active()).thenReturn(active);
        Health h = indicator.health();
        assertEquals(Status.DOWN, h.getStatus());
        assertEquals("smtp", h.getDetails().get("provider"));
        assertEquals(false, h.getDetails().get("available"));
    }

    @Test
    void downWhenHealthMethodThrows() {
        EmailProvider active = mock(EmailProvider.class);
        when(active.providerName()).thenReturn("smtp");
        when(active.health()).thenThrow(new RuntimeException("connection refused"));
        when(factory.active()).thenReturn(active);
        Health h = indicator.health();
        assertEquals(Status.DOWN, h.getStatus());
        assertEquals("smtp", h.getDetails().get("provider"));
        assertTrue(((String) h.getDetails().get("reason")).contains("connection refused"));
    }

    @Test
    void unknownWhenFactoryThrows() {
        when(factory.active()).thenThrow(new IllegalStateException("no providers"));
        Health h = indicator.health();
        assertEquals(Status.UNKNOWN, h.getStatus());
    }

    private static EmailProvider stub(String name, boolean healthy) {
        return new EmailProvider() {
            @Override
            public void send(EmailMessage message) { }

            @Override
            public String providerName() {
                return name;
            }

            @Override
            public boolean health() {
                return healthy;
            }
        };
    }
}
