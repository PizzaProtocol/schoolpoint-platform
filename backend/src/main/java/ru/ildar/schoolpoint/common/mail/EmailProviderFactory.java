package ru.ildar.schoolpoint.common.mail;

import java.util.Map;
import java.util.Objects;

/**
 * Lookup helper for email providers registered with
 * {@link EmailProviderAutoConfiguration}.
 *
 * <p>Provides a stable handle to the active provider and access to all
 * known providers for diagnostics (e.g. {@code /actuator/mail}).
 *
 * <p>This factory is the only place where business logic (i.e.
 * {@link EmailService}) interacts with provider discovery. The active
 * provider is still injected directly as {@link EmailProvider} for
 * normal send operations.
 */
public class EmailProviderFactory {

    private final Map<String, EmailProvider> allProviders;
    private final EmailProvider activeProvider;

    public EmailProviderFactory(Map<String, EmailProvider> allProviders,
                                EmailProvider activeProvider) {
        this.allProviders = Objects.requireNonNull(allProviders, "allProviders must not be null");
        this.activeProvider = Objects.requireNonNull(activeProvider, "activeProvider must not be null");
    }

    public EmailProvider active() {
        return activeProvider;
    }

    public String activeName() {
        return activeProvider.providerName();
    }

    public EmailProvider get(String providerName) {
        EmailProvider provider = allProviders.get(providerName);
        if (provider == null) {
            throw new IllegalArgumentException(
                    "Unknown email provider: " + providerName
                            + ". Available: " + allProviders.keySet());
        }
        return provider;
    }

    public Map<String, EmailProvider> all() {
        return Map.copyOf(allProviders);
    }
}
