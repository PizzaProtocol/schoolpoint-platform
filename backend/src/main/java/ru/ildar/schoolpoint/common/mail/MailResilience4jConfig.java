package ru.ildar.schoolpoint.common.mail;

import io.github.resilience4j.common.circuitbreaker.configuration.CircuitBreakerConfigCustomizer;
import io.github.resilience4j.common.retry.configuration.RetryConfigCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.util.concurrent.TimeoutException;
import java.util.function.Predicate;

/**
 * Configures Resilience4j retry and circuit breaker predicates so they
 * respect {@link MailFailureType} for every email provider instance
 * (SMTP, Resend, future providers).
 *
 * <h2>Why customizers?</h2>
 * <p>Resilience4j's {@code retryExceptions} / {@code ignoreExceptions} /
 * {@code recordExceptions} configuration is class-based, not field-based.
 * We need to filter on {@link MailSendException#getFailureType()}, so we
 * install predicates that inspect the actual exception instance.
 *
 * <h2>Retry predicate</h2>
 * <p>Retry only on:
 * <ul>
 *     <li>{@link MailSendException} with {@link MailFailureType#TRANSIENT}</li>
 *     <li>{@link IOException} (network errors not wrapped in
 *         {@link MailSendException})</li>
 *     <li>{@link TimeoutException}</li>
 * </ul>
 * <p>Do not retry on:
 * <ul>
 *     <li>{@link MailSendException} with {@link MailFailureType#PERMANENT} —
 *         outbox should dead-letter immediately</li>
 *     <li>Any other exception (caller decides)</li>
 * </ul>
 *
 * <h2>Circuit breaker predicate</h2>
 * <p>Record only {@link MailFailureType#TRANSIENT} failures. PERMANENT
 * failures (4xx) are caller errors, not provider health signals, and
 * must not contribute to opening the breaker.
 *
 * <h2>Per-provider instance names</h2>
 * <p>Each {@code @Retry(name = ...)} on a provider class must point at a
 * YAML instance with the same name. We register customizers for the
 * currently supported instances ({@code smtp}, {@code resend}) and any
 * future provider only has to add a new pair of customizer beans with
 * a matching YAML block.
 */
@Configuration
public class MailResilience4jConfig {

    @Bean
    public RetryConfigCustomizer smtpRetryCustomizer() {
        return new RetryConfigCustomizer() {
            @Override
            public String name() {
                return SmtpEmailProvider.PROVIDER_NAME;
            }

            @Override
            public void customize(io.github.resilience4j.retry.RetryConfig.Builder builder) {
                builder.retryOnException((Predicate<Throwable>) MailResilience4jConfig::shouldRetry);
            }
        };
    }

    @Bean
    public CircuitBreakerConfigCustomizer smtpCircuitBreakerCustomizer() {
        return new CircuitBreakerConfigCustomizer() {
            @Override
            public String name() {
                return SmtpEmailProvider.PROVIDER_NAME;
            }

            @Override
            public void customize(io.github.resilience4j.circuitbreaker.CircuitBreakerConfig.Builder builder) {
                builder.recordException((Predicate<Throwable>) MailResilience4jConfig::shouldRecordCircuitBreakerFailure);
            }
        };
    }

    @Bean
    public RetryConfigCustomizer resendRetryCustomizer() {
        return new RetryConfigCustomizer() {
            @Override
            public String name() {
                return ResendEmailProvider.PROVIDER_NAME;
            }

            @Override
            public void customize(io.github.resilience4j.retry.RetryConfig.Builder builder) {
                builder.retryOnException((Predicate<Throwable>) MailResilience4jConfig::shouldRetry);
            }
        };
    }

    @Bean
    public CircuitBreakerConfigCustomizer resendCircuitBreakerCustomizer() {
        return new CircuitBreakerConfigCustomizer() {
            @Override
            public String name() {
                return ResendEmailProvider.PROVIDER_NAME;
            }

            @Override
            public void customize(io.github.resilience4j.circuitbreaker.CircuitBreakerConfig.Builder builder) {
                builder.recordException((Predicate<Throwable>) MailResilience4jConfig::shouldRecordCircuitBreakerFailure);
            }
        };
    }

    static boolean shouldRetry(Throwable t) {
        if (t == null) {
            return false;
        }
        Throwable cause = t;
        while (cause != null) {
            if (cause instanceof MailSendException mse) {
                return mse.getFailureType() == MailFailureType.TRANSIENT;
            }
            cause = cause.getCause();
        }
        return t instanceof IOException || t instanceof TimeoutException;
    }

    static boolean shouldRecordCircuitBreakerFailure(Throwable t) {
        return shouldRetry(t);
    }
}
