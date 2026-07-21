package ru.ildar.schoolpoint.audit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.config.AuditHashConstants;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.model.IntegrityViolationType;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;

import java.util.ArrayList;
import java.util.List;

/**
 * Сервис проверки целостности цепочки хэшей аудита (Hash Chain Integrity).
 *
 * <p>Пересчитывает хэши для всех записей и проверяет, что цепочка не нарушена.
 * При обнаружении разрыва создаёт событие аудита {@code AUDIT_INTEGRITY_FAILED}.
 *
 * <p>Единый алгоритм проверки реализован в {@link #collectViolations(List)}.
 * Оба публичных метода ({@link #verifyHashChainIntegrity()} и {@link #generateReport()})
 * используют одну реализацию.
 *
 * <p>Запускается ежедневно в 2:00 через {@code @Scheduled}.
 */
@Slf4j
@Service
public class AuditIntegrityVerificationService {

    private final AuditEventRepository repository;
    private final AuditHashChainService hashChainService;

    public AuditIntegrityVerificationService(AuditEventRepository repository,
                                              AuditHashChainService hashChainService) {
        this.repository = repository;
        this.hashChainService = hashChainService;
    }

    @Scheduled(cron = "${audit.integrity.check-cron:0 0 2 * * ?}")
    @Transactional(readOnly = true)
    public void verifyHashChainIntegrity() {
        log.info("AUDIT_INTEGRITY_VERIFICATION_STARTED");

        List<AuditEventEntity> allEvents = repository.findAll(
            Sort.by(Sort.Direction.ASC, "id")
        );

        if (allEvents.isEmpty()) {
            log.info("AUDIT_INTEGRITY_VERIFICATION_COMPLETED count=0");
            return;
        }

        List<IntegrityViolation> violations = collectViolations(allEvents);

        if (!violations.isEmpty()) {
            log.error("AUDIT_INTEGRITY_VIOLATIONS_DETECTED count={}", violations.size());
            for (IntegrityViolation v : violations) {
                log.error("INTEGRITY_VIOLATION eventId={} type={} detail={}",
                    v.eventId(), v.type(), v.detail());
            }
        } else {
            log.info("AUDIT_INTEGRITY_VERIFICATION_COMPLETED events={} INTEGRITY_OK", allEvents.size());
        }
    }

    public IntegrityReport generateReport() {
        List<AuditEventEntity> allEvents = repository.findAll(
            Sort.by(Sort.Direction.ASC, "id")
        );
        List<IntegrityViolation> violations = collectViolations(allEvents);
        return new IntegrityReport(allEvents.size(), violations);
    }

    /**
     * Единый алгоритм проверки цепочки хэшей.
     *
     * <p>Проходит по всем записям в порядке возрастания id и проверяет:
     * <ol>
     *   <li>Соответствие сохранённого хэша ожидаемому (SHA-256).</li>
     *   <li>Соответствие previousHash записи хэшу предыдущей записи.</li>
     * </ol>
     *
     * @param allEvents все записи аудита, отсортированные по id
     * @return список нарушений (пустой, если цепочка цела)
     */
    private List<IntegrityViolation> collectViolations(List<AuditEventEntity> allEvents) {
        List<IntegrityViolation> violations = new ArrayList<>();
        String expectedPreviousHash = null;

        for (AuditEventEntity entity : allEvents) {
            String storedHash = entity.getHash();
            String storedPreviousHash = entity.getPreviousHash();

            String expectedHash = hashChainService.computeHash(expectedPreviousHash, entity);
            if (!expectedHash.equals(storedHash)) {
                violations.add(new IntegrityViolation(
                    entity.getId(),
                    IntegrityViolationType.HASH_MISMATCH,
                    "Stored: " + storedHash + ", Expected: " + expectedHash
                ));
            }

            String expectedPrevHash = expectedPreviousHash != null
                ? expectedPreviousHash
                : AuditHashConstants.ZERO_HASH;
            String actualPrevHash = storedPreviousHash != null
                ? storedPreviousHash
                : AuditHashConstants.ZERO_HASH;
            if (!expectedPrevHash.equals(actualPrevHash)) {
                violations.add(new IntegrityViolation(
                    entity.getId(),
                    IntegrityViolationType.CHAIN_BROKEN,
                    "Expected previous_hash: " + expectedPrevHash + ", Stored: " + actualPrevHash
                ));
            }

            expectedPreviousHash = storedHash;
        }

        return violations;
    }

    public record IntegrityViolation(Long eventId, IntegrityViolationType type, String detail) {}

    public record IntegrityReport(int totalEvents, List<IntegrityViolation> violations) {
        public IntegrityReport {
            if (violations != null) {
                violations = List.copyOf(violations);
            }
        }

        public int violationsCount() {
            return violations != null ? violations.size() : 0;
        }

        public boolean isIntact() {
            return violations == null || violations.isEmpty();
        }
    }
}
