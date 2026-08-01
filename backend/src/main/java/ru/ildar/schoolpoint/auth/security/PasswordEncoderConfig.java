package ru.ildar.schoolpoint.auth.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Owns the {@link PasswordEncoder} bean used by the whole application.
 *
 * <p>Deliberately lives inside the password subsystem: the concrete algorithm
 * ({@link BCryptPasswordEncoder}, strength 12) is an implementation detail of
 * the subsystem and must not be referenced from production code elsewhere.
 */
@Configuration
public class PasswordEncoderConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }
}
