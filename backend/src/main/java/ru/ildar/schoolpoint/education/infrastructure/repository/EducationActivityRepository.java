package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Activity;

import java.util.Optional;

@Repository
public interface EducationActivityRepository extends JpaRepository<Activity, Long> {

    Optional<Activity> findByIdAndIsDeletedFalse(Long id);
}
