package ru.ildar.schoolpoint.education.application.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.media.config.MediaGcProperties;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * Background job reference-aware GC для MediaAsset (Phase 5.4; observability — Phase 5.5).
 * <p>
 * Делегирует всю работу {@link MediaAssetGarbageCollector#collectOnce()},
 * здесь — только расписание, метрики, замер длительности и сводное логирование
 * отчёта. Request path (upload/save/publish) GC никогда не запускает.
 * Метрики следуют практике {@code EmailChangeCleanupScheduler}
 * (Counter + Timer через MeterRegistry, Clock инжектится).
 */
@Slf4j
@Component
@ConditionalOnProperty(name = "schoolpoint.media.gc.enabled", havingValue = "true", matchIfMissing = true)
public class MediaAssetCleanupJob {

    private static final String METRIC_PREFIX = "media.gc";

    private final MediaAssetGarbageCollector garbageCollector;
    private final Clock clock;
    private final MediaGcProperties properties;
    private final Counter runsDryRunCounter;
    private final Counter runsLiveCounter;
    private final Counter markedCounter;
    private final Counter clearedCounter;
    private final Counter assetsDeletedCounter;
    private final Counter filesDeletedCounter;
    private final Counter errorsCounter;
    private final Timer runTimer;

    public MediaAssetCleanupJob(MediaAssetGarbageCollector garbageCollector, Clock clock,
                                MediaGcProperties properties, MeterRegistry meterRegistry) {
        this.garbageCollector = garbageCollector;
        this.clock = clock;
        this.properties = properties;
        this.runsDryRunCounter = meterRegistry.counter(METRIC_PREFIX + ".runs", "mode", "dry_run");
        this.runsLiveCounter = meterRegistry.counter(METRIC_PREFIX + ".runs", "mode", "live");
        this.markedCounter = meterRegistry.counter(METRIC_PREFIX + ".assets.marked");
        this.clearedCounter = meterRegistry.counter(METRIC_PREFIX + ".assets.cleared");
        this.assetsDeletedCounter = meterRegistry.counter(METRIC_PREFIX + ".assets.deleted");
        this.filesDeletedCounter = meterRegistry.counter(METRIC_PREFIX + ".files.deleted");
        this.errorsCounter = meterRegistry.counter(METRIC_PREFIX + ".errors");
        this.runTimer = Timer.builder(METRIC_PREFIX + ".run.duration")
                .description("MediaAsset GC run duration")
                .register(meterRegistry);
    }

    @Scheduled(cron = "${schoolpoint.media.gc.cron:0 0 4 * * ?}")
    public void collectMediaGarbage() {
        log.info("MediaAsset GC configured: enabled={} dryRun={} gracePeriod={} batchSize={} cron={}",
                properties.enabled(), properties.dryRun(), properties.gracePeriod(),
                properties.batchSize(), properties.cron());
        Instant startedAt = clock.instant();
        MediaAssetGarbageCollector.GcReport report = garbageCollector.collectOnce();
        Instant finishedAt = clock.instant();
        Duration duration = Duration.between(startedAt, finishedAt);
        runTimer.record(duration);

        String mode = report.dryRun() ? "DRY_RUN" : "LIVE";
        if (report.dryRun()) {
            runsDryRunCounter.increment();
        } else {
            runsLiveCounter.increment();
        }
        markedCounter.increment(report.markedCount());
        clearedCounter.increment(report.clearedCount());
        assetsDeletedCounter.increment(report.deletedAssets().size());
        filesDeletedCounter.increment(report.deletedPhysicalOrphans().size());
        errorsCounter.increment(report.errors().size());

        log.info("MediaAsset GC completed: mode={} scanned={} wouldBeMarked={} wouldBeCleared={} "
                        + "marked={} cleared={} deleted={} physicalOrphansDeleted={} physicalOrphansReported={} "
                        + "unknownLocations={} integrityIssues={} errors={} durationMs={} startedAt={} finishedAt={}",
                mode, report.scannedCount(),
                report.wouldBeMarked().size(), report.wouldBeCleared().size(),
                report.markedCount(), report.clearedCount(), report.deletedAssets().size(),
                report.deletedPhysicalOrphans().size(), report.reportedPhysicalOrphans().size(),
                report.unknownLocations().size(), report.integrityIssues().size(), report.errors().size(),
                duration.toMillis(), startedAt, finishedAt);
        for (String key : report.wouldBeMarked()) {
            log.info("MediaAsset GC would mark orphan (dry-run preview, no mutation): assetUuid={}", key);
        }
        for (String key : report.wouldBeCleared()) {
            log.info("MediaAsset GC would clear orphan mark (dry-run preview, no mutation): assetUuid={}", key);
        }
        for (MediaAssetGarbageCollector.OrphanCandidate candidate : report.pendingCandidates()) {
            log.info("MediaAsset GC candidate: assetUuid={} assetType={} orphanedAt={} reason={} fileState={}",
                    candidate.assetUuid(), candidate.assetType(), candidate.orphanedAt(),
                    candidate.reason(), candidate.fileState());
        }
        for (MediaAssetGarbageCollector.OrphanCandidate candidate : report.deletedAssets()) {
            log.info("MediaAsset GC deleted: assetUuid={} assetType={} orphanedAt={} reason={} fileState={}",
                    candidate.assetUuid(), candidate.assetType(), candidate.orphanedAt(),
                    candidate.reason(), candidate.fileState());
        }
        for (MediaAssetGarbageCollector.PhysicalOrphan orphan : report.reportedPhysicalOrphans()) {
            log.info("MediaAsset GC physical orphan (row absent): storageKey={} lastModified={}",
                    orphan.storageKey(), orphan.lastModified());
        }
        for (MediaAssetGarbageCollector.PhysicalOrphan orphan : report.deletedPhysicalOrphans()) {
            log.info("MediaAsset GC physical orphan deleted: storageKey={} lastModified={}",
                    orphan.storageKey(), orphan.lastModified());
        }
        for (String unknown : report.unknownLocations()) {
            log.info("MediaAsset GC unknown file (never auto-deleted): {}", unknown);
        }
        for (MediaAssetGarbageCollector.IntegrityIssue issue : report.integrityIssues()) {
            log.warn("MediaAsset GC integrity issue: assetUuid={} detail={}",
                    issue.assetUuid(), issue.detail());
        }
        for (String error : report.errors()) {
            log.warn("MediaAsset GC error (will retry next run): {}", error);
        }
    }
}
