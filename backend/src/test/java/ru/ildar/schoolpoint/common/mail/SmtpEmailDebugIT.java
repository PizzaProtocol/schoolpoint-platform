package ru.ildar.schoolpoint.common.mail;

import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

/**
 * Diagnostic integration test for the real SMTP send path.
 *
 * <p>Requires the {@code dev} profile (provides real Spring config) and
 * a real {@code MAIL_PASSWORD} env var (a Microsoft App Password). When
 * the env var is missing the test is skipped — the smoke-test pass at
 * CI is preserved, and the operator can re-run with the env var set
 * to capture the live SMTP dialog.
 *
 * <p>Run locally:
 * <pre>
 * APP_MAIL_DEBUG=true MAIL_PASSWORD=&lt;outlook-app-password&gt; \
 *   ./mvnw test -Dtest=SmtpEmailDebugIT
 * </pre>
 *
 * <h2>Output</h2>
 * The test emits the full SMTP conversation (EHLO, STARTTLS, AUTH LOGIN,
 * MAIL FROM, RCPT TO, DATA, 250 OK or 5xx) via Jakarta Mail debug output
 * routed to {@code MailDebugConfiguration}.
 */
@Slf4j
@SpringBootTest
@ActiveProfiles({"dev", "postgres"})
@EnabledIfEnvironmentVariable(named = "MAIL_PASSWORD", matches = ".+")
@DisplayName("SMTP end-to-end diagnostic test (requires real MAIL_PASSWORD)")
class SmtpEmailDebugIT {

    @Autowired
    private EmailProviderFactory providerFactory;

    @Autowired
    private EmailPropertiesAccessor env;

    @Test
    @DisplayName("Send a real test email through the active SMTP provider")
    void sendRealSmtpTestEmail() {
        String providerName = providerFactory.activeName();
        log.info("[SMTP_DIAG] === START === provider={}, host={}, port={}, username={}, "
                        + "passwordLength={}, debugEnabled={}",
                providerName,
                env.getHost(), env.getPort(), env.getUsername(),
                env.getPasswordLength(), env.isDebugEnabled());

        EmailProvider provider = providerFactory.active();
        assertDoesNotThrow(() -> {
            log.info("[SMTP_DIAG] Calling provider.send()...");
            provider.send(new EmailProvider.EmailMessage(
                    env.getTestRecipient(),
                    "SMTP TEST",
                    "<html><body><h1>SMTP connectivity verification</h1>"
                            + "<p>This message was sent by SmtpEmailDebugIT.</p>"
                            + "<p>Sent at: " + java.time.Instant.now() + "</p>"
                            + "</body></html>"));
            log.info("[SMTP_DIAG] === END (SUCCESS) ===");
        }, "SMTP send failed - see logs for the full server response");
    }

    /**
     * Test-scope helper that reads the SMTP configuration the same way
     * the rest of the system does (via Spring Environment).
     */
    @org.springframework.stereotype.Component
    static class EmailPropertiesAccessor {
        private final org.springframework.core.env.Environment env;

        EmailPropertiesAccessor(org.springframework.core.env.Environment env) {
            this.env = env;
        }

        String getHost() {
            return env.getProperty("spring.mail.host", "<missing>");
        }
        String getPort() {
            return env.getProperty("spring.mail.port", "<missing>");
        }
        String getUsername() {
            return env.getProperty("spring.mail.username", "<missing>");
        }
        int getPasswordLength() {
            String p = env.getProperty("spring.mail.password");
            return p == null ? 0 : p.length();
        }
        boolean isDebugEnabled() {
            return Boolean.parseBoolean(env.getProperty("app.mail.debug", "false"));
        }
        String getTestRecipient() {
            return env.getProperty("smtp.test.recipient",
                    env.getProperty("spring.mail.username"));
        }
    }
}
