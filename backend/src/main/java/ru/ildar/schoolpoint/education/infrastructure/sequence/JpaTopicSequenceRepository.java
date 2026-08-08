package ru.ildar.schoolpoint.education.infrastructure.sequence;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Repository;

@Repository
public class JpaTopicSequenceRepository implements TopicSequenceRepository {

    private static final String NEXT_VALUE_QUERY = "SELECT nextval('topic_code_seq')";

    private final EntityManager entityManager;

    public JpaTopicSequenceRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public long nextValue() {
        return ((Number) entityManager.createNativeQuery(NEXT_VALUE_QUERY).getSingleResult()).longValue();
    }
}
