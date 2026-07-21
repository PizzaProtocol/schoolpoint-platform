package ru.ildar.schoolpoint.grade.rule.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.grade.rule.entity.GradeRuleEntity;

import java.util.Optional;

public interface GradeRuleRepository  extends JpaRepository<GradeRuleEntity, Long> {
    Optional<GradeRuleEntity> findByGradeValue(Integer gradeValue);

}

