package ru.ildar.schoolpoint.common.mail;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class EmailProviderFactoryTest {

    @Test
    void activeReturnsInjectedProvider() {
        EmailProvider resend = stub("resend");
        EmailProviderFactory factory = new EmailProviderFactory(
                Map.of("resend", resend), resend);
        assertSame(resend, factory.active());
        assertEquals("resend", factory.activeName());
    }

    @Test
    void getByNameReturnsRegisteredProvider() {
        EmailProvider resend = stub("resend");
        EmailProvider smtp = stub("smtp");
        Map<String, EmailProvider> providers = new LinkedHashMap<>();
        providers.put("resend", resend);
        providers.put("smtp", smtp);
        EmailProviderFactory factory = new EmailProviderFactory(providers, resend);
        assertSame(resend, factory.get("resend"));
        assertSame(smtp, factory.get("smtp"));
    }

    @Test
    void getByUnknownNameThrows() {
        EmailProvider resend = stub("resend");
        EmailProviderFactory factory = new EmailProviderFactory(
                Map.of("resend", resend), resend);
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> factory.get("sendgrid"));
        assertTrue(ex.getMessage().contains("sendgrid"));
    }

    @Test
    void allReturnsUnmodifiableSnapshot() {
        EmailProvider resend = stub("resend");
        EmailProvider smtp = stub("smtp");
        Map<String, EmailProvider> providers = new LinkedHashMap<>();
        providers.put("resend", resend);
        providers.put("smtp", smtp);
        EmailProviderFactory factory = new EmailProviderFactory(providers, resend);
        Map<String, EmailProvider> all = factory.all();
        assertEquals(2, all.size());
        assertThrows(UnsupportedOperationException.class, () -> all.put("x", resend));
    }

    @Test
    void rejectsNullArguments() {
        assertThrows(NullPointerException.class,
                () -> new EmailProviderFactory(null, stub("x")));
        assertThrows(NullPointerException.class,
                () -> new EmailProviderFactory(Map.of(), null));
    }

    private static EmailProvider stub(String name) {
        return new EmailProvider() {
            @Override
            public void send(EmailMessage message) { }

            @Override
            public String providerName() {
                return name;
            }

            @Override
            public boolean health() {
                return true;
            }
        };
    }
}
