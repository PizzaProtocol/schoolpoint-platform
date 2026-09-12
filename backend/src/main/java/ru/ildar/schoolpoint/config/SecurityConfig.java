package ru.ildar.schoolpoint.config;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authorization.AuthenticatedAuthorizationManager;
import org.springframework.security.authorization.AuthorizationManagers;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.ForwardedHeaderFilter;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.auth.filter.JwtAuthenticationFilter;
import ru.ildar.schoolpoint.auth.security.MustChangeAuthorizationManager;

import java.security.SecureRandom;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true, proxyTargetClass = true)
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);

    private final CustomAuthenticationEntryPoint customAuthenticationEntryPoint;
    private final CustomAccessDeniedHandler customAccessDeniedHandler;
    private final MustChangeAuthorizationManager mustChangeAuthorizationManager;
    private final PublicEndpointMatcher publicEndpointMatcher;
    private final CorsProperties corsProperties;

    public SecurityConfig(CustomAuthenticationEntryPoint customAuthenticationEntryPoint,
                          CustomAccessDeniedHandler customAccessDeniedHandler,
                          MustChangeAuthorizationManager mustChangeAuthorizationManager,
                          PublicEndpointMatcher publicEndpointMatcher,
                          CorsProperties corsProperties) {
        this.customAuthenticationEntryPoint = customAuthenticationEntryPoint;
        this.customAccessDeniedHandler = customAccessDeniedHandler;
        this.mustChangeAuthorizationManager = mustChangeAuthorizationManager;
        this.publicEndpointMatcher = publicEndpointMatcher;
        this.corsProperties = corsProperties;
    }

    @PostConstruct
    void logCorsConfig() {
        log.info("[CORS_DEBUG] allowedOrigins size = {}", corsProperties.allowedOrigins().size());
        for (int i = 0; i < corsProperties.allowedOrigins().size(); i++) {
            log.info("[CORS_DEBUG] allowedOrigins[{}] = '{}'", i, corsProperties.allowedOrigins().get(i));
        }
    }

    @Bean
    public JwtAuthenticationFilter jwtAuthenticationFilter(AuthenticationManager authenticationManager,
                                                           PublicEndpointMatcher publicEndpointMatcher,
                                                           AuditFailureHandler auditFailureHandler) {
        return new JwtAuthenticationFilter(authenticationManager, publicEndpointMatcher, auditFailureHandler);
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthenticationFilter jwtAuthenticationFilter) throws Exception {
        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> {
                publicEndpointMatcher.applyPermitAll(m -> auth.requestMatchers(m).permitAll());

                auth.requestMatchers("/api/v1/identity/**", "/api/v1/auth/**", "/api/v1/courses/**")
                   .access(AuthorizationManagers.allOf(
                        AuthenticatedAuthorizationManager.authenticated(),
                        mustChangeAuthorizationManager
                   ));

                auth.anyRequest().access(AuthorizationManagers.allOf(
                        AuthenticatedAuthorizationManager.authenticated(),
                        mustChangeAuthorizationManager
                   ));
            })
            .exceptionHandling(exception -> exception
                .authenticationEntryPoint(customAuthenticationEntryPoint)
                .accessDeniedHandler(customAccessDeniedHandler)
            )
            .addFilterBefore(jwtAuthenticationFilter, AnonymousAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(corsProperties.allowedOrigins());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public ForwardedHeaderFilter forwardedHeaderFilter() {
        return new ForwardedHeaderFilter();
    }

    @Bean
    public SecureRandom secureRandom() {
        return new SecureRandom();
    }

    @Bean
    public ru.ildar.schoolpoint.auth.security.RoleAuthorityConverter roleAuthorityConverter(
            ru.ildar.schoolpoint.authorization.permission.service.PermissionService permissionService) {
        return new ru.ildar.schoolpoint.auth.security.RoleAuthorityConverter(permissionService);
    }
}
