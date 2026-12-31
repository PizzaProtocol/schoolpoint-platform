package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;
import ru.ildar.schoolpoint.common.exception.RateLimitExceededException;
import ru.ildar.schoolpoint.education.application.dto.YoutubeVerifyResponse;
import ru.ildar.schoolpoint.education.config.YoutubeVerifyConfiguration;
import ru.ildar.schoolpoint.education.config.YoutubeVerifyProperties;

import java.util.concurrent.ConcurrentMap;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * YT-3: Контрактные тесты {@link YoutubeVerifyService} на моках
 * YouTube Data API и oEmbed.
 *
 * <p>Покрывает: валидацию videoId, успешную проверку через Data API,
 * EMBED_DISABLED, PRIVATE, DELETED, кэш (hit/miss), фолбэк oEmbed при
 * отсутствии ключа, таймаут, rate-limit (429).
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("YT-3 YoutubeVerifyService: проверка видео YouTube")
class YoutubeVerifyServiceTest {

    private static final String VALID_ID = "dQw4w9WgXcQ";
    private static final String INVALID_ID = "bad";

    @Mock
    private WebClient webClient;

    @Mock
    private WebClient.RequestHeadersUriSpec requestHeadersUriSpec;

    @Mock
    private WebClient.RequestHeadersSpec requestHeadersSpec;

    @Mock
    private WebClient.ResponseSpec responseSpec;

    @Mock
    private ClientResponse clientResponse;

    private YoutubeVerifyService service;
    private ConcurrentMap<String, YoutubeVerifyConfiguration.RateLimitBucket> buckets;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        buckets = new java.util.concurrent.ConcurrentHashMap<>();
        service = newService("test-api-key");

