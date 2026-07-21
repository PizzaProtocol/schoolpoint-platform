package ru.ildar.schoolpoint.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserLifecycleService;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Service
public class AccountService {

    private final UserRepository userRepository;
    private final UserLifecycleService userLifecycleService;
    private final Audit audit;

    public AccountService(UserRepository userRepository,
                          UserLifecycleService userLifecycleService,
                          Audit audit) {
        this.userRepository = userRepository;
        this.userLifecycleService = userLifecycleService;
        this.audit = audit;
    }

    /**
     * Deletes the current user's account.
     *
     * <p>This is a self-service account deletion. The user acts as both the
     * subject and the actor of the deletion for proper audit trail.
     *
     * <p>Defense-in-depth: findNonDeletedById provides a secondary safeguard
     * against deleted account access, complementing the centralized JWT
     * validation in the authentication layer.
     *
     * @param currentUser the authenticated user requesting deletion
     * @throws BusinessException if the account is already deleted
     */
    @Transactional
    public void deleteAccount(CurrentUser currentUser) {
        UserEntity user = userRepository.findNonDeletedById(currentUser.userId())
                .orElseThrow(() -> new BusinessException("Account already deleted"));

        // Self-service deletion: user acts as both subject and actor for audit integrity
        userLifecycleService.softDelete(user, "User-initiated account deletion", user);

        audit.record()
            .custom(AuditEventType.USER_DELETED, "USER", String.valueOf(user.getId()), user.getEmail(),
                    ContentDetails.deleted("USER", String.valueOf(user.getId()), user.getEmail()))
            .by(currentUser.userId(), currentUser.username(), currentUser.displayName(), currentUser.roles())
            .commit();
    }
}
