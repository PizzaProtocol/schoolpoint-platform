package ru.ildar.schoolpoint.school.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.school.entity.SchoolClassEntity;

import java.util.List;

public interface SchoolClassRepository extends JpaRepository<SchoolClassEntity, Long> {

    @Query("SELECT sc FROM SchoolClassEntity sc JOIN FETCH sc.classTemplate ct JOIN FETCH ct.gradeLevel JOIN FETCH ct.classLetter ORDER BY ct.gradeLevel.sortOrder, ct.classLetter.sortOrder")
    List<SchoolClassEntity> findAllOrdered();
}
