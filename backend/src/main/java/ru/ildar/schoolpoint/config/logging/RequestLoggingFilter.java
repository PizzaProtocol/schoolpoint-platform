package ru.ildar.schoolpoint.config.logging;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@Order(Ordered.LOWEST_PRECEDENCE - 1)
public class RequestLoggingFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RequestLoggingFilter.class);

    private static final long SLOW_REQUEST_THRESHOLD_MS = 300;
    private static final long VERY_SLOW_REQUEST_THRESHOLD_MS = 1000;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        long startTime = System.currentTimeMillis();

        try {
            chain.doFilter(request, response);
        } finally {
            long duration = System.currentTimeMillis() - startTime;
            int status = response.getStatus();
            String method = MDC.get(RequestContextEnricher.METHOD);
            String uri = MDC.get(RequestContextEnricher.URI);

            if (duration >= VERY_SLOW_REQUEST_THRESHOLD_MS) {
                log.atWarn()
                    .addMarker(LogMarkers.SLOW)
                    .addMarker(LogMarkers.API)
                    .addKeyValue("event", LogEvent.SLOW_REQUEST)
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", duration)
                    .log("{} {}", method, uri);
            } else if (duration >= SLOW_REQUEST_THRESHOLD_MS) {
                log.atWarn()
                    .addMarker(LogMarkers.SLOW)
                    .addMarker(LogMarkers.API)
                    .addKeyValue("event", LogEvent.SLOW_REQUEST)
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", duration)
                    .log("{} {}", method, uri);
            } else if (status >= 400) {
                log.atWarn()
                    .addMarker(LogMarkers.API)
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", duration)
                    .log("{} {}", method, uri);
            } else {
                log.atInfo()
                    .addMarker(LogMarkers.API)
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", duration)
                    .log("{} {}", method, uri);
            }
        }
    }
}
