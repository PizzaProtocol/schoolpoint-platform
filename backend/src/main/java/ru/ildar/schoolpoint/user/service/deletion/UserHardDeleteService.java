package ru.ildar.schoolpoint.user.service.deletion;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.UserManagementDetails;
import ru.ildar.schoolpoint.audit.service.AuditCommand;
import ru.ildar.schoolpoint.audit.service.AuditService;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.exception.UserNotFoundException;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
public class UserHardDeleteService {

    private final UserRepository userRepository;
    private final AdministratorIntegrityService integrityService;
    private final AuditService auditService;
    private final List<UserDeletionHandler> handlers;
    private final boolean devEnabled;

    public UserHardDeleteService(
            UserRepository userRepository,
            AdministratorIntegrityService integrityService,
            AuditService auditService,
            List<UserDeletionHandler> handlers,
            @Value("${schoolpoint.development.enabled:false}") boolean devEnabled
    ) {
        this.userRepository = userRepository;
        this.integrityService = integrityService;
        this.auditService = auditService;
        this.handlers = handlers;
        this.devEnabled = devEnabled;
    }

    @Transactional
    public HardDeleteReport hardDelete(Long targetUserId, Long adminUserId) {
        UserEntity admin = findUserOrThrow(adminUserId, "Admin");
        UserEntity target = findUserOrThrow(targetUserId, "Target");
        validate(admin, target);

        List<HandlerResult> results = executeHandlers(target, false);
        deleteUser(target);
        HardDeleteReport report = buildReport(targetUserId, false, results);

        audit(admin, target, results);

        return report;
    }

    @Transactional(readOnly = true)
    public HardDeleteReport dryRun(Long targetUserId, Long adminUserId) {
        UserEntity admin = findUserOrThrow(adminUserId, "Admin");
        UserEntity target = findUserOrThrow(targetUserId, "Target");
        validate(admin, target);

        List<HandlerResult> results = executeHandlers(target, true);
        return buildReport(targetUserId, true, results);
    }

    // -----------------------------------------------------------------------
    // Validation
    // -----------------------------------------------------------------------

    private void validate(UserEntity admin, UserEntity target) {
        if (!devEnabled) {
            throw new IllegalStateException(
                "Hard delete is not enabled. Set schoolpoint.development.enabled=true"
            );
        }

        if (admin.getRole().getCode() != RoleCode.SYSTEM_ADMIN) {
            throw new AccessDeniedException("Only SYSTEM_ADMIN can hard delete users");
        }

        if (!target.isDeleted()) {
            throw new BusinessException(
                "User " + target.getId() + " must be soft-deleted before hard delete"
            );
        }

        if (admin.getId().equals(target.getId())) {
            throw new BusinessException("Cannot hard delete yourself");
        }

        if (target.isBootstrapAccount()) {
            throw new BusinessException("Cannot hard delete a bootstrap account");
        }

        integrityService.ensureSystemAdminCanBeDeleted(target);
    }

    // -----------------------------------------------------------------------
    // Handler execution
    // -----------------------------------------------------------------------

    private List<HandlerResult> executeHandlers(UserEntity user, boolean dryRun) {
        List<HandlerResult> results = new ArrayList<>();

        for (UserDeletionHandler handler : handlers) {
            long start = System.nanoTime();
            int rows = handler.execute(user, dryRun);
            long elapsed = System.nanoTime() - start;

            results.add(new HandlerResult(
                handler.name(),
                rows,
                Duration.ofNanos(elapsed)
            ));
        }

        return results;
    }

    // -----------------------------------------------------------------------
    // User deletion
    // -----------------------------------------------------------------------

    private void deleteUser(UserEntity target) {
        userRepository.delete(target);
        userRepository.flush();
    }

    // -----------------------------------------------------------------------
    // Report
    // -----------------------------------------------------------------------

    private HardDeleteReport buildReport(Long userId, boolean dryRun, List<HandlerResult> results) {
        int totalRows = results.stream()
            .mapToInt(HandlerResult::deletedRows)
            .sum();
        return new HardDeleteReport(
            userId,
            dryRun ? HardDeleteStatus.DRY_RUN : HardDeleteStatus.COMPLETED,
            results,
            totalRows
        );
    }

    // -----------------------------------------------------------------------
    // Audit
    // -----------------------------------------------------------------------

    private void audit(UserEntity admin, UserEntity target, List<HandlerResult> results) {
        String handlerSummary = results.stream()
            .map(r -> r.handler() + ":" + r.deletedRows())
            .collect(Collectors.joining(", "));

        log.info("HARD_DELETE adminId={} targetId={} targetEmail={} targetUsername={} [{}] totalRows={}",
            admin.getId(), target.getId(), target.getEmail(), target.getUsername(),
            handlerSummary,
            results.stream().mapToInt(HandlerResult::deletedRows).sum());

        Map<String, Object> changed = new HashMap<>();
        changed.put("handlerSummary", handlerSummary);
        AuditDetails details = UserManagementDetails.of(
            target.getId(),
            target.getUsername(),
            "HARD_DELETED",
            changed,
            null
        );

        auditService.logSuccess(new AuditCommand(
            AuditEventType.USER_HARD_DELETED,
            "USER",
            target.getId().toString(),
            null,
            target.getUsername(),
            details,
            admin.getId(),
            admin.getUsername(),
            admin.getDisplayName(),
            List.of(admin.getRole().getCode().name())
        ));
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private UserEntity findUserOrThrow(Long userId, String label) {
        return userRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException(label + " user not found: " + userId));
    }
}
