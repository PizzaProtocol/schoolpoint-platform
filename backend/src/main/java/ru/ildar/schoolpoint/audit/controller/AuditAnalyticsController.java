package ru.ildar.schoolpoint.audit.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.audit.dto.ActivityByTimeResponse;
import ru.ildar.schoolpoint.audit.dto.AuditDashboardResponse;
import ru.ildar.schoolpoint.audit.dto.AuditStatisticsResponse;
import ru.ildar.schoolpoint.audit.dto.TopActorResponse;
import ru.ildar.schoolpoint.audit.dto.TopErrorResponse;
import ru.ildar.schoolpoint.audit.service.AuditAnalyticsService;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/audit/analytics")
@Tag(name = "Audit Analytics", description = "Aggregated audit event statistics and analytics")
@PreAuthorize("hasAuthority('AUDIT_VIEW')")
public class AuditAnalyticsController {

    private final AuditAnalyticsService analyticsService;

    public AuditAnalyticsController(AuditAnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/statistics")
    @Operation(summary = "Get aggregated audit statistics")
    public ResponseEntity<AuditStatisticsResponse> getStatistics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        return ResponseEntity.ok(analyticsService.getStatistics(from, to));
    }

    @GetMapping("/top-actors")
    @Operation(summary = "Get most active actors")
    public ResponseEntity<List<TopActorResponse>> getTopActors(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return ResponseEntity.ok(analyticsService.getTopActors(from, to, limit));
    }

    @GetMapping("/top-errors")
    @Operation(summary = "Get most frequent error reasons")
    public ResponseEntity<List<TopErrorResponse>> getTopErrors(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false, defaultValue = "10") Integer limit) {
        return ResponseEntity.ok(analyticsService.getTopErrors(from, to, limit));
    }

    @GetMapping("/activity-by-hour")
    @Operation(summary = "Get activity distribution by hour")
    public ResponseEntity<List<ActivityByTimeResponse>> getActivityByHour(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        return ResponseEntity.ok(analyticsService.getActivityByHour(from, to));
    }

    @GetMapping("/activity-by-day")
    @Operation(summary = "Get activity distribution by day")
    public ResponseEntity<List<ActivityByTimeResponse>> getActivityByDay(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        return ResponseEntity.ok(analyticsService.getActivityByDay(from, to));
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Get complete dashboard data (statistics + top actors + top errors + activity)")
    public ResponseEntity<AuditDashboardResponse> getDashboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        return ResponseEntity.ok(analyticsService.getDashboard(from, to));
    }

    @GetMapping("/failed-logins")
    @Operation(summary = "Get failed login count")
    public ResponseEntity<Long> getFailedLogins(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        return ResponseEntity.ok(analyticsService.getFailedLogins(from, to));
    }

    @GetMapping("/role-changes")
    @Operation(summary = "Get role change count")
    public ResponseEntity<Long> getRoleChanges(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        return ResponseEntity.ok(analyticsService.getRoleChanges(from, to));
    }
}
