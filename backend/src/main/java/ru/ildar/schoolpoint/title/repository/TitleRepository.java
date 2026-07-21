package ru.ildar.schoolpoint.title.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.title.entity.TitleEntity;

import java.util.List;
import java.util.Optional;

public interface TitleRepository extends JpaRepository<TitleEntity, Long> {

    Optional<TitleEntity> findByCode(String code);

    boolean existsByCode(String code);

    List<TitleEntity> findByActiveTrueOrderByPriorityDesc();
}
