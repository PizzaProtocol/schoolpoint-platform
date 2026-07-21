package ru.ildar.schoolpoint.delegation.service;

import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.delegation.entity.PermissionGrantEntity;
import ru.ildar.schoolpoint.delegation.policy.DelegationPolicy;
import ru.ildar.schoolpoint.delegation.repository.DelegationRuleRepository;
import ru.ildar.schoolpoint.delegation.repository.PermissionGrantRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

@Service
public class PermissionGrantService {

    private static final Logger log = LoggerFactory.getLogger(PermissionGrantService.class);
    private static final String UNIQUE_ACTIVE_GRANT_INDEX = "uq_pg_active_user_permission";

    private final UserRepository userRepository;
    private final PermissionRepository permissionRepository;
    private final PermissionGrantRepository grantRepository;
    private final DelegationRuleRepository delegationRuleRepository;
    private final Audit audit;
    private final PermissionResolver permissionResolver;
    private final Clock clock;

    public PermissionGrantService(
            UserRepository userRepository,
            PermissionRepository permissionRepository,
            PermissionGrantRepository grantRepository,
            DelegationRuleRepository delegationRuleRepository,
            Audit audit,
            PermissionResolver permissionResolver,
            Clock clock) {
        this.userRepository = userRepository;
        this.permissionRepository = permissionRepository;
        this.grantRepository = grantRepository;
        this.delegationRuleRepository = delegationRuleRepository;
        this.audit = audit;
        this.permissionResolver = permissionResolver;
        this.clock = clock;
    }

    @Transactional
    public PermissionGrantEntity grantPermission(
            Long userId, Long permissionId, Instant expiresAt,
            String reason, Long actorId) {

        if (actorId == null) {
            throw new BusinessException("actorId must not be null");
        }
        if (userId == null) {
            throw new BusinessException("userId must not be null");
        }
        if (permissionId == null) {
            throw new BusinessException("permissionId must not be null");
        }
        if (expiresAt == null) {
            throw new BusinessException("expiresAt must not be null");
        }
        if (actorId.equals(userId)) {
            throw new BusinessException("Cannot grant permissions to yourself");
        }

        Instant now = clock.instant();
        if (!expiresAt.isAfter(now)) {
            throw new BusinessException("expiresAt must be after the current time");
        }

        UserEntity targetUser = userRepository.findByIdWithRole(userId)
            .orElseThrow(() -> new NotFoundException("User not found: " + userId));
        if (targetUser.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessException("Cannot grant permissions to a non-active user");
        }

        PermissionEntity permission = permissionRepository.findById(permissionId)
            .orElseThrow(() -> new NotFoundException("Permission not found: " + permissionId));
        if (!permission.isActive()) {
            throw new BusinessException("Cannot grant an inactive permission");
        }

        if (grantRepository.hasActiveGrant(userId, permissionId, now)) {
            throw new BusinessException("An active grant already exists for this permission");
        }

        DelegationPolicy.validateDelegablePermission(permission);

        UserEntity actor = loadActiveActor(actorId);

        boolean canDelegate = delegationRuleRepository.existsByRoleCodeAndPermissionId(
            actor.getRole().getCode(), permissionId);
        if (!canDelegate && !permissionResolver.hasPermission(PermissionCode.PERMISSION_GRANT)) {
            throw new BusinessException("You are not allowed to delegate this permission");
        }

        PermissionGrantEntity grant = PermissionGrantEntity.create(
            targetUser, permission, actorId,
            actor.getUsername(), actor.getRole().getCode().name(),
            now, expiresAt, reason);

        try {
            grantRepository.saveAndFlush(grant);
        } catch (DataIntegrityViolationException e) {
            if (isDuplicateActiveGrantViolation(e)) {
                throw new BusinessException("An active grant already exists for this permission");
            }
            log.error("Unexpected DataIntegrityViolation during grant: userId={}, permissionId={}",
                userId, permissionId, e);
            throw e;
        }

        audit.record()
            .custom(AuditEventType.PERMISSION_GRANTED, "USER", userId.toString(), targetUser.getUsername(),
                    SecurityDetails.permissionGranted(grant.getId(), permission.getCode()))
            .commit();

        log.info("PERMISSION_GRANTED actorId={} targetUserId={} permissionId={} expiresAt={}",
            actorId, userId, permissionId, expiresAt);
        return grant;
    }

