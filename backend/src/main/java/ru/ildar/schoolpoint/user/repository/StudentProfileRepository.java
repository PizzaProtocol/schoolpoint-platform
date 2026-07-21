package ru.ildar.schoolpoint.user.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.util.Optional;

public interface StudentProfileRepository extends JpaRepository<StudentProfileEntity, Long> {
    Optional<StudentProfileEntity> findByUser_Id(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM StudentProfileEntity s WHERE s.user.id = :userId")
    Optional<StudentProfileEntity> findByUserIdForUpdate(Long userId);
}
