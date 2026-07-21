package ru.ildar.schoolpoint.question.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;
import ru.ildar.schoolpoint.question.enums.QuestionFlowType;

import java.util.Optional;

public interface QuestionRepository extends JpaRepository<QuestionEntity, Long> {

    Optional<QuestionEntity> findByIdAndActiveTrue(Long id);

    long countByActiveTrueAndFlowType(QuestionFlowType flowType);
}
