package ru.ildar.schoolpoint.education.application.code;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.infrastructure.sequence.TopicSequenceRepository;

@Service
@RequiredArgsConstructor
public class TopicCodeGeneratorImpl implements TopicCodeGenerator {

    private final TopicSequenceRepository topicSequenceRepository;
    private final TopicCodeFormatter topicCodeFormatter;

    @Override
    public String generate() {
        return topicCodeFormatter.format(topicSequenceRepository.nextValue());
    }
}
