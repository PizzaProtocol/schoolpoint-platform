package ru.ildar.schoolpoint.admin.controller;

import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.admin.dto.RecoveryHistoryFilterRequest;
import ru.ildar.schoolpoint.admin.dto.RecoveryHistoryItemResponse;
import ru.ildar.schoolpoint.admin.dto.RecoveryHistoryStatsResponse;
import ru.ildar.schoolpoint.admin.service.AccessRecoveryHistoryService;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/access-recovery")
public class AccessRecoveryHistoryController {

    private final AccessRecoveryHistoryService historyService;

    public AccessRecoveryHistoryController(AccessRecoveryHistoryService historyService) {
        this.historyService = historyService;
    }

    @GetMapping("/history")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACCESS_RECOVERY_VIEW)")
    public ResponseEntity<Page<RecoveryHistoryItemResponse>> getHistory(
            @RequestParam(required = false) List<String> eventType,
            @RequestParam(required = false) Long actorId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        var filter = new RecoveryHistoryFilterRequest(
                eventType, actorId, search, from, to, page, size);
        return ResponseEntity.ok(historyService.getHistory(filter));
    }

    @GetMapping("/history/stats")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).ACCESS_RECOVERY_VIEW)")
    public ResponseEntity<RecoveryHistoryStatsResponse> getStats() {
        return ResponseEntity.ok(historyService.getStats());
    }
}
