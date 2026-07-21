package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertySource;
import org.springframework.stereotype.Component;

/**
 * Diagnostic logger that prints the actual values reaching
 * {@code spring.mail.*} after Spring property resolution.
 *
 * <p>Useful when SMTP AUTH fails with {@code "Authentication failed"} and
 * the standard configuration-validator log cannot pinpoint whether the
 * password made it into the {@link org.springframework.mail.javamail.JavaMailSenderImpl}
 * bean or was silently defaulted to an empty string.
 *
 * <h2>Output (one line per key, INFO level)</h2>
 * <pre>
 * SMTP_DEBUG: host=smtp.yandex.ru
 * SMTP_DEBUG: port=465
 * SMTP_DEBUG: username=urazbakhtiniv@yandex.ru
 * SMTP_DEBUG: passwordLength=16
 * SMTP_DEBUG: passwordSource=MAIL_PASSWORD
 * SMTP_DEBUG: auth=true
 * SMTP_DEBUG: starttls=false
 * SMTP_DEBUG: ssl.enable=true
 * SMTP_DEBUG: connectionTimeoutMs=10000
 * SMTP_DEBUG: timeoutMs=10000
 * SMTP_DEBUG: writeTimeoutMs=10000
 * SMTP_DEBUG: debugEnabled=false
 * </pre>
 *
 * <p>Password is NEVER logged. Only its length is reported. If the
 * password is empty, a WARN line is emitted and the operator is told
 * which env vars to set.
 *
 * <h2>Password source detection</h2>
 * <p>The reported source matches the placeholder chain in
 * {@code application.yml}: {@code MAIL_PASSWORD} → {@code SMTP_PASSWORD}
 * → {@code spring.mail.password} (the YAML direct value) → {@code UNKNOWN}.
 *
 * <p>Run order: {@link Ordered#HIGHEST_PRECEDENCE} + 100, before
 * {@link EmailConfigurationValidator} fails fast on missing values,
 * so the raw state is visible even when validation has not been
 * reached yet.
 */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 100)
@RequiredArgsConstructor
public class MailDebugLogger implements ApplicationRunner {

    private static final String PREFIX = "SMTP_DEBUG";

    private final ConfigurableEnvironment environment;

    @Override
    public void run(ApplicationArguments args) {
        String host = environment.getProperty("spring.mail.host");
        String port = environment.getProperty("spring.mail.port");
        String user = environment.getProperty("spring.mail.username");
        String password = environment.getProperty("spring.mail.password");
        String auth = environment.getProperty("spring.mail.properties.mail.smtp.auth");
        String starttls = environment.getProperty("spring.mail.properties.mail.smtp.starttls.enable");
        String ssl = environment.getProperty("spring.mail.properties.mail.smtp.ssl.enable");
        String connTimeout = environment.getProperty("spring.mail.properties.mail.smtp.connectiontimeout");
        String timeout = environment.getProperty("spring.mail.properties.mail.smtp.timeout");
        String writeTimeout = environment.getProperty("spring.mail.properties.mail.smtp.writetimeout");
        String debugProp = environment.getProperty("spring.mail.properties.mail.debug",
                environment.getProperty("app.mail.debug", "false"));

        log.info("{}: host={}", PREFIX, host);
        log.info("{}: port={}", PREFIX, port);
        log.info("{}: username={}", PREFIX, user);
        log.info("{}: passwordLength={}", PREFIX, password == null ? "null" : password.length());
        log.info("{}: passwordSource={}", PREFIX, locatePasswordSource());
        log.info("{}: auth={}", PREFIX, auth);
        log.info("{}: starttls={}", PREFIX, starttls);
        log.info("{}: ssl.enable={}", PREFIX, ssl);
        log.info("{}: connectionTimeoutMs={}", PREFIX, connTimeout);
        log.info("{}: timeoutMs={}", PREFIX, timeout);
        log.info("{}: writeTimeoutMs={}", PREFIX, writeTimeout);
        log.info("{}: debugEnabled={}", PREFIX, Boolean.parseBoolean(debugProp));

        if (password == null || password.isEmpty()) {
            log.warn("{}: PASSWORD IS EMPTY. SMTP AUTH WILL FAIL. "
                            + "Set MAIL_PASSWORD (preferred) or SMTP_PASSWORD (legacy fallback) "
                            + "as an environment variable, or set spring.mail.password directly "
                            + "in application.yml.",
                    PREFIX);
        }
    }

    /**
     * Resolves the actual source of the SMTP password by walking the
     * Spring {@link PropertySource} chain in priority order.
     *
     * <p>Returns one of:
     * <ul>
     *     <li>{@code MAIL_PASSWORD} — set as an env var / .env entry</li>
     *     <li>{@code SMTP_PASSWORD} — legacy fallback set as env var / .env</li>
     *     <li>{@code spring.mail.password} — value came from
     *         {@code application.yml} directly (no env var override)</li>
     *     <li>{@code UNKNOWN} — could not determine</li>
     * </ul>
     */
    String locatePasswordSource() {
        MutablePropertySources sources = environment.getPropertySources();
        if (sources == null) {
            return "UNKNOWN";
        }
        for (PropertySource<?> source : sources) {
            if (source == null || source.getName() == null) {
                continue;
            }
            String name = source.getName().toLowerCase();
            if (readProperty(source, "MAIL_PASSWORD") != null
                    && (name.contains("systemenvironment")
                        || name.contains("dotenv")
                        || name.contains("environment"))) {
                return "MAIL_PASSWORD";
            }
        }
        for (PropertySource<?> source : sources) {
            if (source == null || source.getName() == null) {
                continue;
            }
            String name = source.getName().toLowerCase();
            if (readProperty(source, "SMTP_PASSWORD") != null
                    && (name.contains("systemenvironment")
                        || name.contains("dotenv")
                        || name.contains("environment"))) {
                return "SMTP_PASSWORD";
            }
        }
        for (PropertySource<?> source : sources) {
            if (readProperty(source, "spring.mail.password") != null) {
                return "spring.mail.password";
            }
        }
        return "UNKNOWN";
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