    @Transactional
    public void revokeGrant(Long grantId, Long actorId) {
        if (grantId == null) {
            throw new BusinessException("grantId must not be null");
        }
        if (actorId == null) {
            throw new BusinessException("actorId must not be null");
        }

        PermissionGrantEntity grant = grantRepository.findByIdWithUserAndPermission(grantId)
            .orElseThrow(() -> new NotFoundException("Grant not found: " + grantId));

        UserEntity actor = loadActiveActor(actorId);
        if (!permissionResolver.hasPermission(PermissionCode.PERMISSION_GRANT)) {
            throw new BusinessException("Only SYSTEM_ADMIN can revoke permission grants");
        }

        if (!grant.isActive()) {
            throw new BusinessException("Grant is already inactive");
        }

        grant.revoke(actorId, clock.instant());

        audit.record()
            .custom(AuditEventType.PERMISSION_REVOKED, "USER", grant.getUser().getId().toString(), grant.getUser().getUsername(),
                    SecurityDetails.permissionRevoked(grantId, grant.getPermission().getCode()))
            .commit();

        log.info("PERMISSION_REVOKED actorId={} grantId={} permissionCode={}",
            actorId, grantId, grant.getPermission().getCode());
    }

    @Transactional(readOnly = true)
    public List<PermissionGrantEntity> getUserGrants(Long userId) {
        if (userId == null) {
            throw new BusinessException("userId must not be null");
        }
        return grantRepository.findActiveGrantsByUserId(userId, clock.instant());
    }

    @Transactional
    public int deactivateExpiredGrants() {
        Instant now = clock.instant();
        List<PermissionGrantEntity> expired = grantRepository.findExpiredGrants(now);
        if (expired.isEmpty()) {
            return 0;
        }
        for (PermissionGrantEntity grant : expired) {
            grant.expire(now);

            /*
             * AuditService.logSuccess() uses @Transactional(PROPAGATION_REQUIRED)
             * and catches all exceptions internally (logged, not rethrown).
             * If a grant's expire() call fails, the entire batch rolls back,
             * which is the correct atomic behavior.
             */
            audit.record()
                .custom(AuditEventType.PERMISSION_EXPIRED, "USER", grant.getUser().getId().toString(), grant.getUser().getUsername(),
                        SecurityDetails.permissionExpired(grant.getId(), grant.getPermission().getCode()))
                .commit();
        }
        log.info("PERMISSION_EXPIRED count={}", expired.size());
        return expired.size();
    }

    @Transactional(readOnly = true)
    public List<String> getActiveGrantPermissionCodes(Long userId) {
        if (userId == null) {
            throw new BusinessException("userId must not be null");
        }
        return grantRepository.findActiveGrantPermissionCodes(userId, clock.instant());
    }

    @Transactional(readOnly = true)
    public boolean hasActiveGrant(Long userId, Long permissionId) {
        if (userId == null) {
            throw new BusinessException("userId must not be null");
        }
        if (permissionId == null) {
            throw new BusinessException("permissionId must not be null");
        }
        return grantRepository.hasActiveGrant(userId, permissionId, clock.instant());
    }

    private UserEntity loadActiveActor(Long actorId) {
        UserEntity actor = userRepository.findByIdWithRole(actorId)
            .orElseThrow(() -> new NotFoundException("Actor not found"));
        if (actor.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessException("Only active users may grant or revoke permissions");
        }
        return actor;
    }

    private static boolean isDuplicateActiveGrantViolation(DataIntegrityViolationException ex) {
        Throwable cause = ex.getCause();
        while (cause != null) {
            if (cause instanceof ConstraintViolationException cve) {
                return UNIQUE_ACTIVE_GRANT_INDEX.equals(cve.getConstraintName());
            }
            cause = cause.getCause();
        }
        return false;
    }
}
