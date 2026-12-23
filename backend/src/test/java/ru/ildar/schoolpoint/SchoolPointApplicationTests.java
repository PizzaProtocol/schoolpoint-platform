package ru.ildar.schoolpoint;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import ru.ildar.schoolpoint.education.application.service.AggregateCalculationService;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
class SchoolPointApplicationTests {

    @Autowired
    private AggregateCalculationService aggregateCalculationService;

    @Test
    void contextLoads() {
    }

    @Test
    void aggregateCalculationServiceBean_hasExpectedDefaultLessonsPerTopic() {
        assertThat(aggregateCalculationService).isNotNull();
        assertThat(ReflectionTestUtils.getField(aggregateCalculationService, "defaultLessonsPerTopic"))
                .isEqualTo(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
    }

}
