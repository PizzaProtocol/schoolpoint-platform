package ru.ildar.schoolpoint.feature.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.List;
import java.util.Optional;

@Repository
public interface PlatformFeatureRepository extends JpaRepository<PlatformFeatureEntity, Long> {

    Optional<PlatformFeatureEntity> findByCode(String code);

    @Query("SELECT f FROM PlatformFeatureEntity f WHERE f.deleted = false ORDER BY f.displayOrder ASC")
    List<PlatformFeatureEntity> findAllActive();

    @Query("SELECT f FROM PlatformFeatureEntity f WHERE f.deleted = false AND f.active = true AND f.workspace IN :workspaces ORDER BY f.displayOrder ASC")
    List<PlatformFeatureEntity> findByWorkspaces(@Param("workspaces") List<Workspace> workspaces);

    @Query("SELECT f FROM PlatformFeatureEntity f WHERE f.deleted = false AND f.active = true AND f.module.id = :moduleId ORDER BY f.displayOrder ASC")
    List<PlatformFeatureEntity> findByModuleId(@Param("moduleId") Long moduleId);

    @Query("SELECT f FROM PlatformFeatureEntity f WHERE f.deleted = false AND f.active = true AND (LOWER(f.code) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(f.titleKey) LIKE LOWER(CONCAT('%', :query, '%'))) ORDER BY f.searchWeight DESC")
    List<PlatformFeatureEntity> search(@Param("query") String query);

    boolean existsByCode(String code);

    @Query("SELECT COUNT(ni) FROM NavigationItemEntity ni WHERE ni.feature.id = :featureId AND ni.deleted = false")
    long countLinkedItems(@Param("featureId") Long featureId);
}
