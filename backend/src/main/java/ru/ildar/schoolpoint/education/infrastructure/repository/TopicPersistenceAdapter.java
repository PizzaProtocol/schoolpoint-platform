package ru.ildar.schoolpoint.education.infrastructure.repository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.Optional;

/**
 * Adapter implementing {@link TopicPersistencePort}.
 * Delegates to {@link EducationTopicRepository} for school-scoped topic lookups.
 */
@Component
@RequiredArgsConstructor
public class TopicPersistenceAdapter implements TopicPersistencePort {

    private final EducationTopicRepository educationTopicRepository;

    @Override
    public Optional<Topic> findByIdAndSchoolId(Long topicId, Long schoolId) {
        if (schoolId == null) {
            return educationTopicRepository.findSystemTopicById(topicId);
        }
        return educationTopicRepository.findByIdAndSchoolId(topicId, schoolId);
    }

    @Override
    public Optional<Topic> findSystemTopicById(Long topicId) {
        return educationTopicRepository.findSystemTopicById(topicId);
    }
}
