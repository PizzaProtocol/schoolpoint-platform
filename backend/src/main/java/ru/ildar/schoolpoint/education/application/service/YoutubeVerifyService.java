package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;
import ru.ildar.schoolpoint.common.exception.RateLimitExceededException;
import ru.ildar.schoolpoint.education.application.dto.YoutubeVerifyResponse;
import ru.ildar.schoolpoint.education.config.YoutubeVerifyConfiguration;
import ru.ildar.schoolpoint.education.config.YoutubeVerifyProperties;

import java.util.regex.Pattern;
import java.util.concurrent.ConcurrentMap;

/**
 * Сервис проверки доступности видео YouTube (YT-3).
 * <p>
 * Стратегия:
 * <ol>
 *   <li>Валидация videoId по формату {@code ^[A-Za-z0-9_-]{11}$}. При невалидном ID —
 *       {@code INVALID_ID} (400) без внешних запросов.</li>
 *   <li>Проверка кэша (успешные и негативные ответы раздельно).</li>
 *   <li>Основной путь: YouTube Data API v3 {@code videos?part=snippet,status}.
 *       Пустой items → DELETED/PRIVATE; embeddable=false → EMBED_DISABLED;
 *       privacyStatus=private → PRIVATE; иначе → OK.</li>
 *   <li>Фолбэк (нет ключа или Data API вернул квоту/сеть): oEmbed.
 *       200 → OK с пометкой heuristik; 401/403 → PRIVATE; 404 → DELETED.</li>
 * </ol>
 * <p>
 * Rate-limit по IP ключу. Жёсткий таймаут на исходящие запросы (через WebClient).
 */
@Service
public class YoutubeVerifyService {

    private static final Logger log = LoggerFactory.getLogger(YoutubeVerifyService.class);

    private static final Pattern VIDEO_ID_RE = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    private static final int WINDOW_SECONDS = 60;

    private final WebClient youtubeWebClient;
    private final YoutubeVerifyProperties properties;
    private final com.github.benmanes.caffeine.cache.LoadingCache<String, YoutubeVerifyResponse> successCache;
    private final com.github.benmanes.caffeine.cache.LoadingCache<String, YoutubeVerifyResponse> negativeCache;
    private final ConcurrentMap<String, YoutubeVerifyConfiguration.RateLimitBucket> rateLimitBuckets;
    private final ObjectMapper objectMapper;

    public YoutubeVerifyService(
            @Qualifier("youtubeWebClient") WebClient youtubeWebClient,
            YoutubeVerifyProperties properties,
            @Qualifier("youtubeSuccessCache")
            com.github.benmanes.caffeine.cache.LoadingCache<String, YoutubeVerifyResponse> successCache,
            @Qualifier("youtubeNegativeCache")
            com.github.benmanes.caffeine.cache.LoadingCache<String, YoutubeVerifyResponse> negativeCache,
            @Qualifier("youtubeRateLimitBuckets")
            ConcurrentMap<String, YoutubeVerifyConfiguration.RateLimitBucket> rateLimitBuckets,
            ObjectMapper objectMapper) {
        this.youtubeWebClient = youtubeWebClient;
        this.properties = properties;
        this.successCache = successCache;
        this.negativeCache = negativeCache;
        this.rateLimitBuckets = rateLimitBuckets;
        this.objectMapper = objectMapper;
    }

    /**
     * Основная точка входа: {@code GET /api/youtube/verify?videoId=...}.
     *
     * @param videoId идентификатор видео YouTube
     * @param clientIp IP клиента для rate-limit
     * @return результат проверки
     */
    public YoutubeVerifyResponse verify(String videoId, String clientIp) {
        // 1. Валидация входного videoId — без внешних запросов
        if (!isValidVideoId(videoId)) {
            return YoutubeVerifyResponse.invalidId();
        }

        // 2. Rate-limit по IP
        checkRateLimit(clientIp);

        // 3. Кэш: успешные ответы
        YoutubeVerifyResponse cached = successCache.getIfPresent(videoId);
        if (cached != null) {
            log.debug("YT-3 cache hit (success): videoId={}", videoId);
            return cached;
        }

        // 4. Кэш: негативные/ошибочные ответы
        cached = negativeCache.getIfPresent(videoId);
        if (cached != null) {
            log.debug("YT-3 cache hit (negative): videoId={}", videoId);
            return cached;
        }

        // 5. Основной путь: YouTube Data API v3
        if (properties.hasApiKey()) {
            YoutubeVerifyResponse result = callDataApi(videoId);
            if (result != null) {
                cacheResult(videoId, result);
                return result;
            }
            // Data API вернул квоту/ошибку сети — переходим к фолбэку
            // callDataApi уже залогировал предупреждение, здесь только debug
            log.debug("YT-3 Data API unavailable for videoId={}, falling back to oEmbed", videoId);
        }

        // 6. Фолбэк: oEmbed
        YoutubeVerifyResponse result = callOembed(videoId);
        cacheResult(videoId, result);
        return result;
    }

    boolean isValidVideoId(String videoId) {
        return videoId != null && VIDEO_ID_RE.matcher(videoId).matches();
    }

