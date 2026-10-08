package ru.ildar.schoolpoint.education.application.port.out;

import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;

/**
 * Outbound port for {@link PdfExerciseAttemptEntity} persistence.
 *
 * <p>Attempts are append-only: one row per student submit, never updated.
 */
public interface PdfExerciseAttemptPersistencePort {

    <S extends PdfExerciseAttemptEntity> S save(S attempt);
}
