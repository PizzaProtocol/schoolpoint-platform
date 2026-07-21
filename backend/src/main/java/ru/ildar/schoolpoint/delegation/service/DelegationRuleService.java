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
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.delegation.dto.DelegationRuleResponse;
import ru.ildar.schoolpoint.delegation.entity.DelegationRuleEntity;
import ru.ildar.schoolpoint.delegation.policy.DelegationPolicy;
import ru.ildar.schoolpoint.delegation.repository.DelegationRuleRepository;
import ru.ildar.schoolpoint.delegation.util.AuditFailureLogger;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;

/**
 * Manages delegation rules that define which roles may delegate which permissions.
 *
 * <p>All security-sensitive operations are audited. Both successful and denied
 * operations produce audit events.
 *
 * <p>Audit transaction semantics:
 * AuditServiceImpl.logSuccess() uses @Transactional(PROPAGATION_REQUIRED),
 * meaning it participates in the caller's transaction. If the business
 * transaction rolls back, the audit event rolls back with it — no false-positive
 * records. AuditServiceImpl.logFailure() uses PROPAGATION_REQUIRES_NEW for
 * authentication failures that must survive the caller's rollback.
 *
 * <p>SYSTEM_ADMIN architecture:
 * SYSTEM_ADMIN does not participate in the delegation-rule model. Its
 * authorization is handled directly by the authorization layer and bypasses
 * delegation rule evaluation entirely (see PermissionGrantService).
 * Creating delegation rules for SYSTEM_ADMIN is an architectural error
 * and is rejected by DelegationPolicy.validateDelegableRole().
 */
@Service
public class DelegationRuleService {

    private static final Logger log = LoggerFactory.getLogger(DelegationRuleService.class);
    private static final String UNIQUE_RULE_CONSTRAINT = "uk_pdr_role_permission";

    private final DelegationRuleRepository delegationRuleRepository;
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final UserRepository userRepository;
    private final Audit audit;
    private final PermissionResolver permissionResolver;

    public DelegationRuleService(
            DelegationRuleRepository delegationRuleRepository,
            RoleRepository roleRepository,
            PermissionRepository permissionRepository,
            UserRepository userRepository,
            Audit audit,
            PermissionResolver permissionResolver) {
        this.delegationRuleRepository = delegationRuleRepository;
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.userRepository = userRepository;
        this.audit = audit;
        this.permissionResolver = permissionResolver;
    }

