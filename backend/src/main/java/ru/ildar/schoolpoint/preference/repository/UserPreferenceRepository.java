package ru.ildar.schoolpoint.preference.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.preference.entity.UserPreferenceEntity;

import java.util.Optional;

public interface UserPreferenceRepository extends JpaRepository<UserPreferenceEntity, Long> {

    Optional<UserPreferenceEntity> findByUserId(Long userId);

    boolean existsByUserId(Long userId);
}
