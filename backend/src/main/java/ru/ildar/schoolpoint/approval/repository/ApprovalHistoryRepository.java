package ru.ildar.schoolpoint.approval.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.approval.entity.ApprovalHistoryEntity;

import java.util.List;

@Repository
public interface ApprovalHistoryRepository extends JpaRepository<ApprovalHistoryEntity, Long> {

    List<ApprovalHistoryEntity> findByRequestIdOrderByCreatedAtAsc(Long requestId);
}
