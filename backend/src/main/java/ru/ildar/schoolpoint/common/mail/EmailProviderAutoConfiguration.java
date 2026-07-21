package ru.ildar.schoolpoint.common.mail;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Locale;
import java.util.Map;

/**
 * Spring configuration that assembles the email-provider registry and the
 * {@link EmailProviderFactory} lookup helper.
 *
 * <h2>Wiring model</h2>
 * <ul>
 *     <li>All {@link EmailProvider} implementations are
 *         {@code @Component}-annotated with a {@code @ConditionalOnProperty}
 *         gate on {@code app.mail.provider} — only the active provider
 *         is instantiated by Spring at startup.</li>
 *     <li>Spring automatically collects every {@code EmailProvider} bean
 *         into a {@code Map<String, EmailProvider>} keyed by bean name
 *         when injected by type.</li>
 *     <li>The active provider is exposed as the {@code @Primary}
 *         {@link EmailProvider} bean on the chosen class. Other consumers
 *         (e.g. {@link EmailService}, listeners) inject {@link EmailProvider}
 *         and transparently get the active one.</li>
 * </ul>
 *
 * <h2>Fail-fast on misconfiguration</h2>
 * <p>If the configured {@code app.mail.provider} value is unknown, the
 * application context fails to start with a clear error message.
 */
@Slf4j
@Configuration
@EnableConfigurationProperties(MailProperties.class)
public class EmailProviderAutoConfiguration {

    private final MailProperties mailProperties;
    private final Map<String, EmailProvider> providers;

    public EmailProviderAutoConfiguration(MailProperties mailProperties,
                                          Map<String, EmailProvider> providers) {
        this.mailProperties = mailProperties;
        this.providers = providers;
    }

    @Bean
    public EmailProviderFactory emailProviderFactory(EmailProvider activeEmailProvider) {
        String provider = resolveProviderName();
        log.info("EMAIL_PROVIDER_SELECTED: provider={}, registered={}", provider, providers.keySet());
        return new EmailProviderFactory(providers, activeEmailProvider);
    }

    private String resolveProviderName() {
        MailProvider configured = mailProperties.provider();
        if (configured == null) {
            throw new IllegalStateException(
                    "app.mail.provider is not configured. Set MAIL_PROVIDER env var "
                            + "or app.mail.provider property. Supported: SMTP, RESEND, MOCK.");
        }
        String normalized = configured.name().toLowerCase(Locale.ROOT);
        if (!providers.containsKey(normalized)) {
            throw new IllegalStateException(
                    "Unknown app.mail.provider: '" + configured + "'. "
                            + "Registered providers: " + providers.keySet()
                            + ". Set MAIL_PROVIDER to one of the registered values.");
        }
        return normalized;
    }
}
