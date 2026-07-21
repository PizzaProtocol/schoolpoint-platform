package ru.ildar.schoolpoint.audit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.config.AuditProperties;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.exception.AuditExportException;
import ru.ildar.schoolpoint.audit.exception.AuditExportLimitExceededException;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;
import ru.ildar.schoolpoint.audit.specification.AuditEventSpecification;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Координатор экспорта записей аудита.
 *
 * <p>Не содержит логики сериализации или вычисления checksum.
 * Делегирует:
 * <ul>
 *   <li>{@link CsvAuditExporter} — генерация CSV</li>
 *   <li>{@link JsonAuditExporter} — генерация JSON с checksum</li>
 *   <li>{@link ChecksumService} — SHA-256</li>
 * </ul>
 */
@Slf4j
@Service
public class AuditExportService {

    private static final String SORT_FIELD = "occurredAt";

    private final AuditEventRepository repository;
    private final CsvAuditExporter csvExporter;
    private final JsonAuditExporter jsonExporter;
    private final ChecksumService checksumService;
    private final AuditProperties properties;
    private final Clock clock;

    public AuditExportService(AuditEventRepository repository,
                               CsvAuditExporter csvExporter,
                               JsonAuditExporter jsonExporter,
                               ChecksumService checksumService,
                               AuditProperties properties,
                               Clock clock) {
        this.repository = repository;
        this.csvExporter = csvExporter;
        this.jsonExporter = jsonExporter;
        this.checksumService = checksumService;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public byte[] exportCsv(AuditSearchRequest request) {
        Instant start = clock.instant();
        List<AuditEventEntity> events = fetchEvents(request);
        int count = events.size();
        log.info("AUDIT_EXPORT_STARTED format=CSV count={}", count);

        try {
            byte[] csvContent = csvExporter.export(events);
            String checksum = checksumService.sha256(csvContent);
            byte[] data = CsvAuditExporter.withChecksumLine(csvContent, CsvAuditExporter.checksumLine(checksum));

            long elapsed = Duration.between(start, clock.instant()).toMillis();
            log.info("AUDIT_EXPORT_COMPLETED format=CSV count={} size={} checksum={} elapsedMs={}",
                count, data.length, checksum, elapsed);
            return data;
        } catch (AuditExportLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            long elapsed = Duration.between(start, clock.instant()).toMillis();
            log.error("AUDIT_EXPORT_FAILED format=CSV count={} limit={} elapsedMs={} exception={} message={}",
                count, properties.exportMax(), elapsed, e.getClass().getSimpleName(), e.getMessage());
            throw new AuditExportException("CSV export failed: " + e.getMessage(), e);
        }
    }

    @Transactional(readOnly = true)
    public byte[] exportJson(AuditSearchRequest request) {
        Instant start = clock.instant();
        List<AuditEventEntity> events = fetchEvents(request);
        int count = events.size();
        log.info("AUDIT_EXPORT_STARTED format=JSON count={}", count);

        try {
            byte[] data = jsonExporter.export(events);

            long elapsed = Duration.between(start, clock.instant()).toMillis();
            log.info("AUDIT_EXPORT_COMPLETED format=JSON count={} size={} elapsedMs={}",
                count, data.length, elapsed);
            return data;
        } catch (AuditExportLimitExceededException e) {
            throw e;
        } catch (Exception e) {
            long elapsed = Duration.between(start, clock.instant()).toMillis();
            log.error("AUDIT_EXPORT_FAILED format=JSON count={} limit={} elapsedMs={} exception={} message={}",
                count, properties.exportMax(), elapsed, e.getClass().getSimpleName(), e.getMessage());
            throw new AuditExportException("JSON export failed: " + e.getMessage(), e);
        }
    }

    private List<AuditEventEntity> fetchEvents(AuditSearchRequest request) {
        Specification<AuditEventEntity> spec = AuditEventSpecification.from(request);
        int max = properties.exportMax();

        long total = repository.count(spec);
        if (total > max) {
            throw new AuditExportLimitExceededException(total, max);
        }

        Pageable all = PageRequest.of(0, max, Sort.by(Sort.Direction.ASC, SORT_FIELD));
        Page<AuditEventEntity> page = repository.findAll(spec, all);
        return page.getContent();
    }
}
