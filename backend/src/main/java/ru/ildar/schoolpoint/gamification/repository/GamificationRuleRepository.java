package ru.ildar.schoolpoint.gamification.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.gamification.entity.GamificationRuleEntity;
import ru.ildar.schoolpoint.gamification.rule.RuleType;

import java.util.List;

@Repository
public interface GamificationRuleRepository extends JpaRepository<GamificationRuleEntity, Long> {

    List<GamificationRuleEntity> findByActiveTrueOrderByPriorityDesc();

    List<GamificationRuleEntity> findByActiveTrueAndRuleTypeOrderByPriorityDesc(RuleType ruleType);

    GamificationRuleEntity findByCode(String code);
}
