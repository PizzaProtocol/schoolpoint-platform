package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.profile.entity.TeacherProfileEntity;
import ru.ildar.schoolpoint.school.SchoolEntity;

import java.util.Optional;

public interface TeacherProfileRepository extends JpaRepository<TeacherProfileEntity, Long> {

    Optional<TeacherProfileEntity> findByUser_Id(Long userId);

    @Query("""
            SELECT tp.school FROM TeacherProfileEntity tp
            LEFT JOIN FETCH tp.school.organization
            LEFT JOIN FETCH tp.school.educationSystem
            WHERE tp.userId = :userId
            """)
    Optional<SchoolEntity> findSchoolByUserId(Long userId);
}