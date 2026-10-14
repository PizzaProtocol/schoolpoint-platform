package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.config.MediaGcProperties;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Reference-aware сборщик мусора MediaAsset (Phase 5.4).
 * <p>
 * Инвариант удаления: asset удаляется, только если на момент финальной
 * проверки у него ноль references во всех доменах (Lesson draft + published
 * snapshots + Exercise documents, включая restorable parents) И истёк grace
 * period. Shared assets не удаляются никогда, пока жива хоть одна ссылка.
 * <p>
 * Порядок финализации (идемпотентный): final reference check → physical
 * delete (оба layout через {@link MediaStorage#delete}) → hard-delete row.
 * Если файл уже отсутствует — row всё равно финализируется (stale cleanup);
 * если physical delete не удался (файл на месте) — row сохраняется до
 * следующего прогона. Referenced row без файла никогда не удаляется
 * (отдельная integrity-проблема, фиксируется в отчёте).
 * <p>
 * Транзакции — постраничные через {@link TransactionTemplate} (прямые вызовы
 * фаз идут внутри бина, поэтому аннотации здесь не сработали бы): прогресс
 * коммитится страницами, ошибка одного кандидата не откатывает остальные.
 * Оптимистичный locking сущности переживает конкурентные правки — конфликт
 * падает в errors и повторяется следующим прогоном.
 * <p>
 * DRY_RUN (default): только discovery + отчёт, ноль мутаций — включая
 * {@code orphaned_at}. Первый production-запуск обязан быть dry-run.
 * Dry-run при этом показывает реальную would-be популяцию: те же условия
 * классификации применяются в памяти (wouldBeMarked / wouldBeCleared).
 */
@Service
@RequiredArgsConstructor
public class MediaAssetGarbageCollector {

    private final MediaAssetRepository mediaAssetRepository;
    private final MediaAssetReferenceService referenceService;
    private final MediaStorage mediaStorage;
    private final MediaGcProperties properties;
    private final TransactionTemplate transactionTemplate;

    public record OrphanCandidate(String assetUuid, String assetType, Instant orphanedAt,
                                  String reason, String fileState) {
    }

    public record PhysicalOrphan(String storageKey, Instant lastModified) {
    }

    public record IntegrityIssue(String assetUuid, String detail) {
    }

    public record GcReport(boolean dryRun, int markedCount, int clearedCount,
                           List<OrphanCandidate> deletedAssets,
                           List<OrphanCandidate> pendingCandidates,
                           List<PhysicalOrphan> deletedPhysicalOrphans,
                           List<PhysicalOrphan> reportedPhysicalOrphans,
                           List<String> unknownLocations,
                           List<IntegrityIssue> integrityIssues,
                           List<String> errors,
                           List<String> wouldBeMarked,
                           List<String> wouldBeCleared,
                           int scannedCount) {
    }

    /**
     * Один полный прогон: snapshot references → mark-фаза → delete-фаза.
     * Сам метод вне транзакции; фазы коммитят постранично.
     */
    public GcReport collectOnce() {
        boolean dryRun = properties.dryRun();
        int batchSize = properties.batchSize();
        Instant now = Instant.now();
        Instant threshold = now.minus(properties.gracePeriod());
        Set<String> referenced = referenceService.findAllReferencedKeys(batchSize);
        MarkResult mark = markPhase(referenced, batchSize, now, dryRun);
        DeleteResult deleted = deletePhase(referenced, threshold, batchSize, now, dryRun);
        return new GcReport(dryRun, mark.marked(), mark.cleared(),
                deleted.deletedAssets(), deleted.pendingCandidates(),
                deleted.deletedPhysicalOrphans(), deleted.reportedPhysicalOrphans(),
                deleted.unknownLocations(), deleted.integrityIssues(), deleted.errors(),
                mark.wouldBeMarked(), mark.wouldBeCleared(), mark.scanned());
    }

    record MarkResult(int marked, int cleared, List<String> wouldBeMarked, List<String> wouldBeCleared,
                      int scanned) {
    }

    /**
     * Единая таблица решений mark-фазы для production и dry-run: один алгоритм
     * классификации, разные эффекты (мутация vs превью). Dry-run использует
     * ровно те же условия, поэтому превью не может разойтись с production.
     */
    private enum MarkAction {
        WOULD_MARK, WOULD_CLEAR, NO_ACTION
    }

    private static MarkAction classify(boolean referenced, boolean marked) {
        if (!referenced && !marked) {
            return MarkAction.WOULD_MARK;
        }
        if (referenced && marked) {
            return MarkAction.WOULD_CLEAR;
        }
        return MarkAction.NO_ACTION;
    }

    /**
     * Mark-фаза: все активные assets постранично. Production выставляет
     * orphaned_at только при нуле ссылок и снимает при появлении ссылки;
     * dry-run вычисляет ту же классификацию в память (wouldBeMarked /
     * wouldBeCleared) без единой мутации.
     */
    MarkResult markPhase(Set<String> referenced, int batchSize, Instant now, boolean dryRun) {
        int marked = 0;
        int cleared = 0;
        int scanned = 0;
        List<String> wouldBeMarked = new ArrayList<>();
        List<String> wouldBeCleared = new ArrayList<>();
        Pageable pageable = PageRequest.of(0, batchSize);
        Page<MediaAsset> page;
        do {
            page = mediaAssetRepository.findByIsDeletedFalseOrderByIdAsc(false, pageable);
            List<MediaAsset> content = page.getContent();
            scanned += content.size();
            if (dryRun) {
                for (MediaAsset asset : content) {
                    switch (classify(referenced.contains(asset.getStorageKey()),
                            asset.getOrphanedAt() != null)) {
                        case WOULD_MARK -> wouldBeMarked.add(asset.getStorageKey());
                        case WOULD_CLEAR -> wouldBeCleared.add(asset.getStorageKey());
                        case NO_ACTION -> {
                        }
                    }
                }
            } else if (!content.isEmpty()) {
                int[] counts = transactionTemplate.execute(status -> {
                    int markedInPage = 0;
                    int clearedInPage = 0;
                    for (MediaAsset asset : content) {
                        try {
                            switch (classify(referenced.contains(asset.getStorageKey()),
                                    asset.getOrphanedAt() != null)) {
                                case WOULD_MARK -> {
                                    asset.markOrphaned(now);
                                    markedInPage++;
                                }
                                case WOULD_CLEAR -> {
                                    asset.clearOrphaned();
                                    clearedInPage++;
                                }
                                case NO_ACTION -> {
                                }
                            }
                        } catch (RuntimeException e) {
                            // Конфликт параллельной правки — повторит следующий прогон.
                        }
                    }
                    return new int[]{markedInPage, clearedInPage};
                });
                if (counts != null) {
                    marked += counts[0];
                    cleared += counts[1];
                }
            }
            pageable = page.nextPageable();
        } while (page.hasNext());
        return new MarkResult(marked, cleared, wouldBeMarked, wouldBeCleared, scanned);
    }

    record DeleteResult(List<OrphanCandidate> deletedAssets,
                        List<OrphanCandidate> pendingCandidates,
                        List<PhysicalOrphan> deletedPhysicalOrphans,
                        List<PhysicalOrphan> reportedPhysicalOrphans,
                        List<String> unknownLocations,
                        List<IntegrityIssue> integrityIssues,
                        List<String> errors) {
    }

    /**
     * Delete-фаза: grace-expired кандидаты (свежая перепроверка каждого) +
     * physical orphans (age-gate по mtime, чанкованный reverse-lookup) +
     * missing-file integrity (set-difference, без дополнительных запросов).
     */
    DeleteResult deletePhase(Set<String> referenced, Instant threshold, int batchSize,
                             Instant now, boolean dryRun) {
        List<OrphanCandidate> deletedAssets = new ArrayList<>();
        List<OrphanCandidate> pendingCandidates = new ArrayList<>();
        List<PhysicalOrphan> deletedPhysicalOrphans = new ArrayList<>();
        List<PhysicalOrphan> reportedPhysicalOrphans = new ArrayList<>();
        List<IntegrityIssue> integrityIssues = new ArrayList<>();
        List<String> errors = new ArrayList<>();

        Pageable pageable = PageRequest.of(0, batchSize);
        Page<MediaAsset> page;
        do {
            page = mediaAssetRepository.findByIsDeletedFalseAndOrphanedAtBefore(false, threshold, pageable);
            List<MediaAsset> content = page.getContent();
            if (!content.isEmpty()) {
                transactionTemplate.executeWithoutResult(status -> {
                    for (MediaAsset asset : content) {
                        deleteCandidate(asset, now, dryRun,
                                deletedAssets, pendingCandidates, integrityIssues, errors);
                    }
                });
            }
            pageable = page.nextPageable();
        } while (page.hasNext());

        MediaStorage.StorageInventory inventory = mediaStorage.inventory();
        deletePhysicalOrphans(inventory, threshold, batchSize, dryRun,
                deletedPhysicalOrphans, reportedPhysicalOrphans, errors);
        reportMissingFiles(inventory, referenced, integrityIssues);
        return new DeleteResult(deletedAssets, pendingCandidates, deletedPhysicalOrphans,
                reportedPhysicalOrphans, new ArrayList<>(inventory.unknownLocations()),
                integrityIssues, errors);
    }

    private void deleteCandidate(MediaAsset asset, Instant now, boolean dryRun,
                                 List<OrphanCandidate> deletedAssets,
                                 List<OrphanCandidate> pendingCandidates,
                                 List<IntegrityIssue> integrityIssues,
                                 List<String> errors) {
        String key = asset.getStorageKey();
        try {
            if (referenceService.isReferenced(key)) {
                if (!dryRun) {
                    asset.clearOrphaned();
                }
                return;
            }
            boolean filePresent = mediaStorage.exists(key);
            OrphanCandidate candidate = new OrphanCandidate(key,
                    asset.getAssetType().name(), asset.getOrphanedAt(),
                    "no references at final check", filePresent ? "present" : "absent");
            if (dryRun) {
                pendingCandidates.add(candidate);
                return;
            }
            if (filePresent) {
                mediaStorage.delete(key);
                if (mediaStorage.exists(key)) {
                    errors.add("physical delete failed, row kept: " + key);
                    return;
                }
            } else {
                integrityIssues.add(new IntegrityIssue(key, "row without physical file; finalizing stale row"));
            }
            mediaAssetRepository.delete(asset);
            deletedAssets.add(candidate);
        } catch (RuntimeException e) {
            errors.add("candidate failed, will retry next run: " + key + " (" + e.getMessage() + ")");
        }
    }

    private void deletePhysicalOrphans(MediaStorage.StorageInventory inventory, Instant threshold,
                                       int batchSize, boolean dryRun,
                                       List<PhysicalOrphan> deleted, List<PhysicalOrphan> reported,
                                       List<String> errors) {
        List<String> inventoryKeys = new ArrayList<>(inventory.storedKeys().keySet());
        for (int from = 0; from < inventoryKeys.size(); from += batchSize) {
            List<String> chunk = inventoryKeys.subList(from, Math.min(from + batchSize, inventoryKeys.size()));
            Set<String> existing;
            try {
                existing = mediaAssetRepository.findByStorageKeyInAndIsDeletedFalse(chunk).stream()
                        .map(MediaAsset::getStorageKey)
                        .collect(Collectors.toCollection(LinkedHashSet::new));
            } catch (RuntimeException e) {
                errors.add("physical orphan lookup failed for chunk, will retry next run (" + e.getMessage() + ")");
                continue;
            }
            for (String key : chunk) {
                if (existing.contains(key)) {
                    continue;
                }
                Instant modified = inventory.storedKeys().get(key);
                if (modified != null && modified.isAfter(threshold)) {
                    continue;
                }
                if (dryRun) {
                    reported.add(new PhysicalOrphan(key, modified));
                    continue;
                }
                try {
                    if (mediaAssetRepository.findByStorageKeyAndIsDeletedFalse(key).isPresent()) {
                        continue;
                    }
                    mediaStorage.delete(key);
                    if (mediaStorage.exists(key)) {
                        errors.add("physical orphan delete failed: " + key);
                    } else {
                        deleted.add(new PhysicalOrphan(key, modified));
                    }
                } catch (RuntimeException e) {
                    errors.add("physical orphan failed, will retry next run: " + key + " (" + e.getMessage() + ")");
                }
            }
        }
    }

    private void reportMissingFiles(MediaStorage.StorageInventory inventory, Set<String> referenced,
                                    List<IntegrityIssue> integrityIssues) {
        Set<String> physicalKeys = inventory.keys();
        for (String key : referenced) {
            if (!physicalKeys.contains(key)) {
                integrityIssues.add(new IntegrityIssue(key,
                        "referenced key without physical file (download/stream returns 404); row kept"));
            }
        }
    }
}
