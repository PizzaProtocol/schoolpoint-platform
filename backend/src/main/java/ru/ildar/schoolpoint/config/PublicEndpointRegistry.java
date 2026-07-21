package ru.ildar.schoolpoint.config;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

@Component
public class PublicEndpointRegistry implements PublicEndpointMatcher {

    private static final Logger log = LoggerFactory.getLogger(PublicEndpointRegistry.class);

    private final List<RequestMatcher> publicMatchers;

    PublicEndpointRegistry(SwaggerProperties swaggerProperties,
                           List<PublicEndpointContributor> contributors) {
        List<RequestMatcher> matchers = new ArrayList<>();

        // Auth
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.LOGIN));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.LOGIN_ALT));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.VERIFY_EMAIL));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.VERIFY_EMAIL_ALT));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.PASSWORD_RESET));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.PASSWORD_RESET_ALT));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.SET_PASSWORD));

        // Onboarding
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.STUDENT_REGISTER));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.INVITATION_TOKEN));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.INVITATION_ACCEPT));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.INVITATION_DECLINE));

        // Setup
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.SETUP_STATUS));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.SETUP_INITIAL_ADMIN));

        // Account
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.EMAIL_CONFIRM));

        // Admin
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.ADMIN_DIAGNOSTIC));

        // Actuator
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.ACTUATOR_MAIL));
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.ACTUATOR_HEALTH));

        // CORS preflight
        matchers.add(new AntPathRequestMatcher(ApiEndpoints.ALL_PATHS, HttpMethod.OPTIONS.name()));

        // Swagger / OpenAPI (conditional)
        if (swaggerProperties.enabled()) {
            matchers.add(new AntPathRequestMatcher(ApiEndpoints.SWAGGER_UI));
            matchers.add(new AntPathRequestMatcher(ApiEndpoints.API_DOCS));
            matchers.add(new AntPathRequestMatcher(ApiEndpoints.API_DOCS_YAML));
            matchers.add(new AntPathRequestMatcher(ApiEndpoints.SWAGGER_HTML));
        }

        // Module-contributed public endpoints (Open/Closed Principle)
        for (PublicEndpointContributor contributor : contributors) {
            matchers.addAll(contributor.getPublicMatchers());
        }

        this.publicMatchers = List.copyOf(matchers);

        log.info("Swagger enabled: {}", swaggerProperties.enabled());
        log.info("Loaded {} public endpoints", publicMatchers.size());
    }

    @Override
    public RequestMatcher[] getPublicMatchers() {
        return publicMatchers.toArray(RequestMatcher[]::new);
    }

    @Override
    public boolean matches(HttpServletRequest request) {
        for (RequestMatcher matcher : publicMatchers) {
            if (matcher.matches(request)) {
                return true;
            }
        }
        return false;
    }

    @Override
    public void applyPermitAll(Consumer<RequestMatcher> registrar) {
        for (RequestMatcher matcher : publicMatchers) {
            registrar.accept(matcher);
        }
    }
}
