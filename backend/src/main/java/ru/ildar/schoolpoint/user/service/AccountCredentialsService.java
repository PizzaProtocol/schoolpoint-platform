package ru.ildar.schoolpoint.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.service.CredentialSecurityPolicyService;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.dto.ChangePasswordRequest;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.exception.UserNotFoundException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Service
public class AccountCredentialsService {

    private final UserRepository userRepository;
    private final PasswordService passwordService;
    private final CredentialSecurityPolicyService credentialSecurityPolicyService;

    public AccountCredentialsService(UserRepository userRepository,
                                     PasswordService passwordService,
                                     CredentialSecurityPolicyService credentialSecurityPolicyService) {
        this.userRepository = userRepository;
        this.passwordService = passwordService;
        this.credentialSecurityPolicyService = credentialSecurityPolicyService;
    }

    @Transactional
    public void changePassword(ru.ildar.schoolpoint.auth.model.CurrentUser currentUser, ChangePasswordRequest request) {
        UserEntity user = userRepository.findActiveById(currentUser.userId())
                .orElseThrow(() -> new UserNotFoundException("Active user not found"));

        // Centralized credential policy check.
        // validateCredentialAccessForPasswordChange allows mustChangePassword=true
        // (password change is the resolution path) but still enforces emailVerified.
        credentialSecurityPolicyService.validateCredentialAccessForPasswordChange(user);

        if (!passwordService.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessException("Current password is incorrect");
        }

        if (passwordService.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessException("New password must differ from the current password");
        }

        passwordService.changePasswordByUser(user, request.newPassword(),
                PasswordChangeReason.USER_CHANGE,
                new PasswordChangeActor(currentUser.userId(), currentUser.username()));
    }
}
