package ru.ildar.schoolpoint.i18n.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import ru.ildar.schoolpoint.config.ApiEndpoints;

import java.io.IOException;

/**
 * Servlet filter that clears the {@link RequestTranslationCache} after every
 * HTTP request.
 *
 * <p>The {@link RequestTranslationCache} uses a {@link ThreadLocal} to store
 * translations resolved during a single request. Without explicit cleanup the
 * cached entries would survive until the thread is recycled by the container
 * thread pool, causing two problems:
 * <ol>
 *   <li><b>Memory leak</b> — stale entries accumulate per thread.</li>
 *   <li><b>Stale data</b> — a subsequent request handled by the same thread
 *       could see translations from a previous request.</li>
 * </ol>
 *
 * <p>Cleanup is performed in a {@code finally} block to guarantee that the
 * cache is always cleared, even when the request processing throws an
 * unhandled exception.
 *
 * <p><b>Sync-only.</b> This filter relies on the synchronous
 * {@link ThreadLocal} model. If the application moves to async request
 * processing ({@code javax.servlet.AsyncContext} / Spring {@code DeferredResult}),
 * the request may complete on a different thread than the one that started it.
 * In that scenario the {@code finally} block would clear the cache of the
 * <em>container</em> thread, not the <em>processing</em> thread. A switch to
 * async processing requires a redesign of the request-scoped cache mechanism
 * (e.g. replacing {@code ThreadLocal} with {@code RequestContextHolder} or
 * a {@code Mono/Flux} context in the reactive stack).
 *
 * <p>This filter is not a {@code @Component}. It is registered as a
 * {@link org.springframework.boot.web.servlet.FilterRegistrationBean} in
 * {@link TranslationRequestCacheFilterRegistration} so that {@code @WebMvcTest}
 * slices do not pick it up automatically.
 */
public class TranslationRequestCacheFilter extends OncePerRequestFilter {

    private final RequestTranslationCache requestTranslationCache;

    public TranslationRequestCacheFilter(RequestTranslationCache requestTranslationCache) {
        this.requestTranslationCache = requestTranslationCache;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain)
            throws ServletException, IOException {
        try {
            filterChain.doFilter(request, response);
        } finally {
            requestTranslationCache.clear();
        }
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path.startsWith(ApiEndpoints.ACTUATOR_PREFIX)
                || path.startsWith(ApiEndpoints.SWAGGER_PREFIX)
                || path.startsWith(ApiEndpoints.API_DOCS_PREFIX)
                || path.equals(ApiEndpoints.FAVICON)
                || isStaticResource(path);
    }

    private static boolean isStaticResource(String path) {
        return path.matches(".*\\.(css|js|png|jpg|jpeg|gif|ico|svg|woff2?|ttf|eot|map)$");
    }
}