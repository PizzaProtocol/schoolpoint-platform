package ru.ildar.schoolpoint.common.mail;

/**
 * Supported mail providers.
 * <p>Each provider has a dedicated implementation selected at runtime
 * via {@link EmailProviderAutoConfiguration}.
 */
public enum MailProvider {
    SMTP,
    RESEND,
    MOCK
}
