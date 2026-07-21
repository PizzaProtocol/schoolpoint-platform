package ru.ildar.schoolpoint.admin.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.admin.dto.BulkPasswordResetRequest;
import ru.ildar.schoolpoint.admin.dto.BulkPasswordResetResponse;
import ru.ildar.schoolpoint.admin.dto.PasswordResetResult;
import ru.ildar.schoolpoint.admin.service.AccessRecoveryService;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/access-recovery")
@RequiredArgsConstructor
public class AccessRecoveryController {

    private final AccessRecoveryService accessRecoveryService;

    @PostMapping("/bulk-reset-passwords")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACCESS_RECOVERY_RESET_PASSWORD)")
    public ResponseEntity<BulkPasswordResetResponse> bulkResetPasswords(
            @Valid @RequestBody BulkPasswordResetRequest request,
            CurrentUser currentUser
    ) {
        List<PasswordResetResult> results = accessRecoveryService.bulkResetPasswords(
                currentUser.userId(), currentUser.username(), request.userIds(), request.mode(), request.newPassword());
        return ResponseEntity.ok(new BulkPasswordResetResponse(results));
    }
}
