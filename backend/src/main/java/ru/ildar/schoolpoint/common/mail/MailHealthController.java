package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Read-only diagnostic endpoint for the mail subsystem.
 *
 * <p>Returns:
 * <ul>
 *     <li>Active provider name and availability</li>
 *     <li>Provider-specific configuration presence (without exposing
 *         any secret material)</li>
 *     <li>Last successful send timestamp</li>
 *     <li>Last error message (sanitized, no API key, no email body)</li>
 *     <li>Cumulative success / failure counts</li>
 *     <li>List of all configured providers (name → snapshot)</li>
 * </ul>
 *
 * <p>Safe to expose publicly. Never returns API keys, tokens, passwords,
 * or email bodies. Email addresses are masked at the provider level.
 */
@RestController
@RequestMapping("/actuator")
@RequiredArgsConstructor
public class MailHealthController {

    private final MailProperties mailProperties;
    private final EmailProviderFactory providerFactory;
    private final ConfigurableEnvironment environment;

    @GetMapping("/mail")
    public ResponseEntity<Map<String, Object>> mail() {
        String provider = providerFactory.activeName();
        String fromEmail = mailProperties.fromEmail();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("provider", provider == null ? "" : provider.toUpperCase());
        body.put("fromEmail", fromEmail);
        body.put("fromConfigured", fromEmail != null && !fromEmail.isBlank());
        body.put("config", describeConfig(provider));

        EmailProvider.HealthSnapshot snapshot = snapshotFor(provider);
        body.put("available", snapshot.available());
        body.put("availabilityDetail", snapshot.detail());
        body.putAll(snapshot.details());

        Map<String, Object> allProviders = new LinkedHashMap<>();
        for (Map.Entry<String, EmailProvider> entry : providerFactory.all().entrySet()) {
            EmailProvider.HealthSnapshot s = snapshotFor(entry.getValue().providerName());
            Map<String, Object> entryMap = new LinkedHashMap<>();
            entryMap.put("available", s.available());
            entryMap.put("detail", s.detail());
            entryMap.putAll(s.details());
            allProviders.put(entry.getKey(), entryMap);
        }
        body.put("providers", allProviders);

        return ResponseEntity.ok(body);
    }

    private Map<String, Object> describeConfig(String provider) {
        Map<String, Object> config = new LinkedHashMap<>();
        switch (provider.toLowerCase()) {
            case "smtp" -> {
                config.put("smtpHost", environment.getProperty("spring.mail.host", ""));
                config.put("smtpPort", environment.getProperty("spring.mail.port", ""));
                String user = environment.getProperty("spring.mail.username", "");
                config.put("smtpUsername", MailUtils.maskEmail(user));
                config.put("smtpPasswordSet", isSet("spring.mail.password"));
                config.put("smtpAuth", isSet("spring.mail.properties.mail.smtp.auth"));
                config.put("smtpStartTls", isSet("spring.mail.properties.mail.smtp.starttls.enable"));
            }
            case "resend" -> {
                String key = mailProperties.resendApiKey();
                config.put("apiKeyLoaded", key != null && !key.isBlank());
                config.put("apiKeyLength", key == null ? 0 : key.length());
            }
            default -> { }
        }
        return config;
    }

    private boolean isSet(String key) {
        String value = environment.getProperty(key);
        return value != null && !value.isBlank();
    }

    private EmailProvider.HealthSnapshot snapshotFor(String providerName) {
        EmailProvider provider = providerFactory.get(providerName);
        if (provider instanceof SmtpEmailProvider smtp) {
            return smtp.snapshot();
        }
        if (provider instanceof ResendEmailProvider resend) {
            return resend.snapshot();
        }
        return new EmailProvider.HealthSnapshot(
                provider.health(), "Generic provider", Map.of());
    }
}
