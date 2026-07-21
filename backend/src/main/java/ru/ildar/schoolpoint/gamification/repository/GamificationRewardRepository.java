package ru.ildar.schoolpoint.gamification.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.gamification.entity.GamificationRewardEntity;
import ru.ildar.schoolpoint.gamification.reward.RewardType;

import java.util.List;

@Repository
public interface GamificationRewardRepository extends JpaRepository<GamificationRewardEntity, Long> {

    List<GamificationRewardEntity> findByRewardTypeAndActiveTrueOrderByPriorityDesc(RewardType rewardType);

    GamificationRewardEntity findByCode(String code);
}
