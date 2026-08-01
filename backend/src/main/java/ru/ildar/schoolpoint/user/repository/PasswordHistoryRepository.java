package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.user.entity.PasswordHistoryEntity;

import java.util.List;
import java.util.Optional;

/**
 * Repository for password history snapshots.
 */
public interface PasswordHistoryRepository extends JpaRepository<PasswordHistoryEntity, Long> {

    List<PasswordHistoryEntity> findByUserIdOrderByChangedAtDesc(Long userId);

    /**
     * Finds the most recent history entry for a user containing the given hash.
     * Ordering is deterministic: newest {@code changedAt} first, then highest {@code id}.
     * Used by future reuse-prevention policies.
     */
    Optional<PasswordHistoryEntity> findFirstByUserIdAndPasswordHashOrderByChangedAtDescIdDesc(
            Long userId, String passwordHash);
}
