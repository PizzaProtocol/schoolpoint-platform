package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAttemptPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;

import java.util.UUID;

/**
 * Package-private JPA repository for {@link PdfExerciseAttemptEntity}.
 * <p>
 * Accessed exclusively through {@link PdfExerciseAttemptPersistencePort}.
 */
@Repository
interface PdfExerciseAttemptRepository extends JpaRepository<PdfExerciseAttemptEntity, UUID>,
        PdfExerciseAttemptPersistencePort {
}
