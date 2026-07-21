package ru.ildar.schoolpoint.navigation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.List;
import java.util.Optional;

@Repository
public interface NavigationItemRepository extends JpaRepository<NavigationItemEntity, Long> {

    @Query("SELECT n FROM NavigationItemEntity n " +
           "WHERE n.deleted = false AND n.enabled = true " +
           "ORDER BY n.sortOrder ASC")
    List<NavigationItemEntity> findAllActive();

    @Query("SELECT n FROM NavigationItemEntity n " +
           "WHERE n.deleted = false AND n.enabled = true " +
           "AND (n.workspace IS NULL OR n.workspace IN :workspaces) " +
           "ORDER BY n.sortOrder ASC")
    List<NavigationItemEntity> findAllActiveByWorkspaces(@Param("workspaces") List<Workspace> workspaces);

    @Query("SELECT n FROM NavigationItemEntity n " +
           "WHERE n.deleted = false AND n.enabled = true " +
           "AND n.module.id IN :moduleIds " +
           "ORDER BY n.sortOrder ASC")
    List<NavigationItemEntity> findAllActiveByModuleIds(@Param("moduleIds") List<Long> moduleIds);

    @Query("SELECT n FROM NavigationItemEntity n " +
           "WHERE n.deleted = false AND n.enabled = true " +
           "AND n.module IS NULL " +
           "AND (n.workspace IS NULL OR n.workspace IN :workspaces) " +
           "ORDER BY n.sortOrder ASC")
    List<NavigationItemEntity> findAllActiveWithoutModule(@Param("workspaces") List<Workspace> workspaces);

    Optional<NavigationItemEntity> findByCode(String code);

    @Query("SELECT DISTINCT n FROM NavigationItemEntity n " +
           "LEFT JOIN FETCH n.screen " +
           "ORDER BY n.sortOrder ASC")
    List<NavigationItemEntity> findAllWithScreen();
}
