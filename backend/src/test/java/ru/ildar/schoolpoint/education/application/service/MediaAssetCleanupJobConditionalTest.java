package ru.ildar.schoolpoint.education.application.service;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.time.Clock;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class MediaAssetCleanupJobConditionalTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withBean(MediaAssetGarbageCollector.class, () -> mock(MediaAssetGarbageCollector.class))
            .withBean(Clock.class, Clock::systemUTC)
            .withBean(ru.ildar.schoolpoint.media.config.MediaGcProperties.class,
                    () -> new ru.ildar.schoolpoint.media.config.MediaGcProperties(
                            true, true, Duration.ofDays(30), 500, "0 0 4 * * ?"))
            .withBean(MeterRegistry.class, SimpleMeterRegistry::new)
            .withUserConfiguration(MediaAssetCleanupJob.class);

    @Test
    void jobEnabledByDefault() {
        runner.run(context -> assertThat(context).hasSingleBean(MediaAssetCleanupJob.class));
    }

    @Test
    void jobEnabledExplicitly() {
        runner.withPropertyValues("schoolpoint.media.gc.enabled=true")
                .run(context -> assertThat(context).hasSingleBean(MediaAssetCleanupJob.class));
    }

    @Test
    void jobDisabled() {
        runner.withPropertyValues("schoolpoint.media.gc.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(MediaAssetCleanupJob.class));
    }
}
