package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.ExerciseAudioDocumentPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Package-private JPA repository for {@link ExerciseAudioDocumentEntity}.
 */
@Repository
interface ExerciseAudioDocumentRepository extends JpaRepository<ExerciseAudioDocumentEntity, UUID>,
        ExerciseAudioDocumentPersistencePort {

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.id = :audioId AND d.exercise.id = :exerciseId AND d.isDeleted = false")
    @Override
    Optional<ExerciseAudioDocumentEntity> findByIdAndExerciseIdAndIsDeletedFalse(
            @Param("audioId") UUID audioId,
            @Param("exerciseId") Long exerciseId);

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.exercise.id = :exerciseId AND d.isDeleted = false ORDER BY d.sortOrder ASC, d.createdAt ASC")
    @Override
    List<ExerciseAudioDocumentEntity> findByExerciseIdAndIsDeletedFalseOrderBySortOrder(
            @Param("exerciseId") Long exerciseId);
}
