package ru.ildar.schoolpoint.education.infrastructure.sequence;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Repository;

@Repository
public class JpaActivitySequenceRepository implements ActivitySequenceRepository {

    private static final String NEXT_VALUE_QUERY = "SELECT nextval('activity_code_seq')";

    private final EntityManager entityManager;

    public JpaActivitySequenceRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public long nextValue() {
        return ((Number) entityManager.createNativeQuery(NEXT_VALUE_QUERY).getSingleResult()).longValue();
    }
}
