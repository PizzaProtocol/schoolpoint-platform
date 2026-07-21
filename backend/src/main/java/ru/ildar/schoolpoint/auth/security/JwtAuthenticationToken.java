package ru.ildar.schoolpoint.auth.security;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;

import java.util.Collection;

/**
 * Authentication token for JWT-based authentication.
 *
 * <p>Unauthenticated constructor carries raw JWT string as credentials.
 * Authenticated constructor carries resolved principal and authorities.
 *
 * <p>Custom token is necessary because Spring Security has no standard token
 * for simple JWT authentication (BearerTokenAuthenticationToken requires OAuth2 Resource Server).
 */
public class JwtAuthenticationToken extends AbstractAuthenticationToken {

    private final Object principal;
    private final String jwtToken;

    public JwtAuthenticationToken(String jwtToken) {
        super(null);
        this.principal = null;
        this.jwtToken = jwtToken;
        setAuthenticated(false);
    }

    public JwtAuthenticationToken(Object principal, String jwtToken, Collection<? extends GrantedAuthority> authorities) {
        super(authorities);
        this.principal = principal;
        this.jwtToken = jwtToken;
        super.setAuthenticated(true);
    }

    @Override
    public Object getCredentials() {
        return jwtToken;
    }

    @Override
    public Object getPrincipal() {
        return this.principal;
    }

    public String getJwtToken() {
        return jwtToken;
    }
}
