package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import ru.ildar.schoolpoint.auth.security.PasswordEncoderConfig;
import ru.ildar.schoolpoint.user.repository.PasswordHistoryRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class PasswordHistoryRecorderConditionalTest {

    @TestConfiguration
    static class RecorderSupportConfig {
        @Bean
        PasswordHistoryRepository passwordHistoryRepository() {
            return mock(PasswordHistoryRepository.class);
        }
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(PasswordEncoderConfig.class, RecorderSupportConfig.class,
                    NoOpPasswordHistoryRecorder.class, JpaPasswordHistoryRecorder.class);

    @Test
    void historyDisabledByDefault_activatesNoOpRecorder() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(PasswordHistoryRecorder.class);
            assertThat(context).hasSingleBean(NoOpPasswordHistoryRecorder.class);
            assertThat(context).doesNotHaveBean(JpaPasswordHistoryRecorder.class);
        });
    }

    @Test
    void historyDisabledExplicitly_activatesNoOpRecorder() {
        runner.withPropertyValues("app.password.history.enabled=false").run(context -> {
            assertThat(context).hasSingleBean(PasswordHistoryRecorder.class);
            assertThat(context).hasSingleBean(NoOpPasswordHistoryRecorder.class);
            assertThat(context).doesNotHaveBean(JpaPasswordHistoryRecorder.class);
        });
    }

    @Test
    void historyEnabled_activatesJpaRecorder() {
        runner.withPropertyValues("app.password.history.enabled=true").run(context -> {
            assertThat(context).hasSingleBean(PasswordHistoryRecorder.class);
            assertThat(context).hasSingleBean(JpaPasswordHistoryRecorder.class);
            assertThat(context).doesNotHaveBean(NoOpPasswordHistoryRecorder.class);
        });
    }

    @Test
    void passwordEncoderBeanIsProvided() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(org.springframework.security.crypto.password.PasswordEncoder.class);
            String hash = context.getBean(org.springframework.security.crypto.password.PasswordEncoder.class)
                    .encode("RawPass123!");
            assertThat(context.getBean(org.springframework.security.crypto.password.PasswordEncoder.class)
                    .matches("RawPass123!", hash)).isTrue();
        });
    }
}
