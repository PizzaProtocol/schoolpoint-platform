package ru.ildar.schoolpoint.auth.scheduled;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Slf4j
@Component
public class EmailChangeCleanupScheduler {

    private static final int CLEANUP_DAYS = 90;
    private static final String METRIC_PREFIX = "email.change";

    private final EmailChangeRequestRepository emailChangeRequestRepository;
    private final Clock clock;
    private final MeterRegistry meterRegistry;

    private final Counter expiredCounter;

    public EmailChangeCleanupScheduler(EmailChangeRequestRepository emailChangeRequestRepository, Clock clock, MeterRegistry meterRegistry) {
        this.emailChangeRequestRepository = emailChangeRequestRepository;
        this.clock = clock;
        this.meterRegistry = meterRegistry;
        this.expiredCounter = meterRegistry.counter(METRIC_PREFIX + ".expired");
    }

    @Scheduled(cron = "0 0 2 * * ?")
    @Transactional
    public void cleanupOldRequests() {
        Instant cutoffDate = clock.instant().minus(CLEANUP_DAYS, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        int deleted = emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate);

        if (deleted > 0) {
            log.info("EMAIL_CHANGE_CLEANUP: deleted {} old requests older than {} days", deleted, CLEANUP_DAYS);
        }
    }

    @Scheduled(cron = "0 */15 * * * ?")
    @Transactional
    public void expirePendingRequests() {
        Instant now = clock.instant();
        int expiredCount = emailChangeRequestRepository.expirePendingRequests(now);

        if (expiredCount > 0) {
            log.info("EMAIL_CHANGE_EXPIRED: expired {} pending requests", expiredCount);
            expiredCounter.increment(expiredCount);
        }
    }
}