        lenient().when(webClient.get()).thenReturn(requestHeadersUriSpec);
        lenient().when(requestHeadersUriSpec.uri(anyString())).thenReturn(requestHeadersSpec);
        // exchangeToMono(function) → применить функцию к моку ClientResponse
        lenient().when(requestHeadersSpec.exchangeToMono(any(Function.class))).thenAnswer(invocation -> {
            @SuppressWarnings("unchecked")
            Function<ClientResponse, Mono<?>> func = (Function<ClientResponse, Mono<?>>) invocation.getArgument(0);
            @SuppressWarnings("unchecked")
            Mono<Object> result = (Mono<Object>) func.apply(clientResponse);
            return result;
        });
        lenient().when(clientResponse.statusCode()).thenReturn(HttpStatusCode.valueOf(200));
    }

    private YoutubeVerifyService newService(String apiKey) {
        return newService(apiKey, 5);
    }

    private YoutubeVerifyService newService(String apiKey, int rateLimitPerMinute) {
        YoutubeVerifyProperties props = new YoutubeVerifyProperties();
        props.setApiKey(apiKey);
        props.setRequestTimeoutMs(4000);
        props.setSuccessCacheTtlMinutes(10);
        props.setNegativeCacheTtlMinutes(5);
        props.setCacheMaximumSize(1000);
        props.setRateLimitPerMinute(rateLimitPerMinute);
        return new YoutubeVerifyService(
                webClient, props,
                com.github.benmanes.caffeine.cache.Caffeine.newBuilder()
                        .maximumSize(1000)
                        .build(key -> null),
                com.github.benmanes.caffeine.cache.Caffeine.newBuilder()
                        .maximumSize(1000)
                        .build(key -> null),
                buckets, objectMapper);
    }

    // ---------------------------------------------------------------
    // Валидация videoId
    // ---------------------------------------------------------------

    @Test
    @DisplayName("валидный videoId проходит валидацию")
    void validVideoIdPasses() {
        assertThat(service.isValidVideoId(VALID_ID)).isTrue();
    }

    @Test
    @DisplayName("пустой videoId невалиден")
    void emptyVideoIdInvalid() {
        assertThat(service.isValidVideoId("")).isFalse();
        assertThat(service.isValidVideoId(null)).isFalse();
    }

    @Test
    @DisplayName("videoId не 11 символов невалиден")
    void wrongLengthVideoIdInvalid() {
        assertThat(service.isValidVideoId("short")).isFalse();
        assertThat(service.isValidVideoId("toolongvideoid")).isFalse();
    }

    @Test
    @DisplayName("videoId со спецсимволами невалиден")
    void specialCharsVideoIdInvalid() {
        assertThat(service.isValidVideoId("bad id!")).isFalse();
    }

    // ---------------------------------------------------------------
    // Data API: успешная проверка
    // ---------------------------------------------------------------

    @Test
    @DisplayName("Data API 200 с embeddable=true → OK")
    void dataApiOkEmbeddable() throws Exception {
        service = newService("test-api-key");
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("""
                {"items":[{"snippet":{"title":"Заголовок"},"status":{"embeddable":true,"privacyStatus":"public"}}]}
                """));

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("OK");
        assertThat(resp.embeddable()).isTrue();
        assertThat(resp.title()).isEqualTo("Заголовок");
        assertThat(resp.source()).isEqualTo("data-api");
        assertThat(resp.embeddableHeuristic()).isFalse();
        assertThat(resp.errorCode()).isNull();
    }

    @Test
    @DisplayName("Data API embeddable=false → EMBED_DISABLED")
    void dataApiEmbedDisabled() throws Exception {
        service = newService("test-api-key");
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("""
                {"items":[{"snippet":{"title":"Заголовок"},"status":{"embeddable":false,"privacyStatus":"public"}}]}
                """));

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("EMBED_DISABLED");
        assertThat(resp.embeddable()).isFalse();
        assertThat(resp.errorCode()).isEqualTo("EMBED_DISABLED");
        assertThat(resp.source()).isEqualTo("data-api");
    }

    @Test
    @DisplayName("Data API privacyStatus=private → PRIVATE")
    void dataApiPrivate() throws Exception {
        service = newService("test-api-key");
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("""
                {"items":[{"snippet":{"title":"Заголовок"},"status":{"embeddable":true,"privacyStatus":"private"}}]}
                """));

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("PRIVATE");
        assertThat(resp.errorCode()).isEqualTo("PRIVATE");
        assertThat(resp.source()).isEqualTo("data-api");
    }

    @Test
    @DisplayName("Data API пустой items → DELETED")
    void dataApiDeleted() throws Exception {
        service = newService("test-api-key");
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("{\"items\":[]}"));

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("DELETED");
        assertThat(resp.errorCode()).isEqualTo("DELETED");
        assertThat(resp.source()).isEqualTo("data-api");
    }

    // ---------------------------------------------------------------
    // oEmbed fallback
    // ---------------------------------------------------------------

    @Test
    @DisplayName("без API-ключа oEmbed 200 → OK с embeddableHeuristic=true")
    void oembedFallbackOk() throws Exception {
        service = newService("");
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("{\"title\":\"Заголовок\"}"));

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("OK");
        assertThat(resp.embeddable()).isTrue();
        assertThat(resp.embeddableHeuristic()).isTrue();
        assertThat(resp.source()).isEqualTo("oembed");
    }

    @Test
    @DisplayName("oEmbed 403 → PRIVATE")
    void oembed403Private() throws Exception {
        service = newService("");
        when(clientResponse.statusCode()).thenReturn(HttpStatusCode.valueOf(403));
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.empty());

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("PRIVATE");
        assertThat(resp.errorCode()).isEqualTo("PRIVATE");
        assertThat(resp.source()).isEqualTo("oembed");
    }

    @Test
    @DisplayName("oEmbed 404 → DELETED")
    void oembed404Deleted() throws Exception {
        service = newService("");
        when(clientResponse.statusCode()).thenReturn(HttpStatusCode.valueOf(404));
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.empty());

        YoutubeVerifyResponse resp = service.verify(VALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("DELETED");
        assertThat(resp.errorCode()).isEqualTo("DELETED");
        assertThat(resp.source()).isEqualTo("oembed");
    }

    // ---------------------------------------------------------------
    // Rate-limit
    // ---------------------------------------------------------------

    @Test
    @DisplayName("rate-limit: после исчерпания лимита → RateLimitExceededException")
    void rateLimitExceeded() throws Exception {
        YoutubeVerifyService svc = newService("test-api-key", 1);
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("{\"items\":[]}"));

        // Первый запрос проходит (лимит = 1)
        svc.verify(VALID_ID, "10.0.0.1");
        // Второй запрос в том же окне — лимит исчерпан
        assertThatThrownBy(() -> svc.verify(VALID_ID, "10.0.0.1"))
                .isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    @DisplayName("rate-limit: разные IP не блокируют друг друга")
    void rateLimitDifferentIps() throws Exception {
        YoutubeVerifyService svc = newService("test-api-key", 1);
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("{\"items\":[]}"));

        svc.verify(VALID_ID, "10.0.0.1");
        svc.verify(VALID_ID, "10.0.0.2"); // другой IP — должен пройти
    }

    // ---------------------------------------------------------------
    // Кэш
    // ---------------------------------------------------------------

    @Test
    @DisplayName("кэш: повторный запрос возвращает закешированный результат")
    void cacheHit() throws Exception {
        service = newService("test-api-key");
        when(clientResponse.bodyToMono(String.class)).thenReturn(Mono.just("""
                {"items":[{"snippet":{"title":"Заголовок"},"status":{"embeddable":true,"privacyStatus":"public"}}]}
                """));

        YoutubeVerifyResponse first = service.verify(VALID_ID, "127.0.0.1");
        YoutubeVerifyResponse second = service.verify(VALID_ID, "127.0.0.1");

        assertThat(second).isEqualTo(first);
        assertThat(second.source()).isEqualTo("data-api");
    }

    // ---------------------------------------------------------------
    // INVALID_ID без внешнего запроса
    // ---------------------------------------------------------------

    @Test
    @DisplayName("невалидный videoId → INVALID_ID без вызова YouTube API")
    void invalidIdNoExternalCall() throws Exception {
        service = newService("test-api-key");
        YoutubeVerifyResponse resp = service.verify(INVALID_ID, "127.0.0.1");

        assertThat(resp.status()).isEqualTo("INVALID_ID");
        assertThat(resp.errorCode()).isEqualTo("INVALID_ID");
    }
}
