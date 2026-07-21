package ru.ildar.schoolpoint.question.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.question.entity.QuestionPackEntity;

public interface QuestionPackRepository extends JpaRepository<QuestionPackEntity, Long> {
}
