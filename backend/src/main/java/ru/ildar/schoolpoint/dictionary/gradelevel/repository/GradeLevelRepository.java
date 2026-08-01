package ru.ildar.schoolpoint.dictionary.gradelevel.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;

import java.util.List;
import java.util.Optional;

public interface GradeLevelRepository extends JpaRepository<GradeLevelEntity, Long> {

    Page<GradeLevelEntity> findByIsDeletedFalse(Pageable pageable);

    @Query(value = "SELECT g FROM GradeLevelEntity g LEFT JOIN FETCH g.educationSystem WHERE g.isDeleted = false " +
           "AND (:educationSystemId IS NULL OR g.educationSystem.id = :educationSystemId) " +
           "AND (:name IS NULL OR LOWER(g.name) LIKE LOWER(CONCAT('%', cast(:name as string), '%'))) " +
           "AND (:isActive IS NULL OR g.isActive = :isActive)",
           countQuery = "SELECT COUNT(g) FROM GradeLevelEntity g WHERE g.isDeleted = false " +
           "AND (:educationSystemId IS NULL OR g.educationSystem.id = :educationSystemId) " +
           "AND (:name IS NULL OR LOWER(g.name) LIKE LOWER(CONCAT('%', cast(:name as string), '%'))) " +
           "AND (:isActive IS NULL OR g.isActive = :isActive)")
    Page<GradeLevelEntity> search(@Param("educationSystemId") Long educationSystemId,
                                  @Param("name") String name,
                                  @Param("isActive") Boolean isActive,
                                  Pageable pageable);

    Optional<GradeLevelEntity> findByIdAndIsDeletedFalse(Long id);

    boolean existsByCodeAndEducationSystemIdAndIsDeletedFalse(String code, Long educationSystemId);

    List<GradeLevelEntity> findByEducationSystemIdAndIsDeletedFalseOrderBySortOrderAsc(Long educationSystemId);
}
