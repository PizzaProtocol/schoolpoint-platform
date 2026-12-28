package ru.ildar.schoolpoint.common.ratelimit;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Servlet filter applying in-memory sliding-window rate limits.
 *
 * <p>This is a <b>single-instance</b> rate limiter. For horizontally-scaled
 * deployments replace it with a Redis-backed implementation.
 *
 * <p>Rate-limited paths:
 * <ul>
 *   <li>Invitation token endpoints (existing limits)</li>
 *   <li>Detector proxy {@code /api/detect-fields} and {@code /api/detect-text}
 *       — configurable per IP via {@code app.detector.rate-limit-per-minute}</li>
 * </ul>
 * When exceeded, HTTP 429 is written directly with a {@code Retry-After} header.
 */
@Component
@Order(1)
public class RateLimitingFilter implements Filter {

    private static final int DETAILS_LIMIT = 30;
    private static final int ACTION_LIMIT = 10;
    private static final int WINDOW_SECONDS = 60;

    private static final String PATH_PREFIX = "/api/v1/onboarding/invitations/";
    private static final String ACCEPT_SUFFIX = "/accept";
    private static final String DECLINE_SUFFIX = "/decline";
    private static final Set<String> DETECTOR_PATHS = Set.of(
            "/api/detect-fields",
            "/api/detect-text"
    );

    private final ConcurrentMap<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final int detectorRateLimitPerMinute;

    public RateLimitingFilter(
            @Value("${app.detector.rate-limit-per-minute:30}") int detectorRateLimitPerMinute) {
        this.detectorRateLimitPerMinute = Math.max(1, detectorRateLimitPerMinute);
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        HttpServletRequest req = (HttpServletRequest) request;
        HttpServletResponse res = (HttpServletResponse) response;
        String path = req.getRequestURI();
        String method = req.getMethod();

        if (DETECTOR_PATHS.contains(path)) {
            String key = "detector:" + clientIp(req);
            Bucket bucket = buckets.computeIfAbsent(
                    key, k -> new Bucket(detectorRateLimitPerMinute, WINDOW_SECONDS * 1000L));
            if (!bucket.tryConsume()) {
                writeRateLimitResponse(res, bucket.retryAfterSeconds(),
                        "Too many document recognition requests. Please try again later.");
                return;
            }
            chain.doFilter(request, response);
            return;
        }

        if (!path.startsWith(PATH_PREFIX)) {
            chain.doFilter(request, response);
            return;
        }

        // Admin-only POST / and GET / (list) are not rate-limited
        if (path.equals(PATH_PREFIX) || path.equals("/api/v1/onboarding/invitations")) {
            chain.doFilter(request, response);
            return;
        }

        boolean isAction = path.endsWith(ACCEPT_SUFFIX) || path.endsWith(DECLINE_SUFFIX);
        int limit = isAction ? ACTION_LIMIT : DETAILS_LIMIT;
        String key = "invitation:" + (isAction ? "action:" : "details:") + clientIp(req);

        Bucket bucket = buckets.computeIfAbsent(key, k -> new Bucket(limit, WINDOW_SECONDS * 1000L));

        if (!bucket.tryConsume()) {
            writeRateLimitResponse(res, bucket.retryAfterSeconds(),
                    "Too many requests. Please try again later.");
            return;
        }

        chain.doFilter(request, response);
    }

    private static void writeRateLimitResponse(HttpServletResponse response, long retryAfterSeconds,
                                               String message) throws IOException {
        response.setStatus(429);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
        response.getWriter().write("{\"message\":\"" + message + "\",\"code\":\"RATE_LIMITED\"}");
    }

    private static String clientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String xri = request.getHeader("X-Real-IP");
        if (xri != null && !xri.isBlank()) {
            return xri.trim();
        }
        return request.getRemoteAddr();
    }

    private static class Bucket {
        final long maxRequests;
        final long windowMillis;
        long count;
        long windowStart;

        Bucket(long maxRequests, long windowMillis) {
            this.maxRequests = maxRequests;
            this.windowMillis = windowMillis;
            this.windowStart = System.currentTimeMillis();
        }

        synchronized boolean tryConsume() {
            long now = System.currentTimeMillis();
            if (now - windowStart >= windowMillis) {
                count = 0;
                windowStart = now;
            }
            if (count < maxRequests) {
                count++;
                return true;
            }
            return false;
        }

        long retryAfterSeconds() {
            long remaining = windowMillis - (System.currentTimeMillis() - windowStart);
            return Math.max(1, remaining / 1000);
        }
    }
}
