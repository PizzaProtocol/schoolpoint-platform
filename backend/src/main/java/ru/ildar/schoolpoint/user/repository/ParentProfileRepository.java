package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.profile.entity.ParentProfileEntity;

import java.util.Optional;

public interface ParentProfileRepository extends JpaRepository<ParentProfileEntity, Long> {

    boolean existsById(Long userId);

    Optional<ParentProfileEntity> findByUser_Id(Long userId);
}