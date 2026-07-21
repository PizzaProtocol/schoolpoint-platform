package ru.ildar.schoolpoint.achievement.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.achievement.entity.AchievementEntity;

import java.util.List;
import java.util.Optional;

public interface AchievementRepository extends JpaRepository<AchievementEntity, Long> {

    Optional<AchievementEntity> findByCode(String code);

    boolean existsByCode(String code);

    List<AchievementEntity> findByActiveTrue();
}
