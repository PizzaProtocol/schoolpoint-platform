package ru.ildar.schoolpoint.auth.security;

import org.springframework.security.core.AuthenticationException;

/**
 * Authentication exception for JWT authentication failures.
 *
 * <p>Bridges business exceptions (UnauthorizedException) to Spring Security
 * (AuthenticationException). All failure modes map to this single exception
 * to prevent information leakage.
 */
public class JwtAuthenticationException extends AuthenticationException {

    public JwtAuthenticationException(String msg) {
        super(msg);
    }

    public JwtAuthenticationException(String msg, Throwable cause) {
        super(msg, cause);
    }
}
