package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.profile.entity.TeacherProfileEntity;

import java.util.Optional;

public interface TeacherProfileRepository extends JpaRepository<TeacherProfileEntity, Long> {

    Optional<TeacherProfileEntity> findByUser_Id(Long userId);
}