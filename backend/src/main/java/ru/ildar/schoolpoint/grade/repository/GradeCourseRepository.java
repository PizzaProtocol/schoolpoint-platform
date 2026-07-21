package ru.ildar.schoolpoint.grade.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;

import java.util.Optional;

public interface GradeCourseRepository extends JpaRepository<CourseEntity, Long> {
    Optional<CourseEntity> findBySubject_IdAndTeacher_Id(Long subjectId, Long teacherId);

    boolean existsBySubject_IdAndTeacher_Id(Long subjectId, Long teacherId);
}
