package ru.ildar.schoolpoint.auth.service;

import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.identity.InvalidIdentifierException;
import ru.ildar.schoolpoint.user.identity.LoginIdentifier;
import ru.ildar.schoolpoint.user.identity.LoginIdentifierResolver;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;

/**
 * Loads users for Spring Security authentication using a multi-identifier
 * (email or username) login resolved by {@link LoginIdentifierResolver}.
 *
 * <p><b>Principal contract:</b> the {@link UserDetails#getUsername()} returned
 * here is the immutable internal user id as a string, NOT the email or
 * username. Spring Security treats {@code getUsername()} as the canonical
 * principal identity; using a mutable identifier there would couple
 * authentication identity to a mutable field. The original login identifier
 * is only consumed during the password-check step inside the
 * {@link org.springframework.security.authentication.AuthenticationManager}
 * and is not propagated past this service.
 *
 * <p><b>Lifecycle:</b> deleted users are excluded at this layer via
 * {@code findNonDeletedBy*} so that they are indistinguishable from
 * non-existent users at authentication time. Non-{@link
 * ru.ildar.schoolpoint.user.entity.UserStatus#ACTIVE} statuses (BLOCKED,
 * PENDING_EMAIL_VERIFICATION) are still loaded; the lifecycle validator
 * decides on the appropriate error.
 */
@Service
public class UserDetailsServiceImpl implements UserDetailsService {

    private final UserRepository userRepository;
    private final LoginIdentifierResolver loginIdentifierResolver;

    public UserDetailsServiceImpl(UserRepository userRepository,
                                  LoginIdentifierResolver loginIdentifierResolver) {
        this.userRepository = userRepository;
        this.loginIdentifierResolver = loginIdentifierResolver;
    }

    @Override
    public UserDetails loadUserByUsername(String rawIdentifier) throws UsernameNotFoundException {
        final LoginIdentifier identifier;
        try {
            identifier = loginIdentifierResolver.resolve(rawIdentifier);
        } catch (InvalidIdentifierException e) {
            // Malformed identifier -> generic "not found" to avoid leaking
            // which identifier shape the system expects.
            throw new UsernameNotFoundException("User not found");
        }

        UserEntity user = switch (identifier.type()) {
            case EMAIL -> userRepository.findNonDeletedByEmail(identifier.value())
                    .orElseThrow(() -> new UsernameNotFoundException("User not found"));
            case USERNAME -> userRepository.findNonDeletedByUsername(identifier.value())
                    .orElseThrow(() -> new UsernameNotFoundException("User not found"));
            case FUTURE_PHONE -> throw new UsernameNotFoundException("Phone authentication not enabled");
        };

        return User.builder()
                .username(String.valueOf(user.getId()))
                .password(user.getPasswordHash())
                .authorities(List.of())
                .build();
    }
}
