package ru.ildar.schoolpoint.common.config;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@RequiredArgsConstructor
public class ActiveProfileValidator implements ApplicationRunner {

    private final Environment environment;

    @Override
    public void run(ApplicationArguments args) {
        String[] activeProfiles = environment.getActiveProfiles();
        if (activeProfiles != null && activeProfiles.length > 0) {
            return;
        }

        throw new IllegalStateException("""
            CONFIGURATION ERROR: No active Spring profile.

            The application requires one of the following profiles:

              local      — local development (H2, debug logging)
              dev        — shared development/staging environment
              stage      — pre-production validation
              prod       — production

            How to set:

              IntelliJ: -Dspring.profiles.active=local
              Terminal: SPRING_PROFILES_ACTIVE=local
              Docker:   -e SPRING_PROFILES_ACTIVE=prod

            Example:
              java -Dspring.profiles.active=local -jar app.jar
            """);
    }
}
