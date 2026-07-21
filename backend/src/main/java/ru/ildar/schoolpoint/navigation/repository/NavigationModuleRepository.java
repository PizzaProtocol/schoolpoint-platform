package ru.ildar.schoolpoint.navigation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.navigation.entity.NavigationModuleEntity;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.List;
import java.util.Optional;

@Repository
public interface NavigationModuleRepository extends JpaRepository<NavigationModuleEntity, Long> {

    List<NavigationModuleEntity> findAllByWorkspaceInOrderBySortOrderAsc(List<Workspace> workspaces);

    @Query("SELECT m FROM NavigationModuleEntity m " +
           "WHERE m.workspace IN :workspaces " +
           "AND m.active = true AND m.visible = true AND m.deleted = false " +
           "ORDER BY m.sortOrder ASC")
    List<NavigationModuleEntity> findActiveModules(@Param("workspaces") List<Workspace> workspaces);

    @Query("SELECT m FROM NavigationModuleEntity m " +
           "WHERE m.parentModule IS NULL " +
           "AND m.workspace IN :workspaces " +
           "AND m.active = true AND m.visible = true AND m.deleted = false " +
           "ORDER BY m.sortOrder ASC")
    List<NavigationModuleEntity> findRootModules(@Param("workspaces") List<Workspace> workspaces);

    @Query("SELECT m FROM NavigationModuleEntity m " +
           "WHERE m.parentModule.id = :parentId " +
           "AND m.active = true AND m.visible = true AND m.deleted = false " +
           "ORDER BY m.sortOrder ASC")
    List<NavigationModuleEntity> findChildren(@Param("parentId") Long parentId);

    Optional<NavigationModuleEntity> findByCode(String code);
}
