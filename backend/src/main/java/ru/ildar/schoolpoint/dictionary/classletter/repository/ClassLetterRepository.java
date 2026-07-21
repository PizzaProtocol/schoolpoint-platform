package ru.ildar.schoolpoint.dictionary.classletter.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.dictionary.classletter.entity.ClassLetterEntity;

import java.util.List;
import java.util.Optional;

public interface ClassLetterRepository extends JpaRepository<ClassLetterEntity, Long> {

    Optional<ClassLetterEntity> findByCodeIgnoreCase(String code);

    List<ClassLetterEntity> findAllByActiveTrueOrderBySortOrderAscNameAsc();

    List<ClassLetterEntity> findAllByActiveFalseOrderBySortOrderAscNameAsc();

    List<ClassLetterEntity> findAllByOrderBySortOrderAscNameAsc();
}
