package ru.ildar.schoolpoint.education.application.service;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.slf4j.LoggerFactory;
import ru.ildar.schoolpoint.media.config.MediaGcProperties;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaAssetCleanupJob: summary, метрики и длительность прогона")
class MediaAssetCleanupJobTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-10-08T10:00:00Z");

    @Mock
    private MediaAssetGarbageCollector garbageCollector;

    private static MediaGcProperties properties(boolean dryRun) {
        return new MediaGcProperties(true, dryRun, Duration.ofDays(30), 500, "0 0 4 * * ?");
    }

    private static MediaAssetGarbageCollector.GcReport report(boolean dryRun) {
        return new MediaAssetGarbageCollector.GcReport(
                dryRun, 5, 2, List.of(), List.of(), List.of(), List.of(),
                List.of("mystery.bin"), List.of(), List.of(),
                List.of("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), List.of(), 100);
    }

    private MediaAssetCleanupJob job(boolean dryRun, MeterRegistry registry) {
        return new MediaAssetCleanupJob(garbageCollector, Clock.fixed(FIXED_NOW, ZoneOffset.UTC),
                properties(dryRun), registry);
    }

    @Test
    @DisplayName("DRY_RUN: summary содержит mode, scanned, would-be, duration; мутаций нет")
    void dryRunSummaryLoggedWithModeAndDuration() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        when(garbageCollector.collectOnce()).thenReturn(report(true));

        Logger logger = (Logger) LoggerFactory.getLogger(MediaAssetCleanupJob.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            job(true, registry).collectMediaGarbage();
        } finally {
            logger.detachAppender(appender);
        }

        verify(garbageCollector, times(1)).collectOnce();
        List<String> messages = appender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
        assertThat(messages).anyMatch(message ->
                message.contains("mode=DRY_RUN")
                        && message.contains("scanned=100")
                        && message.contains("wouldBeMarked=1")
                        && message.contains("deleted=0")
                        && message.contains("durationMs=0")
                        && message.contains("startedAt="));
        assertThat(messages).anyMatch(message ->
                message.contains("would mark orphan")
                        && message.contains("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"));
        assertThat(registry.counter("media.gc.runs", "mode", "dry_run").count()).isEqualTo(1.0);
        assertThat(registry.counter("media.gc.runs", "mode", "live").count()).isZero();
        assertThat(registry.timer("media.gc.run.duration").count()).isEqualTo(1);
    }

    @Test
    @DisplayName("LIVE: summary содержит mode=LIVE и метрики удалений/ошибок")
    void liveSummaryLoggedWithModeAndMetrics() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        MediaAssetGarbageCollector.GcReport live = new MediaAssetGarbageCollector.GcReport(
                false, 5, 2,
                List.of(new MediaAssetGarbageCollector.OrphanCandidate(
                        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "AUDIO", FIXED_NOW,
                        "no references at final check", "present")),
                List.of(), List.of(), List.of(), List.of(), List.of(),
                List.of("boom"), List.of(), List.of(), 50);
        when(garbageCollector.collectOnce()).thenReturn(live);

        Logger logger = (Logger) LoggerFactory.getLogger(MediaAssetCleanupJob.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            job(false, registry).collectMediaGarbage();
        } finally {
            logger.detachAppender(appender);
        }

        List<String> messages = appender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
        assertThat(messages).anyMatch(message ->
                message.contains("mode=LIVE")
                        && message.contains("scanned=50")
                        && message.contains("deleted=1")
                        && message.contains("errors=1"));
        assertThat(messages).anyMatch(message -> message.contains("will retry next run")
                || message.contains("boom"));
        assertThat(registry.counter("media.gc.runs", "mode", "live").count()).isEqualTo(1.0);
        assertThat(registry.counter("media.gc.assets.deleted").count()).isEqualTo(1.0);
        assertThat(registry.counter("media.gc.errors").count()).isEqualTo(1.0);
    }

    @Test
    @DisplayName("Стартовый лог показывает effective configuration (без secrets)")
    void startupLogShowsEffectiveConfiguration() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        when(garbageCollector.collectOnce()).thenReturn(report(true));

        Logger logger = (Logger) LoggerFactory.getLogger(MediaAssetCleanupJob.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            job(true, registry).collectMediaGarbage();
        } finally {
            logger.detachAppender(appender);
        }

        List<String> messages = appender.list.stream()
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
        assertThat(messages).anyMatch(message ->
                message.contains("dryRun=true")
                        && message.contains("gracePeriod=PT720H")
                        && message.contains("batchSize=500")
                        && message.contains("cron=0 0 4 * * ?"));
    }
}
