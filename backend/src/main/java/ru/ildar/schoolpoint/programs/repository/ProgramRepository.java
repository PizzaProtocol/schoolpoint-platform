package ru.ildar.schoolpoint.programs.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.programs.entity.ProgramEntity;

public interface ProgramRepository extends JpaRepository<ProgramEntity, Long> {

    boolean existsByName(String name);
}
