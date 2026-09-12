package ru.ildar.schoolpoint.assessment.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionVersionRepository extends JpaRepository<QuestionVersionEntity, UUID> {

    @Query("""
            SELECT v
            FROM QuestionVersionEntity v
            JOIN FETCH v.question
            JOIN FETCH v.options
            WHERE v.id = :id
            """)
    Optional<QuestionVersionEntity> findByIdWithQuestionAndOptions(@Param("id") UUID id);

    @Query("""
            SELECT v
            FROM QuestionVersionEntity v
            JOIN FETCH v.options
            WHERE v.id IN :ids
            """)
    List<QuestionVersionEntity> findAllByIdWithOptions(@Param("ids") List<UUID> ids);

    @Query("""
            SELECT v
            FROM QuestionVersionEntity v
            JOIN FETCH v.question
            WHERE v.id = :id
            """)
    Optional<QuestionVersionEntity> findByIdWithQuestion(@Param("id") UUID id);
}
