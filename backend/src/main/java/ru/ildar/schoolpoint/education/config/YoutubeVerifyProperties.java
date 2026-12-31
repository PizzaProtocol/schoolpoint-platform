package ru.ildar.schoolpoint.education.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Конфигурация прокси проверки видео YouTube (YT-3).
 * <p>
 * API-ключ YouTube Data API v3 хранится только на сервере и никогда не
 * передаётся в браузер. Все остальные настройки — таймауты, кэш и rate-limit.
 */
@ConfigurationProperties(prefix = "app.youtube.verify")
public class YoutubeVerifyProperties {

    /** YouTube Data API v3 ключ (серверный, env YOUTUBE_API_KEY). Пусто — только oEmbed-фолбэк. */
    private String apiKey = "";

    /** Базовый URL YouTube Data API v3. */
    private String dataApiBaseUrl = "https://www.googleapis.com/youtube/v3";

    /** Базовый URL oEmbed. */
    private String oembedBaseUrl = "https://www.youtube.com/oembed";

    /** Жёсткий таймаут на исходящий запрос к YouTube Data API и oEmbed (мс). */
    private int requestTimeoutMs = 4000;

    /** TTL успешных ответов в кэше (минут). */
    private int successCacheTtlMinutes = 10;

    /** TTL негативных/ошибочных ответов в кэше (минут). */
    private int negativeCacheTtlMinutes = 5;

    /** Максимальный размер кэша (количество записей по videoId). */
    private int cacheMaximumSize = 10_000;

    /** Rate-limit: запросов в минуту на IP/пользователя для GET /api/youtube/verify. */
    private int rateLimitPerMinute = 30;

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getDataApiBaseUrl() {
        return dataApiBaseUrl;
    }

    public void setDataApiBaseUrl(String dataApiBaseUrl) {
        this.dataApiBaseUrl = dataApiBaseUrl;
    }

    public String getOembedBaseUrl() {
        return oembedBaseUrl;
    }

    public void setOembedBaseUrl(String oembedBaseUrl) {
        this.oembedBaseUrl = oembedBaseUrl;
    }

    public int getRequestTimeoutMs() {
        return requestTimeoutMs;
    }

    public void setRequestTimeoutMs(int requestTimeoutMs) {
        this.requestTimeoutMs = requestTimeoutMs;
    }

    public int getSuccessCacheTtlMinutes() {
        return successCacheTtlMinutes;
    }

    public void setSuccessCacheTtlMinutes(int successCacheTtlMinutes) {
        this.successCacheTtlMinutes = successCacheTtlMinutes;
    }

    public int getNegativeCacheTtlMinutes() {
        return negativeCacheTtlMinutes;
    }

    public void setNegativeCacheTtlMinutes(int negativeCacheTtlMinutes) {
        this.negativeCacheTtlMinutes = negativeCacheTtlMinutes;
    }

    public int getCacheMaximumSize() {
        return cacheMaximumSize;
    }

    public void setCacheMaximumSize(int cacheMaximumSize) {
        this.cacheMaximumSize = cacheMaximumSize;
    }

    public int getRateLimitPerMinute() {
        return rateLimitPerMinute;
    }

    public void setRateLimitPerMinute(int rateLimitPerMinute) {
        this.rateLimitPerMinute = rateLimitPerMinute;
    }

    public boolean hasApiKey() {
        return apiKey != null && !apiKey.isBlank();
    }
}
