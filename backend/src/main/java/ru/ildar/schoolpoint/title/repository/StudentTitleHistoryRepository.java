package ru.ildar.schoolpoint.title.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.title.entity.StudentTitleHistoryEntity;
import ru.ildar.schoolpoint.title.entity.TitleEntity;

import java.util.Set;

public interface StudentTitleHistoryRepository extends JpaRepository<StudentTitleHistoryEntity, Long> {

    @Query("SELECT h.title.code FROM StudentTitleHistoryEntity h WHERE h.studentProfile.id = :studentProfileId")
    Set<String> findTitleCodesByStudentProfileId(Long studentProfileId);

    boolean existsByStudentProfileIdAndTitle(Long studentProfileId, TitleEntity title);
}
