package ru.ildar.schoolpoint.course.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;

import java.util.Optional;

@Repository
public interface CourseRepository extends JpaRepository<CourseEntity, Long> {

    Optional<CourseEntity> findByIdAndTeacherId(Long id, Long teacherId);

    Optional<CourseEntity> findBySubject_IdAndTeacher_Id(
            Long subjectId,
            Long teacherId
    );

    boolean existsBySubject_IdAndTeacher_Id(
            Long subjectId,
            Long teacherId
    );
}
