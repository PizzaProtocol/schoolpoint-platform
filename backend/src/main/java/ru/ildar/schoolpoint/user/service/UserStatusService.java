package ru.ildar.schoolpoint.user.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserLifecycleService;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserStatusService {

    private final UserRepository userRepository;
    private final UserLifecycleService userLifecycleService;
    private final Audit audit;

    @Transactional
    public void lockUser(Long targetUserId, Long adminId, String reason) {
        if (targetUserId.equals(adminId)) {
            throw new BusinessException("Cannot lock yourself");
        }
        UserEntity admin = findAdmin(adminId);
        UserEntity target = findNonDeleted(targetUserId);

        userLifecycleService.block(target, reason, admin);
        log.atInfo()
            .addKeyValue("targetUserId", targetUserId)
            .addKeyValue("adminId", adminId)
            .addKeyValue("reason", reason)
            .log("USER_LOCKED");
        audit.record()
            .custom(AuditEventType.USER_LOCKED, "USER", targetUserId.toString(), target.getDisplayName(),
                    UserManagementDetails.locked(targetUserId, target.getUsername(), reason))
            .by(adminId, admin.getUsername(), admin.getDisplayName(), null)
            .commit();
    }

    @Transactional
    public void unlockUser(Long targetUserId, Long adminId) {
        UserEntity admin = findAdmin(adminId);
        UserEntity target = userRepository.findById(targetUserId)
            .orElseThrow(() -> new NotFoundException("User not found: " + targetUserId));

        userLifecycleService.administrativeActivate(target, "Unlocked by administrator", admin);
        log.atInfo()
            .addKeyValue("targetUserId", targetUserId)
            .addKeyValue("adminId", adminId)
            .log("USER_UNLOCKED");
        audit.record()
            .custom(AuditEventType.USER_UNLOCKED, "USER", targetUserId.toString(), target.getDisplayName(),
                    UserManagementDetails.unlocked(targetUserId, target.getUsername()))
            .by(adminId, admin.getUsername(), admin.getDisplayName(), null)
            .commit();
    }

    @Transactional
    public void deleteUser(Long targetUserId, Long adminId, String reason) {
        if (targetUserId.equals(adminId)) {
            throw new BusinessException("Cannot delete yourself");
        }
        UserEntity admin = findAdmin(adminId);
        UserEntity target = findNonDeleted(targetUserId);

        userLifecycleService.softDelete(target, reason, admin);
        log.atInfo()
            .addKeyValue("targetUserId", targetUserId)
            .addKeyValue("adminId", adminId)
            .addKeyValue("reason", reason)
            .log("USER_DELETED");
        audit.record()
            .custom(AuditEventType.USER_DELETED, "USER", targetUserId.toString(), target.getDisplayName(),
                    UserManagementDetails.of(targetUserId, target.getUsername(), "DELETED", null, reason))
            .by(adminId, admin.getUsername(), admin.getDisplayName(), null)
            .commit();
    }

    @Transactional
    public void restoreUser(Long targetUserId, Long adminId) {
        UserEntity admin = findAdmin(adminId);
        UserEntity target = userRepository.findById(targetUserId)
            .orElseThrow(() -> new NotFoundException("User not found: " + targetUserId));

        userLifecycleService.restore(target, "Restored by administrator", admin);
        log.atInfo()
            .addKeyValue("targetUserId", targetUserId)
            .addKeyValue("adminId", adminId)
            .log("USER_RESTORED");
        audit.record()
            .custom(AuditEventType.USER_RESTORED, "USER", targetUserId.toString(), target.getDisplayName(),
                    UserManagementDetails.restored(targetUserId, target.getUsername()))
            .by(adminId, admin.getUsername(), admin.getDisplayName(), null)
            .commit();
    }

    private UserEntity findAdmin(Long adminId) {
        return userRepository.findByIdWithRole(adminId)
            .orElseThrow(() -> new NotFoundException("Admin not found: " + adminId));
    }

    private UserEntity findNonDeleted(Long userId) {
        UserEntity user = userRepository.findById(userId)
            .orElseThrow(() -> new NotFoundException("User not found: " + userId));
        if (user.getStatus() == UserStatus.DELETED) {
            throw new BusinessException("User is already deleted");
        }
        return user;
    }
}