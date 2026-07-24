package ru.ildar.schoolpoint.user.service;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.auth.service.CredentialSecurityPolicyService;
import ru.ildar.schoolpoint.auth.service.PasswordPolicyValidator;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.dto.ChangePasswordRequest;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.exception.UserNotFoundException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Instant;

@Service
public class AccountCredentialsService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordPolicyValidator passwordPolicyValidator;
    private final CredentialSecurityPolicyService credentialSecurityPolicyService;
    private final Audit audit;

    public AccountCredentialsService(UserRepository userRepository,
                                     PasswordEncoder passwordEncoder,
                                     PasswordPolicyValidator passwordPolicyValidator,
                                     CredentialSecurityPolicyService credentialSecurityPolicyService,
                                     Audit audit) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordPolicyValidator = passwordPolicyValidator;
        this.credentialSecurityPolicyService = credentialSecurityPolicyService;
        this.audit = audit;
    }

    @Transactional
    public void changePassword(CurrentUser currentUser, ChangePasswordRequest request) {
        UserEntity user = userRepository.findActiveById(currentUser.userId())
                .orElseThrow(() -> new UserNotFoundException("Active user not found"));

        // Centralized credential policy check.
        // validateCredentialAccessForPasswordChange allows mustChangePassword=true
        // (password change is the resolution path) but still enforces emailVerified.
        credentialSecurityPolicyService.validateCredentialAccessForPasswordChange(user);

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessException("Current password is incorrect");
        }

        passwordPolicyValidator.validate(request.newPassword());

        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessException("New password must differ from the current password");
        }

        user.updatePassword(passwordEncoder.encode(request.newPassword()), Instant.now());

        audit.record()
            .custom(AuditEventType.PASSWORD_CHANGED, "USER", String.valueOf(currentUser.userId()), currentUser.username(),
                    ContentDetails.updated("USER", String.valueOf(currentUser.userId()), currentUser.username()))
            .by(currentUser.userId(), currentUser.username(), currentUser.displayName(), currentUser.roles())
            .commit();
    }
}
