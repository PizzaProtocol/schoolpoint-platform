package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.user.entity.UserSettingsEntity;

import java.util.Optional;

/**
 * Repository for {@link UserSettingsEntity}.
 *
 * <p>The 1:1 relationship with {@code UserEntity} is enforced by the database
 * via {@code UNIQUE(user_id)}, so {@link #findByUserId(Long)} returns at most
 * one record.
 */
public interface UserSettingsRepository extends JpaRepository<UserSettingsEntity, Long> {

    /**
     * Looks up settings by the owning user's id.
     *
     * @param userId the user id
     * @return settings record, or empty if the user has no settings yet
     */
    Optional<UserSettingsEntity> findByUserId(Long userId);

    /**
     * Returns true if a settings record exists for the given user.
     *
     * @param userId the user id
     */
    boolean existsByUserId(Long userId);
}
