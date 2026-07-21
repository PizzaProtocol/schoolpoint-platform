package ru.ildar.schoolpoint.developer.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.filter.OncePerRequestFilter;
import ru.ildar.schoolpoint.auth.filter.JwtAuthenticationFilter;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.config.CustomAccessDeniedHandler;
import ru.ildar.schoolpoint.config.CustomAuthenticationEntryPoint;
import ru.ildar.schoolpoint.developer.annotation.DevelopmentComponent;
import ru.ildar.schoolpoint.developer.security.DeveloperAuthorizationManager;

import java.io.IOException;
import java.util.function.Supplier;

@DevelopmentComponent
@Configuration
public class DeveloperSecurityConfiguration {

    private static final Logger log = LoggerFactory.getLogger(DeveloperSecurityConfiguration.class);

    private static final String BEARER_PREFIX = "Bearer ";

    private final DeveloperAuthorizationManager devAuthManager;

    public DeveloperSecurityConfiguration(DeveloperAuthorizationManager devAuthManager) {
        this.devAuthManager = devAuthManager;
    }

    @Bean
    @Order(1)
    public SecurityFilterChain developerFilterChain(
            HttpSecurity http,
            JwtAuthenticationFilter jwtAuthenticationFilter,
            CorsConfigurationSource corsConfigurationSource,
            CustomAuthenticationEntryPoint authenticationEntryPoint,
            CustomAccessDeniedHandler accessDeniedHandler
    ) throws Exception {
        log.info("[DEV_SECURITY] Initializing Developer SecurityFilterChain");

        http.securityMatcher("/api/dev/**")
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    AntPathRequestMatcher.antMatcher(HttpMethod.POST, "/api/dev/session/enable"),
                    AntPathRequestMatcher.antMatcher(HttpMethod.GET, "/api/dev/session")
                ).access(systemAdminOnly())
                .anyRequest().access(devAuthManager)
            )
            .exceptionHandling(e -> e
                .authenticationEntryPoint(authenticationEntryPoint)
                .accessDeniedHandler(accessDeniedHandler)
            )
            .addFilterBefore(jwtAuthenticationFilter, AnonymousAuthenticationFilter.class)
            .addFilterBefore(requireBearerTokenFilter(), JwtAuthenticationFilter.class);

        log.info("[DEV_SECURITY] Developer SecurityFilterChain configured");
        return http.build();
    }

    /**
     * Фильтр, требующий наличие Bearer-токена для всех запросов к /api/dev/**.
     * <p>
     * Если токен отсутствует, выбрасывает {@link AuthenticationCredentialsNotFoundException},
     * который перехватывается {@link org.springframework.security.web.access.ExceptionTranslationFilter}
     * и преобразуется в HTTP 401 Unauthorized через {@link CustomAuthenticationEntryPoint}.
     * <p>
     * Это гарантирует, что отсутствие JWT даёт 401, а не 403.
     */
    private static OncePerRequestFilter requireBearerTokenFilter() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request,
                                             HttpServletResponse response,
                                             FilterChain chain) throws ServletException, IOException {
                String authHeader = request.getHeader("Authorization");
                if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
                    throw new AuthenticationCredentialsNotFoundException("Bearer token required");
                }
                chain.doFilter(request, response);
            }
        };
    }

    private static AuthorizationManager<RequestAuthorizationContext> systemAdminOnly() {
        return new AuthorizationManager<>() {
            @Override
            public AuthorizationDecision check(Supplier<Authentication> authentication,
                                                RequestAuthorizationContext context) {
                Authentication auth = authentication.get();
                if (auth.getPrincipal() instanceof CurrentUser cu) {
                    return new AuthorizationDecision(cu.roles().contains("SYSTEM_ADMIN"));
                }
                return new AuthorizationDecision(false);
            }

            @Override
            public String toString() {
                return "SystemAdminOnlyAuthorizationManager";
            }
        };
    }
}
