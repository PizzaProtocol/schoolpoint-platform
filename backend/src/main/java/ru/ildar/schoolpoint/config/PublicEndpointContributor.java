package ru.ildar.schoolpoint.config;

import org.springframework.security.web.util.matcher.RequestMatcher;

import java.util.List;

@FunctionalInterface
public interface PublicEndpointContributor {

    List<RequestMatcher> getPublicMatchers();
}
