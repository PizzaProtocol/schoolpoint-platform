package ru.ildar.schoolpoint.education.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.LoadingCache;
import io.netty.channel.ChannelOption;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;
import ru.ildar.schoolpoint.education.application.dto.YoutubeVerifyResponse;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Конфигурация прокси проверки YouTube (YT-3).
 * <p>
 * Создаёт:
 * <ul>
 *   <li>{@link WebClient} с жёстким таймаутом для вызовов к YouTube Data API и oEmbed.</li>
 *   <li>Два Caffeine-кэша: для успешных и негативных/ошибочных ответов
 *       (раздельный TTL, чтобы не «заморозить» видео навсегда при кратковременном сбое).</li>
 *   <li>In-memory rate-limit buckets по ключу (IP) для эндпоинта verify.</li>
 * </ul>
 */
@Configuration
@EnableConfigurationProperties(YoutubeVerifyProperties.class)
public class YoutubeVerifyConfiguration {

    private static final int WINDOW_SECONDS = 60;

    @Bean
    public WebClient youtubeWebClient(YoutubeVerifyProperties properties) {
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, Math.max(1, properties.getRequestTimeoutMs()))
                .responseTimeout(Duration.ofMillis(Math.max(1, properties.getRequestTimeoutMs())));
        return WebClient.builder()
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .build();
    }

    /**
     * Кэш успешных ответов (TTL дольше, размер ограничен, вытеснение LRU).
     */
    @Bean
    public LoadingCache<String, YoutubeVerifyResponse> youtubeSuccessCache(YoutubeVerifyProperties properties) {
        return Caffeine.newBuilder()
                .maximumSize(properties.getCacheMaximumSize())
                .expireAfterWrite(Duration.ofMinutes(properties.getSuccessCacheTtlMinutes()))
                .build(key -> null);
    }

    /**
     * Кэш негативных/ошибочных ответов (TTL короче — чтобы не «заморозить» видео навсегда
     * при кратковременном сбое сети или временной недоступности YouTube).
     */
    @Bean
    public LoadingCache<String, YoutubeVerifyResponse> youtubeNegativeCache(YoutubeVerifyProperties properties) {
        return Caffeine.newBuilder()
                .maximumSize(properties.getCacheMaximumSize())
                .expireAfterWrite(Duration.ofMinutes(properties.getNegativeCacheTtlMinutes()))
                .build(key -> null);
    }

    /**
     * In-memory sliding-window rate-limit buckets по ключу клиента (IP).
     * Хранит метки времени запросов и не позволяет всплеску до 2x лимита
     * на границе окна (в отличие от fixed-window счётчика).
     * Одиночный инстанс; для горизонтально-масштабируемого развёртывания
     * заменить на Redis.
     */
    @Bean
    public ConcurrentMap<String, RateLimitBucket> youtubeRateLimitBuckets() {
        return new ConcurrentHashMap<>();
    }

    public static final class RateLimitBucket {
        private final int maxRequests;
        private final long windowMillis;
        // ArrayDeque вместо ConcurrentLinkedDeque, так как доступ сериализуется synchronized
        private final java.util.ArrayDeque<Long> timestamps = new java.util.ArrayDeque<>();

        public RateLimitBucket(int maxRequests, long windowMillis) {
            this.maxRequests = maxRequests;
            this.windowMillis = windowMillis;
        }

        public synchronized boolean tryConsume() {
            long now = System.currentTimeMillis();
            long windowStart = now - windowMillis;
            // Удаляем метки, выпавшие из окна
            while (!timestamps.isEmpty() && timestamps.peekFirst() <= windowStart) {
                timestamps.pollFirst();
            }
            if (timestamps.size() < maxRequests) {
                timestamps.addLast(now);
                return true;
            }
            return false;
        }

        public synchronized long retryAfterSeconds() {
            long now = System.currentTimeMillis();
            if (timestamps.isEmpty()) {
                return 1;
            }
            long oldest = timestamps.peekFirst();
            long retryAfterMs = (oldest + windowMillis) - now;
            return Math.max(1, retryAfterMs / 1000);
        }
    }
}
