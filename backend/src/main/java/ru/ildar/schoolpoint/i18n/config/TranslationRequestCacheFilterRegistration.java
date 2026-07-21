package ru.ildar.schoolpoint.i18n.config;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;

@Configuration
public class TranslationRequestCacheFilterRegistration {

    @Bean
    FilterRegistrationBean<TranslationRequestCacheFilter> translationRequestCacheFilter(
            RequestTranslationCache requestTranslationCache) {
        FilterRegistrationBean<TranslationRequestCacheFilter> registration =
                new FilterRegistrationBean<>(new TranslationRequestCacheFilter(requestTranslationCache));
        registration.setOrder(Ordered.LOWEST_PRECEDENCE);
        return registration;
    }
}