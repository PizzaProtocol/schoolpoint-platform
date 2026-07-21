package ru.ildar.schoolpoint.common.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "app.mail")
public record MailProperties(
        MailProvider provider,
        String fromEmail,
        String fromName,
        String resendApiKey,
        String frontendUrl,
        boolean debug
) {
}
