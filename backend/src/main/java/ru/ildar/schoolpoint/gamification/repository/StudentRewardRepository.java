package ru.ildar.schoolpoint.gamification.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.gamification.entity.StudentRewardEntity;

import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface StudentRewardRepository extends JpaRepository<StudentRewardEntity, Long> {

    @Query("SELECT DISTINCT sr.reward.code FROM StudentRewardEntity sr WHERE sr.studentProfile.id = :studentProfileId")
    Set<String> findRewardCodesByStudentProfileId(@Param("studentProfileId") Long studentProfileId);

    boolean existsByStudentProfileIdAndReward(Long studentProfileId, ru.ildar.schoolpoint.gamification.entity.GamificationRewardEntity reward);

    Optional<StudentRewardEntity> findByStudentProfileIdAndReward(Long studentProfileId, ru.ildar.schoolpoint.gamification.entity.GamificationRewardEntity reward);
}
