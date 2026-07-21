package ru.ildar.schoolpoint.audit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.config.AuditProperties;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Сканер политики хранения аудита (Retention Scanner).
 *
 * <p>Периодически обходит журнал аудита по категориям и находит записи,
 * срок хранения которых истёк. Найденные записи логируются для дальнейшего
 * архивирования внешними средствами.
 *
 * <p>Сроки хранения настраиваются через конфигурацию:
 * <pre>{@code
 * audit.retention-periods:
 *   SECURITY: 1825d
 *   USER_MANAGEMENT: 730d
 *   AUTHENTICATION: 365d
 *   ...
 * }</pre>
 *
 * <p>Работает постранично: не загружает всю таблицу в память,
 * а обходит записи пачками размером {@code retention-scan-batch-size}.
 *
 * <p>Для production рекомендуется создать составной индекс
 * {@code (category, occurred_at)} на таблице {@code audit_events}.
 */
@Slf4j
@Service
public class AuditRetentionScanner {

    private static final Map<AuditEventCategory, Duration> DEFAULT_RETENTION = Map.of(
        AuditEventCategory.SECURITY, Duration.ofDays(365 * 5),
        AuditEventCategory.USER_MANAGEMENT, Duration.ofDays(365 * 2),
        AuditEventCategory.AUTHENTICATION, Duration.ofDays(365 * 1),
        AuditEventCategory.ORGANIZATION, Duration.ofDays(365 * 3),
        AuditEventCategory.CONTENT, Duration.ofDays(365 * 2),
        AuditEventCategory.ASSESSMENT, Duration.ofDays(365 * 2),
        AuditEventCategory.GAMIFICATION, Duration.ofDays(365 * 1),
        AuditEventCategory.SYSTEM, Duration.ofDays(365 * 1)
    );

    private static final String FIELD_CATEGORY = "category";
    private static final String FIELD_OCCURRED_AT = "occurredAt";

    private final AuditEventRepository repository;
    private final AuditProperties properties;
    private final Clock clock;
    private final Map<AuditEventCategory, Duration> retentionPolicy;

    public AuditRetentionScanner(AuditEventRepository repository,
                                  AuditProperties properties,
                                  Clock clock) {
        this.repository = repository;
        this.properties = properties;
        this.clock = clock;
        this.retentionPolicy = resolveRetentionPolicy(properties);
    }

    @Scheduled(cron = "${audit.retention.cron:0 0 3 * * ?}")
    @Transactional(readOnly = true)
    public void scanExpiredEvents() {
        if (!properties.retentionScanEnabled()) {
            log.debug("Audit retention scan is disabled");
            return;
        }

        log.info("AUDIT_RETENTION_SCAN_STARTED batchSize={} categories={}",
            properties.retentionScanBatchSize(), retentionPolicy.size());

        Instant scanStart = clock.instant();
        int totalFound = 0;
        int totalPages = 0;

        for (Map.Entry<AuditEventCategory, Duration> entry : retentionPolicy.entrySet()) {
            AuditEventCategory category = entry.getKey();
            Instant cutoff = scanStart.minus(entry.getValue());
            int batchSize = properties.retentionScanBatchSize();
            int categoryFound = 0;

            Pageable pageable = PageRequest.of(0, batchSize);
            Slice<AuditEventEntity> page;

            do {
                Specification<AuditEventEntity> spec = buildExpirationSpec(category, cutoff);
                page = repository.findAll(spec, pageable);
                List<AuditEventEntity> expired = page.getContent();
                totalPages++;

                if (!expired.isEmpty()) {
                    categoryFound += expired.size();
                    log.debug("AUDIT_RETENTION_EXPIRED_PAGE category={} count={} page={} cutoff={}",
                        category, expired.size(), pageable.getPageNumber(), cutoff);
                }

                pageable = pageable.next();
            } while (page.hasNext());

            if (categoryFound > 0) {
                totalFound += categoryFound;
                log.info("AUDIT_RETENTION_EXPIRED_CATEGORY category={} count={} cutoff={}",
                    category, categoryFound, cutoff);
            }
        }

        Duration elapsed = Duration.between(scanStart, clock.instant());
        log.info("AUDIT_RETENTION_SCAN_COMPLETED "
                + "categoriesProcessed={} totalFound={} totalPages={} "
                + "batchSize={} elapsed={}s",
            retentionPolicy.size(), totalFound, totalPages,
            properties.retentionScanBatchSize(), elapsed.toSeconds());
    }

    public Duration getRetentionPeriod(AuditEventCategory category) {
        return retentionPolicy.getOrDefault(category, Duration.ofDays(365));
    }

    private static Map<AuditEventCategory, Duration> resolveRetentionPolicy(AuditProperties props) {
        Map<AuditEventCategory, Duration> configured = props.retentionPeriods();
        return (configured != null && !configured.isEmpty())
            ? Map.copyOf(configured)
            : DEFAULT_RETENTION;
    }

    private static Specification<AuditEventEntity> buildExpirationSpec(AuditEventCategory category, Instant cutoff) {
        return (root, query, cb) ->
            cb.and(
                cb.equal(root.get(FIELD_CATEGORY), category),
                cb.lessThan(root.get(FIELD_OCCURRED_AT), cutoff)
            );
    }
}