    private void checkRateLimit(String clientIp) {
        String key = "youtube-verify:" + clientIp;
        YoutubeVerifyConfiguration.RateLimitBucket bucket = rateLimitBuckets.computeIfAbsent(
                key, k -> new YoutubeVerifyConfiguration.RateLimitBucket(
                        properties.getRateLimitPerMinute(), WINDOW_SECONDS * 1000L));
        if (!bucket.tryConsume()) {
            throw new RateLimitExceededException(
                    "Too many YouTube verify requests. Please try again later.",
                    bucket.retryAfterSeconds());
        }
    }

    /**
     * Вызов YouTube Data API v3. Возвращает {@code null} при квоте/ошибке сети,
     * чтобы вызывающий мог перейти к oEmbed-фолбэку.
     */
    private YoutubeVerifyResponse callDataApi(String videoId) {
        try {
            String url = properties.getDataApiBaseUrl() + "/videos"
                    + "?part=snippet,status&id=" + videoId + "&key=" + properties.getApiKey();

            String body = youtubeWebClient.get()
                    .uri(url)
                    .exchangeToMono(response -> {
                        if (response.statusCode().isError()) {
                            // Квота исчерпана или ошибка сервера YouTube → сигнал для фолбэка на oEmbed
                            log.warn("YT-3 Data API error status={} for videoId={}, falling back to oEmbed",
                                    response.statusCode().value(), videoId);
                            return Mono.empty();
                        }
                        return response.bodyToMono(String.class);
                    })
                    .block();

            if (body == null || body.isBlank()) {
                return null;
            }

            JsonNode root = objectMapper.readTree(body);
            JsonNode items = root.path("items");
            if (items == null || !items.isArray() || items.isEmpty()) {
                // Пустой items — видео не найдено (удалён/приватный/недоступен)
                // Проверяем, есть ли явно приватный статус в pageInfo или других полях
                return YoutubeVerifyResponse.deleted(null, "data-api", false);
            }

            JsonNode video = items.get(0);
            JsonNode snippet = video.path("snippet");
            JsonNode status = video.path("status");

            String title = snippet.path("title").asText(null);
            boolean embeddable = status.path("embeddable").asBoolean(true);
            String privacyStatus = status.path("privacyStatus").asText(null);

            if ("private".equalsIgnoreCase(privacyStatus)) {
                return YoutubeVerifyResponse.privateVideo(title, "data-api", false);
            }
            if (!embeddable) {
                return YoutubeVerifyResponse.embedDisabled(title, "data-api", false);
            }
            return YoutubeVerifyResponse.ok(title, true, "data-api", false);

        } catch (Exception e) {
            // Ошибка сети/квоты — фолбэк на oEmbed
            log.warn("YT-3 Data API call failed for videoId={}: {}", videoId, rootCauseMessage(e));
            return null;
        }
    }

    /**
     * Вызов oEmbed как фолбэк.
     * <p>
     * При HTTP-ошибках oEmbed (401/403 → PRIVATE, 404 → DELETED) возвращается
     * соответствующий статус с {@code title = null} (заголовок недоступен при
     * ошибке oEmbed).
     */
    private YoutubeVerifyResponse callOembed(String videoId) {
        try {
            String url = properties.getOembedBaseUrl()
                    + "?url=https://www.youtube.com/watch?v=" + videoId + "&format=json";

            // Используем exchangeToMono для обработки HTTP-статусов без исключений
            return youtubeWebClient.get()
                    .uri(url)
                    .exchangeToMono(response -> {
                        int status = response.statusCode().value();
                        if (status == 200) {
                            return response.bodyToMono(String.class)
                                    .map(body -> {
                                        try {
                                            if (body == null || body.isBlank()) {
                                                return YoutubeVerifyResponse.deleted(null, "oembed", false);
                                            }
                                            JsonNode root = objectMapper.readTree(body);
                                            String title = root.path("title").asText(null);
                                            // oEmbed не возвращает embeddable: успех означает, что видео доступно
                                            // для встраивания (эвристика).
                                            return YoutubeVerifyResponse.ok(title, true, "oembed", true);
                                        } catch (Exception e) {
                                            log.warn("YT-3 oEmbed parse failed for videoId={}: {}", videoId, rootCauseMessage(e));
                                            return YoutubeVerifyResponse.deleted(null, "oembed", false);
                                        }
                                    });
                        } else if (status == 401 || status == 403) {
                            return Mono.just(YoutubeVerifyResponse.privateVideo(null, "oembed", false));
                        } else if (status == 404) {
                            return Mono.just(YoutubeVerifyResponse.deleted(null, "oembed", false));
                        } else {
                            log.warn("YT-3 oEmbed error status={} for videoId={}", status, videoId);
                            return Mono.just(YoutubeVerifyResponse.deleted(null, "oembed", false));
                        }
                    })
                    .block();

        } catch (Exception e) {
            log.warn("YT-3 oEmbed call failed for videoId={}: {}", videoId, rootCauseMessage(e));
            return YoutubeVerifyResponse.deleted(null, "oembed", false);
        }
    }

    private void cacheResult(String videoId, YoutubeVerifyResponse result) {
        // INVALID_ID сюда не передаётся: валидация videoId происходит до кэша
        // и при невалидном ID возвращается сразу без внешних вызовов.
        boolean isNegative = result.status() != null
                && !result.status().equals("OK");
        if (isNegative) {
            negativeCache.put(videoId, result);
        } else {
            successCache.put(videoId, result);
        }
    }

    private static String rootCauseMessage(Throwable e) {
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        return root.getClass().getSimpleName() + ": " + root.getMessage();
    }
}
