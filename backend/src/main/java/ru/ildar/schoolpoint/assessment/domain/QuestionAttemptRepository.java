package ru.ildar.schoolpoint.assessment.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QuestionAttemptRepository extends JpaRepository<QuestionAttemptEntity, UUID> {

    List<QuestionAttemptEntity> findByStudentIdAndQuestionVersionId(Long studentId, UUID questionVersionId);
}
