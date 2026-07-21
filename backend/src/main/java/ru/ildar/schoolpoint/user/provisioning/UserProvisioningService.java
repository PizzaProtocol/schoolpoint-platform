package ru.ildar.schoolpoint.user.provisioning;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;
import ru.ildar.schoolpoint.auth.service.PasswordPolicyValidator;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.identity.UserIdentityNormalizer;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.UserCreator;

import java.util.Objects;

@Service
@Slf4j
public class UserProvisioningService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserCreator userCreator;
    private final Audit audit;
    private final PasswordPolicyValidator passwordPolicyValidator;

    public UserProvisioningService(UserRepository userRepository,
                                    PasswordEncoder passwordEncoder,
                                    UserCreator userCreator,
                                    Audit audit,
                                    PasswordPolicyValidator passwordPolicyValidator) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.userCreator = userCreator;
        this.audit = audit;
        this.passwordPolicyValidator = passwordPolicyValidator;
    }

    @Transactional
    public UserDetailsResponse createUser(CreateUserByAdminRequest request, Long actorId, String actorUsername) {
        Objects.requireNonNull(actorId, "actorId must not be null");
        RoleCode targetRole = Objects.requireNonNull(request.roleCode(), "roleCode must not be null");

        if (!UserProvisioningPolicy.isProvisionable(targetRole)) {
            throw new BusinessException(
                "Role " + targetRole + " cannot be created through administrative provisioning"
            );
        }

        log.info("USER_PROVISIONING_CREATE: username={}, role={}, policy={}",
                request.username(), request.roleCode(), "ProvisioningCreationPolicy");

        passwordPolicyValidator.validate(request.password());

        String normalizedEmail = normalizeEmail(request.email());
        String normalizedUsername = normalizeUsername(request.username());
        validateUniqueness(normalizedEmail, normalizedUsername);

        String passwordHash = passwordEncoder.encode(request.password());

        UserCreationSpec spec = new UserCreationSpec(
            normalizedUsername,
            normalizedEmail,
            passwordHash,
            request.displayName(),
            null,
            null
        );
        UserCreationPolicy policy = UserCreationPolicy.provisioning();

        UserEntity savedUser = userCreator.create(spec, policy, targetRole);

        audit.record()
            .custom(AuditEventType.USER_CREATED_BY_ADMIN, "USER", savedUser.getId().toString(), savedUser.getUsername(),
                    UserManagementDetails.created(savedUser.getId(), savedUser.getUsername()))
            .commit();

        return toDetails(savedUser);
    }

    /*
     * TODO:
     * Extract user identity validation into a dedicated
     * UserIdentityValidator component responsible for:
     *
     * - email normalization
     * - username normalization
     * - uniqueness checks
     * - consistent DuplicateException messages
     *
     * Currently duplicated in:
     *   - IdentityService
     *   - SystemAdminManagementService
     *   - UserProvisioningService
     */
    private void validateUniqueness(String email, String username) {
        if (email != null && !email.isBlank()) {
            if (userRepository.existsByEmailIgnoreCase(email)) {
                throw new DuplicateException("Email is already in use");
            }
        }
        if (username != null && !username.isBlank()) {
            if (userRepository.existsByUsernameIgnoreCase(username)) {
                throw new DuplicateException("Username is already in use");
            }
        }
    }

    private static String normalizeEmail(String email) {
        return UserIdentityNormalizer.normalizeEmail(email);
    }

    private static String normalizeUsername(String username) {
        return UserIdentityNormalizer.normalizeUsername(username);
    }

    /*
     * Role is assigned by UserCreator before persistence and is
     * already attached to the UserEntity instance returned here.
     *
     * The domain invariant guarantees that every persisted user
     * has exactly one role (role_id NOT NULL).
     */
    private static UserDetailsResponse toDetails(UserEntity user) {
        return new UserDetailsResponse(
            user.getId(),
            user.getEmail(),
            user.getDisplayName(),
            user.getUsername(),
            user.getRole().getCode(),
            user.getStatus(),
            user.isEmailVerified(),
            user.getEmailVerifiedAt(),
            user.isMustChangePassword(),
            user.getCreatedAt(),
            user.getUpdatedAt(),
            user.getLastLoginAt(),
            user.getFirstName(),
            user.getLastName()
        );
    }
}
