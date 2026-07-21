package ru.ildar.schoolpoint.title.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.title.entity.TitleRarityEntity;

import java.util.List;
import java.util.Optional;

public interface TitleRarityRepository extends JpaRepository<TitleRarityEntity, Long> {

    Optional<TitleRarityEntity> findByCode(String code);

    boolean existsByCode(String code);

    List<TitleRarityEntity> findByActiveTrueOrderByPriorityAsc();
}
