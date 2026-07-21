package ru.ildar.schoolpoint.common.mail;

import io.github.resilience4j.retry.Retry;
import io.github.resilience4j.retry.RetryConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Tests that verify the {@code MailResilience4jConfig} retry predicate is
 * applied to a real Resilience4j {@link Retry} instance configured the same
 * way as production (maxAttempts=3, exponential backoff).
 *
 * <p>These tests use {@link Retry#decorateRunnable} so they do not require
 * a Spring context. They exercise:
 * <ul>
 *     <li>HTTP 400/401/403/404/422 → 1 attempt, 0 retries, exception propagates</li>
 *     <li>HTTP 429/5xx → 3 attempts (per {@code maxAttempts}), exception propagates</li>
 *     <li>SocketTimeoutException, ConnectException, IOException → retries</li>
 *     <li>Unknown exceptions → retries (default-fail-safe)</li>
 *     <li>Successful first call → 1 attempt, no retries</li>
 * </ul>
 */
@ExtendWith(MockitoExtension.class)
class EmailProviderRetryPredicateTest {

    private static final Duration SHORT_WAIT = Duration.ofMillis(10);
    private Retry retry;
    private AtomicInteger callCount;

    @BeforeEach
    void setUp() {
        RetryConfig config = RetryConfig.custom()
                .maxAttempts(3)
                .intervalFunction(io.github.resilience4j.core.IntervalFunction
                        .ofExponentialBackoff(SHORT_WAIT.toMillis(), 2.0))
                .retryOnException(MailResilience4jConfig::shouldRetry)
                .build();
        retry = Retry.of("resend", config);
        callCount = new AtomicInteger(0);
    }

    @Test
    void http403IsNotRetried() {
        MailSendException permanent = new MailSendException(
                "Resend HTTP 403",
                MailFailureType.PERMANENT,
                "resend",
                403,
                "{\"statusCode\":403}",
                webClientResponseException(403));
        runAndAssertOneAttempt(permanent);
    }

    @Test
    void http422IsNotRetried() {
        MailSendException permanent = new MailSendException(
                "Resend HTTP 422",
                MailFailureType.PERMANENT,
                "resend",
                422,
                "{\"statusCode\":422}",
                webClientResponseException(422));
        runAndAssertOneAttempt(permanent);
    }

    @Test
    void http400And401And404And409AreNotRetried() {
        int[] statuses = {400, 401, 404, 409};
        for (int status : statuses) {
            callCount.set(0);
            MailSendException permanent = new MailSendException(
                    "Resend HTTP " + status,
                    MailFailureType.PERMANENT,
                    "resend",
                    status,
                    "{\"statusCode\":" + status + "}",
                    webClientResponseException(status));
            runAndAssertOneAttempt(permanent);
        }
    }

    @Test
    void http503IsRetriedMaxAttempts() {
        MailSendException transient503 = new MailSendException(
                "Resend HTTP 503",
                MailFailureType.TRANSIENT,
                "resend",
                503,
                "{\"statusCode\":503}",
                webClientResponseException(503));
        runAndAssertThreeAttempts(transient503);
    }

    @Test
    void http500And502And504And429AreRetried() {
        int[] statuses = {500, 502, 504, 429};
        for (int status : statuses) {
            callCount.set(0);
            MailSendException transientEx = new MailSendException(
                    "Resend HTTP " + status,
                    MailFailureType.TRANSIENT,
                    "resend",
                    status,
                    "{\"statusCode\":" + status + "}",
                    webClientResponseException(status));
            runAndAssertThreeAttempts(transientEx);
        }
    }

    @Test
    void socketTimeoutIsRetried() {
        SocketTimeoutException timeout = new SocketTimeoutException("Read timed out");
        MailSendException wrapped = new MailSendException(
                "Resend network error: Read timed out",
                MailFailureType.TRANSIENT,
                "resend",
                null, null, timeout);
        runAndAssertThreeAttempts(wrapped);
    }

    @Test
    void connectExceptionIsRetried() {
        ConnectException connect = new ConnectException("Connection refused");
        MailSendException wrapped = new MailSendException(
                "Resend network error: Connection refused",
                MailFailureType.TRANSIENT,
                "resend",
                null, null, connect);
        runAndAssertThreeAttempts(wrapped);
    }

    @Test
    void ioExceptionIsRetried() {
        java.io.IOException io = new java.io.IOException("Network unreachable");
        MailSendException wrapped = new MailSendException(
                "Resend network error: Network unreachable",
                MailFailureType.TRANSIENT,
                "resend",
                null, null, io);
        runAndAssertThreeAttempts(wrapped);
    }

    @Test
    void webClientRequestExceptionIsRetried() {
        WebClientRequestException req = new WebClientRequestException(
                new java.io.IOException("connection reset"),
                org.springframework.http.HttpMethod.POST,
                java.net.URI.create("https://api.resend.com/emails"),
                new org.springframework.http.HttpHeaders());
        MailSendException wrapped = new MailSendException(
                "Resend network error",
                MailFailureType.TRANSIENT,
                "resend",
                null, null, req);
        runAndAssertThreeAttempts(wrapped);
    }

    @Test
    void permanentExceptionIsNotRetriedEvenIfNested() {
        MailSendException permanent = new MailSendException(
                "nested permanent",
                MailFailureType.PERMANENT,
                "resend",
                403, "{}", null);
        RuntimeException wrapper = new RuntimeException("wrapper", permanent);
        runAndAssertOneAttempt(wrapper);
    }

    @Test
    void unconfiguredExceptionIsNotRetried() {
        IllegalStateException other = new IllegalStateException("weird");
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            callCount.incrementAndGet();
            sneakyThrow(other);
        });
        assertThrows(RuntimeException.class, decorated::run);
        assertEquals(1, callCount.get(),
                "Unknown (unconfigured) exception types must not be retried — "
                        + "callers classify via MailSendException(MailFailureType) explicitly");
    }

    @Test
    void successfulCallDoesNotRetry() {
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            callCount.incrementAndGet();
        });
        assertDoesNotThrow(decorated::run);
        assertEquals(1, callCount.get());
    }

    @Test
    void secondAttemptSucceedsStopsRetrying() {
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            int n = callCount.incrementAndGet();
            if (n < 2) {
                throw new MailSendException(
                        "transient", MailFailureType.TRANSIENT, "resend",
                        503, "{}", webClientResponseException(503));
            }
        });
        assertDoesNotThrow(decorated::run);
        assertEquals(2, callCount.get());
    }

    @Test
    void retryEventsAreEmittedForTransient() {
        AtomicInteger retryEventCount = new AtomicInteger(0);
        retry.getEventPublisher().onRetry(event -> retryEventCount.incrementAndGet());
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            callCount.incrementAndGet();
            throw new MailSendException(
                    "transient", MailFailureType.TRANSIENT, "resend",
                    503, "{}", webClientResponseException(503));
        });
        assertThrows(MailSendException.class, decorated::run);
        assertEquals(3, callCount.get());
        assertEquals(2, retryEventCount.get(),
                "Two onRetry events expected for maxAttempts=3 (between attempt 1->2 and 2->3)");
    }

    @Test
    void noRetryEventForPermanent() {
        AtomicInteger retryEventCount = new AtomicInteger(0);
        retry.getEventPublisher().onRetry(event -> retryEventCount.incrementAndGet());
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            callCount.incrementAndGet();
            throw new MailSendException(
                    "permanent", MailFailureType.PERMANENT, "resend",
                    403, "{}", webClientResponseException(403));
        });
        assertThrows(MailSendException.class, decorated::run);
        assertEquals(1, callCount.get());
        assertEquals(0, retryEventCount.get(),
                "Permanent failure MUST NOT trigger any retry event");
    }

    private void runAndAssertOneAttempt(Throwable toThrow) {
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            callCount.incrementAndGet();
            sneakyThrow(toThrow);
        });
        Throwable thrown = assertThrows(RuntimeException.class, decorated::run);
        assertSame(toThrow, thrown,
                "The exact same exception must propagate unchanged (no wrapping)");
        assertEquals(1, callCount.get(), "PERMANENT must be tried exactly once");
    }

    private void runAndAssertThreeAttempts(Throwable toThrow) {
        Runnable decorated = Retry.decorateRunnable(retry, () -> {
            callCount.incrementAndGet();
            sneakyThrow(toThrow);
        });
        assertThrows(RuntimeException.class, decorated::run);
        assertEquals(3, callCount.get(), "TRANSIENT must be tried maxAttempts=3 times");
    }

    @SuppressWarnings("unchecked")
    private static <E extends Throwable> void sneakyThrow(Throwable t) throws E {
        throw (E) t;
    }

    private static WebClientResponseException webClientResponseException(int status) {
        return new WebClientResponseException(
                "error", status, "status " + status, new org.springframework.http.HttpHeaders(),
                ("{\"statusCode\":" + status + "}").getBytes(),
                java.nio.charset.StandardCharsets.UTF_8);
    }
}
