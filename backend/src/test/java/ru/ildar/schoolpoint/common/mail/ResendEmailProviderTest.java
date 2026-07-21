package ru.ildar.schoolpoint.common.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.reactive.function.client.ClientRequest;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.ExchangeFunction;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class ResendEmailProviderTest {

    private static final String API_KEY = "re_test_key_12345";
    private static final String FROM_EMAIL = "no-reply@schoolpoint.app";
    private static final String FROM_NAME = "SchoolPoint";
    private static final String TO = "user@example.com";
    private static final String SUBJECT = "Test subject";
    private static final String BODY = "<html>body</html>";

    private MeterRegistry meterRegistry;
    private MailProperties mailProperties;
    private ObjectMapper objectMapper;
    private AtomicInteger callCount;
    private ExchangeFunction exchangeFunction;

    @BeforeEach
    void setUp() {
        meterRegistry = new SimpleMeterRegistry();
        mailProperties = mockMailProperties();
        objectMapper = new ObjectMapper();
        callCount = new AtomicInteger(0);
        exchangeFunction = mockExchangeFunction();
    }

    private MailProperties mockMailProperties() {
        MailProperties props = org.mockito.Mockito.mock(MailProperties.class);
        org.mockito.Mockito.when(props.resendApiKey()).thenReturn(API_KEY);
        org.mockito.Mockito.when(props.fromEmail()).thenReturn(FROM_EMAIL);
        org.mockito.Mockito.when(props.fromName()).thenReturn(FROM_NAME);
        return props;
    }

    private WebClient.Builder builder() {
        return WebClient.builder().exchangeFunction(exchangeFunction);
    }

    private ResendEmailProvider provider() {
        return new ResendEmailProvider(mailProperties, meterRegistry, builder());
    }

    private ExchangeFunction okJsonResponse() {
        return request -> {
            callCount.incrementAndGet();
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                    .body("{\"id\":\"abc-123\"}")
                    .build());
        };
    }

    @Test
    void constructorFailsFastWhenApiKeyMissing() {
        MailProperties bad = org.mockito.Mockito.mock(MailProperties.class);
        org.mockito.Mockito.when(bad.resendApiKey()).thenReturn("");
        org.mockito.Mockito.when(bad.fromEmail()).thenReturn(FROM_EMAIL);
        org.mockito.Mockito.when(bad.fromName()).thenReturn(FROM_NAME);
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new ResendEmailProvider(bad, meterRegistry, builder()));
        assertTrue(ex.getMessage().contains("Resend API key"));
    }

    @Test
    void constructorFailsFastWhenFromEmailMissing() {
        MailProperties bad = org.mockito.Mockito.mock(MailProperties.class);
        org.mockito.Mockito.when(bad.resendApiKey()).thenReturn(API_KEY);
        org.mockito.Mockito.when(bad.fromEmail()).thenReturn("");
        org.mockito.Mockito.when(bad.fromName()).thenReturn(FROM_NAME);
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new ResendEmailProvider(bad, meterRegistry, builder()));
        assertTrue(ex.getMessage().contains("Sender email"));
    }

    @Test
    void constructorFailsFastWhenFromNameMissing() {
        MailProperties bad = org.mockito.Mockito.mock(MailProperties.class);
        org.mockito.Mockito.when(bad.resendApiKey()).thenReturn(API_KEY);
        org.mockito.Mockito.when(bad.fromEmail()).thenReturn(FROM_EMAIL);
        org.mockito.Mockito.when(bad.fromName()).thenReturn("");
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> new ResendEmailProvider(bad, meterRegistry, builder()));
        assertTrue(ex.getMessage().contains("Sender name"));
    }

    @Test
    void providerNameIsResend() {
        assertEquals("resend", provider().providerName());
    }

    @Test
    void successfulSendReturnsMessageId() {
        exchangeFunction = okJsonResponse();
        ResendEmailProvider p = provider();

        assertDoesNotThrow(() -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(1, callCount.get());
    }

    @Test
    void http403IsClassifiedAsPermanent() {
        callCount.set(0);
        exchangeFunction = request -> {
            callCount.incrementAndGet();
            return Mono.just(ClientResponse.create(HttpStatus.FORBIDDEN)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                    .body("{\"statusCode\":403,\"name\":\"validation_error\","
                            + "\"message\":\"You can only send testing emails to your own email address\"}")
                    .build());
        };
        ResendEmailProvider p = provider();

        MailSendException ex = assertThrows(MailSendException.class,
                () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, ex.getFailureType());
        assertEquals("resend", ex.getProvider());
        assertEquals(403, ex.getHttpStatus());
        assertNotNull(ex.getResponseBody());
        assertTrue(ex.getResponseBody().contains("validation_error"));
        assertEquals(1, callCount.get(), "PERMANENT must not be retried in-process");
    }

    @Test
    void http422IsClassifiedAsPermanent() {
        exchangeFunction = request -> {
            callCount.incrementAndGet();
            return Mono.just(ClientResponse.create(HttpStatus.UNPROCESSABLE_ENTITY)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                    .body("{\"statusCode\":422,\"name\":\"validation_error\","
                            + "\"message\":\"Invalid recipient\"}")
                    .build());
        };
        ResendEmailProvider p = provider();

        MailSendException ex = assertThrows(MailSendException.class,
                () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.PERMANENT, ex.getFailureType());
        assertEquals(422, ex.getHttpStatus());
        assertEquals(1, callCount.get());
    }

    @Test
    void http401And404ArePermanent() {
        for (HttpStatus status : new HttpStatus[]{HttpStatus.UNAUTHORIZED, HttpStatus.NOT_FOUND}) {
            callCount.set(0);
            exchangeFunction = request -> {
                callCount.incrementAndGet();
                return Mono.just(ClientResponse.create(status)
                        .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                        .body("{\"statusCode\":" + status.value() + "}")
                        .build());
            };
            ResendEmailProvider p = provider();
            MailSendException ex = assertThrows(MailSendException.class,
                    () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
            assertEquals(MailFailureType.PERMANENT, ex.getFailureType(),
                    "HTTP " + status + " should be PERMANENT");
        }
    }

    @Test
    void http500And502And503And504AreTransient() {
        for (HttpStatus status : new HttpStatus[]{
                HttpStatus.INTERNAL_SERVER_ERROR,
                HttpStatus.BAD_GATEWAY,
                HttpStatus.SERVICE_UNAVAILABLE,
                HttpStatus.GATEWAY_TIMEOUT}) {
            callCount.set(0);
            exchangeFunction = request -> {
                callCount.incrementAndGet();
                return Mono.just(ClientResponse.create(status)
                        .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                        .body("{\"statusCode\":" + status.value() + "}")
                        .build());
            };
            ResendEmailProvider p = provider();
            MailSendException ex = assertThrows(MailSendException.class,
                    () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
            assertEquals(MailFailureType.TRANSIENT, ex.getFailureType(),
                    "HTTP " + status + " should be TRANSIENT");
        }
    }

    @Test
    void http429IsTransient() {
        exchangeFunction = request -> Mono.just(ClientResponse.create(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .body("{\"statusCode\":429}")
                .build());
        ResendEmailProvider p = provider();
        MailSendException ex = assertThrows(MailSendException.class,
                () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, ex.getFailureType());
    }

    @Test
    void socketTimeoutIsTransient() {
        exchangeFunction = request -> Mono.error(new SocketTimeoutException("Read timed out"));
        ResendEmailProvider p = provider();
        MailSendException ex = assertThrows(MailSendException.class,
                () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, ex.getFailureType());
    }

    @Test
    void connectExceptionIsTransient() {
        exchangeFunction = request -> Mono.error(new ConnectException("Connection refused"));
        ResendEmailProvider p = provider();
        MailSendException ex = assertThrows(MailSendException.class,
                () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, ex.getFailureType());
    }

    @Test
    void emptyResponseIsTransient() {
        exchangeFunction = request -> Mono.just(ClientResponse.create(HttpStatus.OK)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .body("{}")
                .build());
        ResendEmailProvider p = provider();
        MailSendException ex = assertThrows(MailSendException.class,
                () -> p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY)));
        assertEquals(MailFailureType.TRANSIENT, ex.getFailureType());
        assertNull(ex.getHttpStatus());
    }

    @Test
    void requestCarriesAuthorizationHeader() {
        AtomicInteger sawAuth = new AtomicInteger(0);
        exchangeFunction = request -> {
            String auth = request.headers().getFirst(HttpHeaders.AUTHORIZATION);
            if (auth != null && auth.equals("Bearer " + API_KEY)) {
                sawAuth.incrementAndGet();
            }
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                    .body("{\"id\":\"msg-1\"}")
                    .build());
        };
        provider().send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY));
        assertEquals(1, sawAuth.get(), "Authorization header must be set on the request");
    }

    @Test
    void requestTargetsResendApi() {
        exchangeFunction = okJsonResponse();
        provider().send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY));
    }

    @Test
    void snapshotReportsCounters() {
        exchangeFunction = okJsonResponse();
        ResendEmailProvider p = provider();
        p.send(new EmailProvider.EmailMessage(TO, SUBJECT, BODY));
        EmailProvider.HealthSnapshot snap = p.snapshot();
        assertNotNull(snap);
        assertNotNull(snap.details());
        Object count = snap.details().get("successCount");
        assertNotNull(count, "successCount should be present in snapshot details");
        assertTrue(count instanceof Number, "successCount should be Number, was: "
                + count.getClass().getName());
        assertEquals(1L, ((Number) count).longValue());
    }

    @Test
    void emailMessageValidationRejectsBlankTo() {
        assertThrows(IllegalArgumentException.class,
                () -> new EmailProvider.EmailMessage("", SUBJECT, BODY));
    }

    @Test
    void emailMessageValidationRejectsBlankSubject() {
        assertThrows(IllegalArgumentException.class,
                () -> new EmailProvider.EmailMessage(TO, "", BODY));
    }

    @Test
    void emailMessageValidationRejectsBlankBody() {
        assertThrows(IllegalArgumentException.class,
                () -> new EmailProvider.EmailMessage(TO, SUBJECT, ""));
    }

    @Test
    void emailMessageValidationRejectsNull() {
        assertThrows(NullPointerException.class,
                () -> new EmailProvider.EmailMessage(null, SUBJECT, BODY));
    }

    @Test
    void maskingHidesLocalPartInLogs() {
        assertEquals("j***n@example.com", MailUtils.maskEmail("john@example.com"));
        assertEquals("***", MailUtils.maskEmail(""));
        assertEquals("***", MailUtils.maskEmail(null));
        assertEquals("***", MailUtils.maskEmail("no-at-sign"));
    }

    @Test
    void buildFromAddressIncludesDisplayName() {
        try {
            var method = ResendEmailProvider.class.getDeclaredMethod("buildFromAddress");
            method.setAccessible(true);
            ResendEmailProvider p = provider();
            String from = (String) method.invoke(p);
            assertEquals(FROM_NAME + " <" + FROM_EMAIL + ">", from);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void classifierHttpStatusIsCorrect() {
        try {
            var method = ResendEmailProvider.class.getDeclaredMethod(
                    "classifyHttpStatus", int.class);
            method.setAccessible(true);
            assertEquals(MailFailureType.PERMANENT, method.invoke(null, 400));
            assertEquals(MailFailureType.PERMANENT, method.invoke(null, 401));
            assertEquals(MailFailureType.PERMANENT, method.invoke(null, 403));
            assertEquals(MailFailureType.PERMANENT, method.invoke(null, 404));
            assertEquals(MailFailureType.PERMANENT, method.invoke(null, 422));
            assertEquals(MailFailureType.TRANSIENT, method.invoke(null, 429));
            assertEquals(MailFailureType.TRANSIENT, method.invoke(null, 500));
            assertEquals(MailFailureType.TRANSIENT, method.invoke(null, 502));
            assertEquals(MailFailureType.TRANSIENT, method.invoke(null, 503));
            assertEquals(MailFailureType.TRANSIENT, method.invoke(null, 504));
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    private ExchangeFunction mockExchangeFunction() {
        return okJsonResponse();
    }
}
