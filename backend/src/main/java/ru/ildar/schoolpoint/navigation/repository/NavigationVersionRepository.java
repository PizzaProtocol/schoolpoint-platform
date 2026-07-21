package ru.ildar.schoolpoint.navigation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.navigation.entity.NavigationVersionEntity;

import java.util.Optional;

@Repository
public interface NavigationVersionRepository extends JpaRepository<NavigationVersionEntity, Boolean> {

    @Query("SELECT nv.version FROM NavigationVersionEntity nv WHERE nv.id = true")
    Optional<Long> findVersion();
}
