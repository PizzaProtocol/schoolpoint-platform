package ru.ildar.schoolpoint.dictionary.gradelevel.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

import java.util.List;
import java.util.Optional;

public interface GradeLevelRepository extends JpaRepository<GradeLevelEntity, Long> {
    List<GradeLevelEntity> findAllByActiveTrueOrderByLevelAsc();
    Optional<GradeLevelEntity> findByLevel(Integer level);
    Optional<GradeLevelEntity> findByCode(String code);
    boolean existsByLevel(Integer level);
    boolean existsByCode(String code);
}