    @Transactional(readOnly = true)
    public List<DelegationRuleResponse> getRules() {
        return delegationRuleRepository.findAllWithRoleAndPermission()
            .stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<Long> getDelegablePermissionIds(RoleCode roleCode) {
        if (roleCode == null) {
            throw new BusinessException("roleCode must not be null");
        }
        return delegationRuleRepository.findDelegablePermissionIdsByRoleCode(roleCode);
    }

    @Transactional
    public DelegationRuleResponse addRule(RoleCode roleCode, Long permissionId, Long actorId) {
        validateAddRuleArguments(roleCode, permissionId, actorId);

        UserEntity actor = loadActiveActor(actorId);

        try {
            DelegationPolicy.validateDelegableRole(roleCode);
        } catch (BusinessException e) {
            AuditFailureLogger.logRuleCreateDenied(
                audit,
                roleCode.name(), permissionId, e.getMessage());
            throw e;
        }

        if (!permissionResolver.hasPermission(PermissionCode.PERMISSION_GRANT)) {
            AuditFailureLogger.logRuleCreateDenied(
                audit,
                roleCode.name(), permissionId, "Only PERMISSION_GRANT can manage delegation rules");
            throw new BusinessException("Only users with PERMISSION_GRANT can manage delegation rules");
        }

        RoleEntity role = roleRepository.findByCode(roleCode)
            .orElseThrow(() -> new NotFoundException("Role not found: " + roleCode));

        PermissionEntity permission = permissionRepository.findById(permissionId)
            .orElseThrow(() -> new NotFoundException("Permission not found: " + permissionId));

        try {
            DelegationPolicy.validateDelegablePermission(permission);
        } catch (BusinessException e) {
            AuditFailureLogger.logRuleCreateDenied(
                audit,
                roleCode.name(), permissionId, e.getMessage());
            throw e;
        }

        if (delegationRuleRepository.existsByRoleCodeAndPermissionId(roleCode, permissionId)) {
            AuditFailureLogger.logRuleCreateDenied(
                audit,
                roleCode.name(), permissionId, "Delegation rule already exists");
            throw new BusinessException("Delegation rule already exists");
        }

        DelegationRuleEntity entity = DelegationRuleEntity.builder()
            .sourceRole(role)
            .permission(permission)
            .build();

        try {
            entity = delegationRuleRepository.saveAndFlush(entity);
        } catch (DataIntegrityViolationException e) {
            if (isDuplicateRuleViolation(e)) {
                AuditFailureLogger.logRuleCreateDenied(
                    audit,
                    roleCode.name(), permissionId, "Concurrent duplicate rule creation");
                throw new BusinessException("Delegation rule already exists");
            }
            log.error("Unexpected DataIntegrityViolation during addRule: roleCode={}, permissionId={}",
                roleCode, permissionId, e);
            throw e;
        }

        audit.record()
            .custom(AuditEventType.DELEGATION_RULE_CREATED, "ROLE", roleCode.name(), roleCode.name(),
                    SecurityDetails.delegationCreated(entity.getId(), permission.getCode()))
            .commit();

        log.info("DELEGATION_RULE_CREATED actorId={} roleCode={} permissionId={} permissionCode={}",
            actorId, roleCode, permissionId, permission.getCode());
        return toResponse(entity);
    }

    @Transactional
    public void removeRule(Long ruleId, Long actorId) {
        validateRemoveRuleArguments(ruleId, actorId);

        UserEntity actor = loadActiveActor(actorId);
        if (!permissionResolver.hasPermission(PermissionCode.PERMISSION_GRANT)) {
            AuditFailureLogger.logRuleRemoveDenied(
                audit, ruleId,
                "Only PERMISSION_GRANT can manage delegation rules");
            throw new BusinessException("Only users with PERMISSION_GRANT can manage delegation rules");
        }

        DelegationRuleEntity rule = delegationRuleRepository.findByIdWithRoleAndPermission(ruleId)
            .orElseThrow(() -> new NotFoundException("Rule not found: " + ruleId));

        RoleCode sourceRoleCode = rule.getSourceRole().getCode();
        Long permissionId = rule.getPermission().getId();
        String permissionCode = rule.getPermission().getCode();

        delegationRuleRepository.delete(rule);

        audit.record()
            .custom(AuditEventType.DELEGATION_RULE_REMOVED, "ROLE", sourceRoleCode.name(), sourceRoleCode.name(),
                    SecurityDetails.delegationRemoved(ruleId, permissionCode))
            .commit();

        log.info("DELEGATION_RULE_REMOVED actorId={} ruleId={} roleCode={} permissionCode={}",
            actorId, ruleId, sourceRoleCode, permissionCode);
    }

    private DelegationRuleResponse toResponse(DelegationRuleEntity entity) {
        return new DelegationRuleResponse(
            entity.getId(),
            entity.getSourceRole().getCode().name(),
            entity.getPermission().getId(),
            entity.getPermission().getCode(),
            entity.getPermission().getName(),
            entity.getCreatedAt()
        );
    }

    private UserEntity loadActiveActor(Long actorId) {
        UserEntity actor = userRepository.findByIdWithRole(actorId)
            .orElseThrow(() -> new NotFoundException("Actor not found"));
        if (actor.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessException("Only active users may manage delegation rules");
        }
        return actor;
    }

    private static void validateAddRuleArguments(RoleCode roleCode, Long permissionId, Long actorId) {
        if (roleCode == null) {
            throw new BusinessException("roleCode must not be null");
        }
        if (permissionId == null) {
            throw new BusinessException("permissionId must not be null");
        }
        if (actorId == null) {
            throw new BusinessException("actorId must not be null");
        }
    }

    private static void validateRemoveRuleArguments(Long ruleId, Long actorId) {
        if (ruleId == null) {
            throw new BusinessException("ruleId must not be null");
        }
        if (actorId == null) {
            throw new BusinessException("actorId must not be null");
        }
    }

    private static boolean isDuplicateRuleViolation(DataIntegrityViolationException ex) {
        Throwable cause = ex.getCause();
        while (cause != null) {
            if (cause instanceof ConstraintViolationException cve) {
                return UNIQUE_RULE_CONSTRAINT.equals(cve.getConstraintName());
            }
            cause = cause.getCause();
        }
        return false;
    }
}
