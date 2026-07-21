package ru.ildar.schoolpoint.common.infrastructure.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@EnableConfigurationProperties({OutboxProperties.class, RetryProperties.class})
public class OutboxConfiguration {

    @Bean
    public OutboxEventMapper outboxEventMapper(ObjectMapper objectMapper, EventTypeRegistry eventTypeRegistry) {
        return new OutboxEventMapper(objectMapper, eventTypeRegistry);
    }
}
