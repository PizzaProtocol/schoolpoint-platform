package ru.ildar.schoolpoint.onboarding.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.onboarding.entity.QuizQuestionEntity;

import java.util.List;

public interface QuizQuestionRepository extends JpaRepository<QuizQuestionEntity, Long> {
    List<QuizQuestionEntity> findByGradeLevel(Integer gradeLevel);
    List<QuizQuestionEntity> findTop3ByGradeLevel(Integer gradeLevel); // MVP fallback
}