package ru.ildar.schoolpoint.education.application.port.out;

import ru.ildar.schoolpoint.education.domain.model.Topic;

import java.util.Optional;

/**
 * Outbound port for Topic persistence operations.
 *
 * <p>Provides school-scoped topic lookup that enforces multi-tenancy
 * by verifying the topic's education system is accessible to the school
 * through the SchoolClass → EducationSystem relationship.
 */
public interface TopicPersistencePort {

    /**
     * School-scoped topic lookup. Returns the topic if it exists,
     * is not deleted, and its education system is used by the given school.
     *
     * @param topicId  the topic ID
     * @param schoolId the school ID (nullable for system-wide context)
     * @return the topic if accessible, empty otherwise
     */
    Optional<Topic> findByIdAndSchoolId(Long topicId, Long schoolId);

    /**
     * System-scoped topic lookup. Returns the topic if it exists,
     * is not deleted, and has no school restriction (system-wide topic).
     *
     * @param topicId the topic ID
     * @return the topic if it is a system-wide topic, empty otherwise
     */
    Optional<Topic> findSystemTopicById(Long topicId);
}
