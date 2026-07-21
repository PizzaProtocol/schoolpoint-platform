package ru.ildar.schoolpoint.dictionary.gradevalue.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;

import java.util.List;

public interface GradeValueRepository extends JpaRepository<GradeValueEntity, Long> {

    List<GradeValueEntity> findByScaleIdOrderBySortOrderAsc(Long scaleId);

    boolean existsByGradeValueAndScaleId(Integer gradeValue, Long scaleId);

    boolean existsByScale(GradeScaleEntity scale);

    boolean existsByScaleIdAndLabelIgnoreCase(Long scaleId, String label);

    List<GradeValueEntity> findAllByOrderBySortOrderAsc();
}
