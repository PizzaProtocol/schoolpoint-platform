package ru.ildar.schoolpoint.education.application.code;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.infrastructure.sequence.TopicSequenceRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TopicCodeGeneratorImplTest {

    @Mock
    private TopicSequenceRepository topicSequenceRepository;

    @Mock
    private TopicCodeFormatter topicCodeFormatter;

    @InjectMocks
    private TopicCodeGeneratorImpl generator;

    @Test
    void generate_usesSequenceValueAndFormatter() {
        when(topicSequenceRepository.nextValue()).thenReturn(7L);
        when(topicCodeFormatter.format(7L)).thenReturn("TOP-000007");

        assertThat(generator.generate()).isEqualTo("TOP-000007");
    }
}
