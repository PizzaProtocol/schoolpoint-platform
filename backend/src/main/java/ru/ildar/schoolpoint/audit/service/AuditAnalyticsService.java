package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dto.ActivityByTimeResponse;
import ru.ildar.schoolpoint.audit.dto.AuditDashboardResponse;
import ru.ildar.schoolpoint.audit.dto.AuditStatisticsResponse;
import ru.ildar.schoolpoint.audit.dto.TopActorResponse;
import ru.ildar.schoolpoint.audit.dto.TopErrorResponse;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

@Service
public class AuditAnalyticsService {

    private static final int DEFAULT_LIMIT = 10;

    private final AuditEventRepository repository;
    private final Clock clock;

    public AuditAnalyticsService(AuditEventRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    public AuditStatisticsResponse getStatistics(Instant from, Instant to) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(30));

        long total = repository.countByOccurredAtBetween(start, end);
        long success = repository.countSuccessByOccurredAtBetween(start, end);
        long failure = repository.countFailureByOccurredAtBetween(start, end);
        long warning = repository.countWarningByOccurredAtBetween(start, end);
        long authentication = repository.countAuthenticationByOccurredAtBetween(start, end);

        return new AuditStatisticsResponse(total, success, failure, warning, authentication);
    }

    public List<TopActorResponse> getTopActors(Instant from, Instant to, Integer limit) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(30));
        int lim = limit != null ? limit : DEFAULT_LIMIT;

        return repository.findTopActors(start, end, lim).stream()
            .map(row -> new TopActorResponse(
                row[0] != null ? ((Number) row[0]).longValue() : null,
                (String) row[1],
                ((Number) row[2]).longValue()))
            .toList();
    }

    public List<TopErrorResponse> getTopErrors(Instant from, Instant to, Integer limit) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(30));
        int lim = limit != null ? limit : DEFAULT_LIMIT;

        return repository.findTopErrors(start, end, lim).stream()
            .map(row -> new TopErrorResponse((String) row[0], ((Number) row[1]).longValue()))
            .toList();
    }

    public List<ActivityByTimeResponse> getActivityByHour(Instant from, Instant to) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(7));

        return repository.findActivityByHour(start, end).stream()
            .map(row -> new ActivityByTimeResponse(
                String.valueOf(((Number) row[0]).intValue()),
                ((Number) row[1]).longValue()))
            .toList();
    }

    public List<ActivityByTimeResponse> getActivityByDay(Instant from, Instant to) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(30));

        return repository.findActivityByDay(start, end).stream()
            .map(row -> {
                LocalDate day = row[0] instanceof java.sql.Date
                    ? ((java.sql.Date) row[0]).toLocalDate()
                    : LocalDate.parse(row[0].toString());
                return new ActivityByTimeResponse(day.toString(), ((Number) row[1]).longValue());
            })
            .toList();
    }

    public long getFailedLogins(Instant from, Instant to) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(30));
        return repository.countFailedLogins(start, end);
    }

    public long getRoleChanges(Instant from, Instant to) {
        Instant end = to != null ? to : Instant.now(clock);
        Instant start = from != null ? from : end.minus(java.time.Duration.ofDays(30));
        return repository.countRoleChanges(start, end);
    }

    public AuditDashboardResponse getDashboard(Instant from, Instant to) {
        return new AuditDashboardResponse(
            getStatistics(from, to),
            getTopActors(from, to, 5),
            getTopErrors(from, to, 5),
            getActivityByHour(from, to),
            getActivityByDay(from, to)
        );
    }
}
