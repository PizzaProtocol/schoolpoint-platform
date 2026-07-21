package ru.ildar.schoolpoint.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.web.util.matcher.RequestMatcher;

import java.util.function.Consumer;

public interface PublicEndpointMatcher {

    boolean matches(HttpServletRequest request);

    RequestMatcher[] getPublicMatchers();

    void applyPermitAll(Consumer<RequestMatcher> registrar);
}
