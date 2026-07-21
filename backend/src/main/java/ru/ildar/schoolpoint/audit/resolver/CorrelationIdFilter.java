package ru.ildar.schoolpoint.audit.resolver;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationIdFilter extends OncePerRequestFilter {

    private static final int MAX_LENGTH = 128;
    private static final Pattern VALID_PATTERN = Pattern.compile("^[a-zA-Z0-9\\-_:]{1,128}$");

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String cid = request.getHeader("X-Correlation-Id");

        if (cid == null || cid.isBlank() || !VALID_PATTERN.matcher(cid).matches()) {
            cid = UUID.randomUUID().toString();
        }

        if (cid.length() > MAX_LENGTH) {
            cid = cid.substring(0, MAX_LENGTH);
        }

        MDC.put("correlationId", cid);
        response.setHeader("X-Correlation-Id", cid);

        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("correlationId");
        }
    }
}
