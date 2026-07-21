package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatusHistory;

import java.util.List;

/**
 * Append-only audit log for user status transitions.
 *
 * <p>Reads are expected to be ordered by {@code changedAt} descending for
 * timeline-style displays.
 */
public interface UserStatusHistoryRepository extends JpaRepository<UserStatusHistory, Long> {

    List<UserStatusHistory> findAllByUserOrderByChangedAtDesc(UserEntity user);
}
