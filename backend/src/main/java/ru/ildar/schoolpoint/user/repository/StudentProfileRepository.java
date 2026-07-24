package ru.ildar.schoolpoint.user.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.school.SchoolEntity;

import java.util.Optional;

public interface StudentProfileRepository extends JpaRepository<StudentProfileEntity, Long> {
    Optional<StudentProfileEntity> findByUser_Id(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM StudentProfileEntity s WHERE s.user.id = :userId")
    Optional<StudentProfileEntity> findByUserIdForUpdate(Long userId);

    @Query("""
            SELECT sp.school FROM StudentProfileEntity sp
            LEFT JOIN FETCH sp.school.organization
            LEFT JOIN FETCH sp.school.educationSystem
            WHERE sp.userId = :userId
            """)
    Optional<SchoolEntity> findSchoolByUserId(Long userId);
}
