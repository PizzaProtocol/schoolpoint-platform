package ru.ildar.schoolpoint.achievement.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.achievement.entity.StudentAchievementEntity;

import java.util.List;
import java.util.Set;

public interface StudentAchievementRepository extends JpaRepository<StudentAchievementEntity, Long> {

    boolean existsByStudentProfileIdAndAchievement_Code(Long studentProfileId, String achievementCode);

    boolean existsByStudentProfileIdAndAchievementId(Long studentProfileId, Long achievementId);

    List<StudentAchievementEntity> findByStudentProfileId(Long studentProfileId);

    @Query("SELECT sa.achievement.code FROM StudentAchievementEntity sa WHERE sa.studentProfile.id = :studentProfileId")
    Set<String> findAchievementCodesByStudentProfileId(@Param("studentProfileId") Long studentProfileId);
}
