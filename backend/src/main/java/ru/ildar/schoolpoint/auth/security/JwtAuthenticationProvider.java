package ru.ildar.schoolpoint.auth.security;

import io.jsonwebtoken.JwtException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.dto.JwtClaims;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.UnauthorizedException;
import ru.ildar.schoolpoint.config.JwtService;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;

/**
 * Spring Security AuthenticationProvider for JWT authentication.
 *
 * <p>Validates JWT, loads user, validates account status and token version,
 * converts role to authorities, and returns authenticated token.
 *
 * <p><b>Stateless consistency:</b> Authentication captures user state snapshot
 * at request time. Changes during request execution take effect on next request.
 */
@Component
public class JwtAuthenticationProvider implements AuthenticationProvider {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationProvider.class);

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final AccountStatusValidator accountStatusValidator;
    private final RoleAuthorityConverter roleAuthorityConverter;

    public JwtAuthenticationProvider(JwtService jwtService,
            UserRepository userRepository,
            AccountStatusValidator accountStatusValidator,
            RoleAuthorityConverter roleAuthorityConverter) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.accountStatusValidator = accountStatusValidator;
        this.roleAuthorityConverter = roleAuthorityConverter;
    }

    @Override
    public Authentication authenticate(Authentication authentication) throws AuthenticationException {
        if (!(authentication instanceof JwtAuthenticationToken jwtAuth)) {
            return null;
        }

        String jwt = jwtAuth.getJwtToken();

        log.debug("[SECURITY_AUDIT] JWT provider authenticate called - token present: {}", jwt != null && !jwt.isBlank());

        if (jwt == null || jwt.isBlank()) {
            log.debug("[SECURITY_AUDIT] JWT provider - token is null or blank");
            throw new JwtAuthenticationException("Authentication failed");
        }

        try {
            log.debug("[SECURITY_AUDIT] JWT provider - parsing token");
            JwtClaims claims = parseJwt(jwt);
            log.debug("[SECURITY_AUDIT] JWT provider - token parsed, userId: {}, tokenVersion: {}", claims.userId(), claims.tokenVersion());

            log.debug("[SECURITY_AUDIT] JWT provider - loading user with RBAC");
            UserEntity user = loadUserWithRbac(claims.userId());
            log.debug("[SECURITY_AUDIT] JWT provider - user loaded: {}, current tokenVersion: {}", user.getUsername(), user.getTokenVersion());

            validateAccountStatus(user);
            log.debug("[SECURITY_AUDIT] JWT provider - account status validated");

            validateTokenVersion(user, claims.tokenVersion());
            log.debug("[SECURITY_AUDIT] JWT provider - token version validated");

            CurrentUser currentUser = buildPrincipal(user);
            List<SimpleGrantedAuthority> authorities = roleAuthorityConverter.toAuthorities(user);

            log.debug("[SECURITY_AUDIT] JWT provider - authentication successful for user: {}", user.getUsername());
            return new JwtAuthenticationToken(currentUser, jwt, authorities);

        } catch (UnauthorizedException e) {
            log.debug("[SECURITY_AUDIT] JWT provider - authentication failed: {}", e.getMessage());
            throw new JwtAuthenticationException("Authentication failed", e);
        }
    }

    @Override
    public boolean supports(Class<?> authentication) {
        return JwtAuthenticationToken.class.isAssignableFrom(authentication);
    }

    private JwtClaims parseJwt(String jwt) {
        try {
            return jwtService.extractClaims(jwt);
        } catch (JwtException | IllegalArgumentException e) {
            throw new JwtAuthenticationException("Authentication failed");
        }
    }

    private UserEntity loadUserWithRbac(Long userId) {
        if (userId == null) {
            throw new JwtAuthenticationException("Authentication failed");
        }
        return userRepository.findByIdWithRole(userId)
                .orElseThrow(() -> new JwtAuthenticationException("Authentication failed"));
    }

    private void validateAccountStatus(UserEntity user) {
        accountStatusValidator.validateActive(user);
    }

    private void validateTokenVersion(UserEntity user, Long jwtTokenVersion) {
        Long currentVersion = user.getTokenVersion();
        if (currentVersion == null || !currentVersion.equals(jwtTokenVersion)) {
            throw new JwtAuthenticationException("Token has been invalidated due to password change");
        }
    }

    private CurrentUser buildPrincipal(UserEntity user) {
        String code = user.getRole() != null && user.getRole().getCode() != null
            ? user.getRole().getCode().name() : null;
        List<String> roles = code != null ? List.of(code) : List.of();
        return new CurrentUser(user.getId(), user.getUsername(), user.isMustChangePassword(),
            user.getDisplayName(), roles, user.getTenantId());
    }
}
