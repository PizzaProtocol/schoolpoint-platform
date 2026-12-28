package ru.ildar.schoolpoint.common.detector;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Server-side configuration for the detector proxy.
 * Secrets (API key) never leave the backend; the browser talks only to this proxy.
 */
@ConfigurationProperties(prefix = "app.detector")
public class DetectorProxyProperties {

    /** Detector service base URL (server-side env DETECTOR_BASE_URL). */
    private String baseUrl = "http://localhost:8000";

    /** Shared secret sent upstream as X-API-Key (server-side env DETECTOR_API_KEY). */
    private String apiKey = "";

    /** Connect timeout for upstream requests (ms). */
    private int connectTimeoutMs = 3_000;

    /** Read timeout for upstream requests (ms), above detector's 30s computation timeout. */
    private int readTimeoutMs = 40_000;

    /** Maximum accepted upload size (bytes), default 50 MB. */
    private long maxFileBytes = 50L * 1024 * 1024;

    /** Per-IP requests per minute on proxy endpoints. */
    private int rateLimitPerMinute = 30;

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public int getConnectTimeoutMs() {
        return connectTimeoutMs;
    }

    public void setConnectTimeoutMs(int connectTimeoutMs) {
        this.connectTimeoutMs = connectTimeoutMs;
    }

    public int getReadTimeoutMs() {
        return readTimeoutMs;
    }

    public void setReadTimeoutMs(int readTimeoutMs) {
        this.readTimeoutMs = readTimeoutMs;
    }

    public long getMaxFileBytes() {
        return maxFileBytes;
    }

    public void setMaxFileBytes(long maxFileBytes) {
        this.maxFileBytes = maxFileBytes;
    }

    public int getRateLimitPerMinute() {
        return rateLimitPerMinute;
    }

    public void setRateLimitPerMinute(int rateLimitPerMinute) {
        this.rateLimitPerMinute = rateLimitPerMinute;
    }
}
