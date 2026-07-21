package ru.ildar.schoolpoint.common.ratelimit;

import jakarta.servlet.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.RateLimitExceededException;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Servlet filter applying rate limits to invitation endpoints.
 *
 * <p>This is a <b>single-instance</b> rate limiter using in-memory sliding windows.
 * For horizontally-scaled deployments, replace with a Redis-backed implementation
 * (Bucket4j + Redis) and remove this class.
 *
 * <p>Rate-limited paths:
 * <ul>
 *   <li>{@code GET /{token}} — 30 requests/minute per IP</li>
 *   <li>{@code POST /{token}/accept} — 10 requests/minute per IP</li>
 *   <li>{@code POST /{token}/decline} — 10 requests/minute per IP</li>
 * </ul>
 *
 * <p>When exceeded, throws {@link RateLimitExceededException} which is handled
 * by {@link ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler} and
 * returns HTTP 429 with a {@code Retry-After} header.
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

    private final ConcurrentMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        HttpServletRequest req = (HttpServletRequest) request;
        String path = req.getRequestURI();
        String method = req.getMethod();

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
            throw new RateLimitExceededException(
                "Too many requests. Try again in " + bucket.retryAfterSeconds() + " seconds.",
                bucket.retryAfterSeconds()
            );
        }

        chain.doFilter(request, response);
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