package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertySource;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Fail-fast validator for mail configuration.
 *
 * <p>Validates that the active provider has all required configuration
 * present and well-formed. Runs on {@link org.springframework.boot.context.event.ApplicationReadyEvent}
 * via {@link ApplicationRunner} (after the context is fully built, before
 * HTTP traffic starts).
 *
 * <h2>Provider-specific rules</h2>
 * <ul>
 *     <li>{@code smtp} (default) —
 *         <ul>
 *             <li>{@code spring.mail.host} (env {@code MAIL_HOST}, legacy {@code SMTP_HOST}) must be present</li>
 *             <li>{@code spring.mail.port} (env {@code MAIL_PORT}, legacy {@code SMTP_PORT}) must be in 1..65535</li>
 *             <li>{@code spring.mail.username} (env {@code MAIL_USERNAME}, legacy {@code SMTP_USERNAME}) must be present</li>
 *             <li>{@code spring.mail.password} (env {@code MAIL_PASSWORD}, legacy {@code SMTP_PASSWORD}) must be present</li>
 *             <li>{@code app.mail.from-email} must be a valid email address</li>
 *             <li>{@code app.mail.from-name} must be present</li>
 *         </ul>
 *     </li>
 *     <li>{@code resend} —
 *         <ul>
 *             <li>{@code app.mail.resend-api-key} must be present and non-blank</li>
 *             <li>{@code app.mail.from-email} must be present and a valid email</li>
 *             <li>{@code app.mail.from-name} must be present</li>
 *         </ul>
 *     </li>
 * </ul>
 *
 * <p>Validation failures throw {@link IllegalStateException}, which Spring
 * Boot translates into application context startup failure.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EmailConfigurationValidator implements ApplicationRunner {

    private final MailProperties mailProperties;
    private final EmailProviderFactory providerFactory;
    private final ConfigurableEnvironment environment;

    @Override
    public void run(ApplicationArguments args) {
        String provider = resolveProvider();
        log.info("EMAIL_CONFIGURATION_VALIDATION_STARTED: provider={}", provider);
        List<String> errors = new ArrayList<>();
        switch (provider) {
            case ResendEmailProvider.PROVIDER_NAME -> validateResend(errors);
            case SmtpEmailProvider.PROVIDER_NAME -> validateSmtp(errors);
            default -> errors.add("Unknown app.mail.provider: '" + provider
                    + "'. Supported: " + providerFactory.all().keySet() + ".");
        }
        if (!errors.isEmpty()) {
            String joined = String.join(System.lineSeparator(), errors);
            log.error("EMAIL_CONFIGURATION_VALIDATION_FAILED: provider={}, errors={}",
                    provider, errors);
            throw new IllegalStateException(
                    "[MAIL] Configuration validation failed for provider '" + provider + "':"
                            + System.lineSeparator() + joined);
        }
        log.info("EMAIL_CONFIGURATION_VALIDATION_SUCCESS: provider={}, keySource={}",
                provider, locateKeySource(provider));
        if (SmtpEmailProvider.PROVIDER_NAME.equals(provider)) {
            String host = environment.getProperty("spring.mail.host", "<missing>");
            String port = environment.getProperty("spring.mail.port", "<missing>");
            String user = environment.getProperty("spring.mail.username", "<missing>");
            String pwdLen = environment.getProperty("spring.mail.password") == null
                    ? "0" : String.valueOf(environment.getProperty("spring.mail.password").length());
            String protocol = environment.getProperty("spring.mail.protocol", "smtp");
            String connTimeout = environment.getProperty(
                    "spring.mail.properties.mail.smtp.connectiontimeout", "<unset>");
            String timeout = environment.getProperty(
                    "spring.mail.properties.mail.smtp.timeout", "<unset>");
            String writeTimeout = environment.getProperty(
                    "spring.mail.properties.mail.smtp.writetimeout", "<unset>");
            String auth = environment.getProperty(
                    "spring.mail.properties.mail.smtp.auth", "false");
            String starttls = environment.getProperty(
                    "spring.mail.properties.mail.smtp.starttls.enable", "false");
            String ssl = environment.getProperty(
                    "spring.mail.properties.mail.smtp.ssl.enable", "false");
            log.info("[EMAIL_DEBUG] JavaMailSender effective config: "
                            + "host={}, port={}, username={}, passwordLength={}, "
                            + "protocol={}, auth={}, starttls.enable={}, ssl.enable={}, "
                            + "connectiontimeout={}, timeout={}, writetimeout={}",
                    host, port, user, pwdLen, protocol, auth, starttls, ssl,
                    connTimeout, timeout, writeTimeout);
        }
    }

    private void validateResend(List<String> errors) {
        if (isBlank(mailProperties.resendApiKey())) {
            errors.add("- app.mail.resend-api-key (or RESEND_API_KEY) is missing or blank");
        }
        validateFrom(errors);
    }

    private void validateSmtp(List<String> errors) {
        String host = environment.getProperty("spring.mail.host");
        if (isBlank(host)) {
            errors.add("- spring.mail.host (or MAIL_HOST / SMTP_HOST) is missing or blank");
        }
        String portStr = environment.getProperty("spring.mail.port");
        Integer port = parsePort(portStr);
        if (port == null || port < 1 || port > 65535) {
            errors.add("- spring.mail.port (or MAIL_PORT / SMTP_PORT) must be in 1..65535 (was: "
                    + portStr + ")");
        }
        boolean authEnabled = "true".equalsIgnoreCase(
                environment.getProperty("spring.mail.properties.mail.smtp.auth"));
        if (authEnabled) {
            String user = environment.getProperty("spring.mail.username");
            if (isBlank(user)) {
                errors.add("- spring.mail.username (or MAIL_USERNAME / SMTP_USERNAME) is missing or blank");
            }
            String password = resolveSmtpPassword();
            if (isBlank(password)) {
                errors.add("- spring.mail.password (or MAIL_PASSWORD / SMTP_PASSWORD) is missing or blank — "
                        + "SMTP credentials MUST come from the MAIL_PASSWORD env var, "
                        + "never from application.yml");
            }
        }
        validateFrom(errors);
    }

    /**
     * Read the SMTP password, preferring {@code MAIL_PASSWORD} and
     * falling back to the legacy {@code SMTP_PASSWORD} env var.
     * Logs a deprecation warning when the legacy name is used.
     */
    private String resolveSmtpPassword() {
        String canonical = environment.getProperty("MAIL_PASSWORD");
        if (isNotBlank(canonical)) {
            return canonical;
        }
        String legacy = environment.getProperty("SMTP_PASSWORD");
        if (isNotBlank(legacy)) {
            log.warn("MAIL_CONFIGURATION_DEPRECATED: env var 'SMTP_PASSWORD' is deprecated, "
                    + "rename to 'MAIL_PASSWORD'. Support for 'SMTP_PASSWORD' will be removed "
                    + "in a future release.");
            return legacy;
        }
        return null;
    }

    private static boolean isNotBlank(String s) {
        return s != null && !s.isBlank();
    }

    private void validateFrom(List<String> errors) {
        if (isBlank(mailProperties.fromEmail())) {
            errors.add("- app.mail.from-email (or MAIL_FROM_EMAIL) is missing or blank");
        } else if (!isPlausibleEmail(mailProperties.fromEmail())) {
            errors.add("- app.mail.from-email '" + mailProperties.fromEmail()
                    + "' is not a valid email address");
        }
        if (isBlank(mailProperties.fromName())) {
            errors.add("- app.mail.from-name (or MAIL_FROM_NAME) is missing or blank");
        }
    }

    private String resolveProvider() {
        MailProvider configured = mailProperties.provider();
        if (configured == null) {
            return "";
        }
        return configured.name().toLowerCase(Locale.ROOT);
    }

    private static Integer parsePort(String portStr) {
        if (portStr == null || portStr.isBlank()) {
            return null;
        }
        try {
            return Integer.parseInt(portStr.trim());
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static boolean isPlausibleEmail(String s) {
        if (s == null) {
            return false;
        }
        int at = s.indexOf('@');
        if (at <= 0 || at == s.length() - 1) {
            return false;
        }
        int dot = s.indexOf('.', at);
        return dot > at && dot < s.length() - 1;
    }

    private String locateKeySource(String provider) {
        if (ResendEmailProvider.PROVIDER_NAME.equals(provider)) {
            return locateEnvSource("RESEND_API_KEY",
                    "env var RESEND_API_KEY",
                    ".env RESEND_API_KEY",
                    "application.yml (app.mail.resend-api-key)");
        }
        if (SmtpEmailProvider.PROVIDER_NAME.equals(provider)) {
            String canonicalSource = locateEnvSource("MAIL_PASSWORD",
                    "env var MAIL_PASSWORD",
                    ".env MAIL_PASSWORD",
                    "application.yml (spring.mail.password)");
            if (!canonicalSource.contains("application.yml")) {
                return canonicalSource;
            }
            String legacySource = locateEnvSource("SMTP_PASSWORD",
                    "env var SMTP_PASSWORD (deprecated)",
                    ".env SMTP_PASSWORD (deprecated)",
                    "application.yml (spring.mail.password)");
            return legacySource;
        }
        return "unknown-provider";
    }

    private String locateEnvSource(String envKey,
                                   String envLabel,
                                   String dotenvLabel,
                                   String applicationYmlLabel) {
        MutablePropertySources sources = environment.getPropertySources();
        String envVarSource = null;
        String dotenvSource = null;
        for (PropertySource<?> source : sources) {
            String name = source.getName();
            if (name == null) {
                continue;
            }
            String lower = name.toLowerCase();
            if (readProperty(source, envKey) != null) {
                if (envVarSource == null && (lower.contains("systemenvironment")
                        || lower.contains("environment"))) {
                    envVarSource = name;
                }
                if (dotenvSource == null && lower.contains("dotenv")) {
                    dotenvSource = name;
                }
            }
        }
        if (envVarSource != null) {
            return envVarSource + " (" + envLabel + ")";
        }
        if (dotenvSource != null) {
            return dotenvSource + " (" + dotenvLabel + ")";
        }
        return applicationYmlLabel;
    }

    private static String readProperty(PropertySource<?> source, String key) {
        try {
            if (source.containsProperty(key)) {
                Object value = source.getProperty(key);
                return value == null ? null : value.toString();
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}
