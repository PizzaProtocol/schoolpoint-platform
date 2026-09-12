package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.education.domain.model.TopicProposal;
import ru.ildar.schoolpoint.education.domain.model.TopicProposalStatus;

public interface TopicProposalRepository extends JpaRepository<TopicProposal, Long> {

    @Query("SELECT tp FROM TopicProposal tp WHERE tp.createdBy = :createdBy AND tp.status = :status ORDER BY tp.createdAt DESC")
    Page<TopicProposal> findMyByStatus(
            @Param("createdBy") Long createdBy,
            @Param("status") TopicProposalStatus status,
            Pageable pageable);

    @Query("SELECT tp FROM TopicProposal tp WHERE tp.createdBy = :createdBy ORDER BY tp.createdAt DESC")
    Page<TopicProposal> findMyAll(
            @Param("createdBy") Long createdBy,
            Pageable pageable);

    @Query("SELECT tp FROM TopicProposal tp WHERE tp.status = :status ORDER BY tp.createdAt DESC")
    Page<TopicProposal> findByStatus(
            @Param("status") TopicProposalStatus status,
            Pageable pageable);

    @Query("SELECT tp FROM TopicProposal tp ORDER BY tp.createdAt DESC")
    Page<TopicProposal> findAllOrdered(Pageable pageable);

    @Query("SELECT tp FROM TopicProposal tp WHERE tp.programGradeSubject.id = :pgsId AND tp.status = :status")
    Page<TopicProposal> findByPgsIdAndStatus(
            @Param("pgsId") Long pgsId,
            @Param("status") TopicProposalStatus status,
            Pageable pageable);
}
