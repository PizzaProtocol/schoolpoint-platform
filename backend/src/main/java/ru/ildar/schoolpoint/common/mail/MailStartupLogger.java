package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.stereotype.Component;

/**
 * Diagnostic logger for the mail subsystem.
 *
 * <p>Runs once after application startup and prints a safe summary of the
 * mail provider configuration. The actual API key, password, or token
 * value is NEVER logged — only its presence, length, and the source
 * (env var / .env / application.yml).
 *
 * <h2>Output shape</h2>
 * <pre>
 * [MAIL] Provider: SMTP
 * [MAIL] From email configured: true (urazbakhtiniv@yandex.ru)
 * [MAIL] Password source: MAIL_PASSWORD
 * [MAIL] Password length: 16
 * [MAIL] SMTP host: smtp.yandex.ru:465
 * [MAIL] SMTP Debug: ENABLED
 * </pre>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MailStartupLogger implements ApplicationRunner {

    private final MailProperties mailProperties;
    private final EmailProviderFactory providerFactory;
    private final ConfigurableEnvironment environment;
    private final MailDebugLogger mailDebugLogger;

    @Override
    public void run(ApplicationArguments args) {
        String active = providerFactory.activeName();
        String resolved = upper(environment.getProperty("app.mail.provider", active));
        String fromEmail = mailProperties.fromEmail();
        boolean fromPresent = fromEmail != null && !fromEmail.isBlank();

        String password = environment.getProperty("spring.mail.password");
        int passwordLength = password == null ? 0 : password.length();
        String source = mailDebugLogger.locatePasswordSource();
        boolean debugEnabled = isDebugEnabled();

        log.info("[MAIL] Provider: {}", resolved);
        log.info("[MAIL] From email configured: {} ({})", fromPresent, fromEmail);
        log.info("[MAIL] Password source: {}", source);
        log.info("[MAIL] Password length: {}", passwordLength);
        if (SmtpEmailProvider.PROVIDER_NAME.equalsIgnoreCase(active)) {
            log.info("[MAIL] SMTP host: {}:{}",
                    environment.getProperty("spring.mail.host", ""),
                    environment.getProperty("spring.mail.port", ""));
            log.info("[MAIL] SMTP auth: {}",
                    environment.getProperty("spring.mail.properties.mail.smtp.auth", "false"));
            log.info("[MAIL] SMTP starttls: {}",
                    environment.getProperty("spring.mail.properties.mail.smtp.starttls.enable", "false"));
            log.info("[MAIL] SMTP ssl.enable: {}",
                    environment.getProperty("spring.mail.properties.mail.smtp.ssl.enable", "false"));
        }
        log.info("[MAIL] SMTP Debug: {}", debugEnabled ? "ENABLED" : "DISABLED");

        if (passwordLength == 0) {
            log.warn("[MAIL] Password is empty. SMTP AUTH will fail. "
                    + "Set MAIL_PASSWORD (preferred) or SMTP_PASSWORD (legacy) as an env var, "
                    + "or set spring.mail.password in application.yml.");
        }
    }

    private boolean isDebugEnabled() {
        String appFlag = environment.getProperty("app.mail.debug");
        if (appFlag != null) {
            return Boolean.parseBoolean(appFlag.trim());
        }
        String underlying = environment.getProperty("spring.mail.properties.mail.debug");
        return Boolean.parseBoolean(underlying);
    }

    private static String upper(String value) {
        return value == null ? "" : value.toUpperCase();
    }
}
