package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Homework;

import java.util.Optional;

@Repository
public interface EducationHomeworkRepository extends JpaRepository<Homework, Long> {

    Optional<Homework> findByIdAndIsDeletedFalse(Long id);

    Optional<Homework> findByLessonIdAndIsDeletedFalse(Long lessonId);

    boolean existsByLessonIdAndIsDeletedFalse(Long lessonId);
}
