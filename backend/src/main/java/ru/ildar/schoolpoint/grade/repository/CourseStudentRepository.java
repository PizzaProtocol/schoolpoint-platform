package ru.ildar.schoolpoint.grade.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.grade.entity.CourseStudentEntity;

public interface CourseStudentRepository extends JpaRepository<CourseStudentEntity, Long> {

    boolean existsByCourseIdAndStudent_User_IdAndActiveTrue(
            Long courseId,
            Long studentUserId
    );

    boolean existsByCourseIdAndStudentIdAndActiveTrue(
            Long courseId,
            Long studentId
    );
}